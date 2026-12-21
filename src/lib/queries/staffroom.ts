import { createClient } from '@/lib/supabase/client';
import { getMaterialDownloadUrl } from './materials';

/** Subjects a shared file is filed under. The database refuses any other value. */
export const SHARE_CATEGORIES = [
  { id: 'grammar', en: 'Grammar', ko: '문법', icon: 'spellcheck' },
  { id: 'speaking', en: 'Speaking', ko: '회화', icon: 'forum' },
  { id: 'vocabulary', en: 'Vocabulary', ko: '어휘', icon: 'style' },
  { id: 'pronunciation', en: 'Pronunciation', ko: '발음', icon: 'record_voice_over' },
  { id: 'reading', en: 'Reading & writing', ko: '읽기·쓰기', icon: 'menu_book' },
  { id: 'topik', en: 'TOPIK', ko: 'TOPIK', icon: 'workspace_premium' },
  { id: 'culture', en: 'Culture', ko: '문화', icon: 'temple_buddhist' },
  { id: 'activity', en: 'Games & activities', ko: '활동·게임', icon: 'extension' },
  { id: 'classroom', en: 'Running a class', ko: '수업 운영', icon: 'co_present' },
  { id: 'etc', en: 'Other', ko: '기타', icon: 'category' },
] as const;
export type ShareCategory = (typeof SHARE_CATEGORIES)[number]['id'];
export const SHARE_LEVELS = [
  { id: 'beginner', en: 'Beginner', ko: '입문' },
  { id: 'elementary', en: 'Elementary', ko: '초급' },
  { id: 'intermediate', en: 'Intermediate', ko: '중급' },
  { id: 'advanced', en: 'Advanced', ko: '고급' },
] as const;
export type ShareLevel = (typeof SHARE_LEVELS)[number]['id'];
export type ShareSort = 'new' | 'hot' | 'top' | 'downloads';
export type ShareView = 'all' | 'saved' | 'mine';
export const SHARE_PAGE = 12, REQUEST_PAGE = 10;

export type SharedItem = {
  id: string; title: string; fileName: string; fileSize: string; note: string; category: ShareCategory; level: ShareLevel | null;
  sharedAt: string; author: string; authorId: string; own: boolean; votes: number; downloads: number; comments: number; saves: number;
  recommended: boolean; saved: boolean; authorLevel: number; views: number; cover: string | null; coverUrl?: string;
};
export type ShareOverview = {
  shares: number; teachers: number; downloads: number; openRequests: number; categories: Partial<Record<ShareCategory, number>>;
  weekMaterials: { id: string; title: string; author: string; points: number; cover: string | null; category: ShareCategory; coverUrl?: string }[];
  weekTeachers: { id: string; name: string; points: number; shares: number; level: number }[];
  posts: number; hotPosts: Pick<Post, 'id' | 'kind' | 'title' | 'author' | 'authorLevel' | 'likes' | 'comments' | 'createdAt'>[];
};
export type ShareComment = { id: number; body: string; createdAt: string; author: string; authorLevel: number; own: boolean };
export type ShareRequest = {
  id: number; title: string; body: string; category: ShareCategory; level: ShareLevel | null; wants: number; createdAt: string;
  author: string; authorLevel: number; own: boolean; wanted: boolean; answer: { id: string; title: string } | null;
};
type Paged<T> = { rows: T[]; total: number };

async function call<T>(name: string, args?: Record<string, unknown>): Promise<T> {
  // One small helper for all of these functions; the names are checked by the database tests.
  const db = createClient() as unknown as { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: Error | null }> };
  const { data, error } = await db.rpc(name, args);
  if (error) throw error;
  return data as T;
}

/** Pictures live in the private file store; a list gets links to all of its pictures in one request, good for an hour. */
async function withPictures<T extends object>(rows: T[], from: (row: T) => string | null | undefined, into: (row: T, url: string) => T): Promise<T[]> {
  const paths = Array.from(new Set(rows.map(from).filter((path): path is string => !!path)));
  if (!paths.length) return rows;
  const { data } = await createClient().storage.from('materials').createSignedUrls(paths, 3600);
  const links = new Map((data ?? []).filter(item => item.signedUrl && item.path).map(item => [item.path as string, item.signedUrl]));
  return rows.map(row => { const url = links.get(from(row) ?? ''); return url ? into(row, url) : row; });
}
export async function pictureUrl(path: string | null | undefined) {
  if (!path) return undefined;
  const { data } = await createClient().storage.from('materials').createSignedUrl(path, 3600);
  return data?.signedUrl;
}
/** Shrinks a picture in the browser to at most 960px wide and stores it as a JPEG in the teacher's own folder. */
export async function uploadPicture(owner: string, file: Blob, kind: 'cover' | 'post'): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 960 / bitmap.width), canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('canvas');
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height); pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const small = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.82));
  if (!small) throw new Error('canvas');
  const path = `${owner}/${kind}-${crypto.randomUUID()}.jpg`;
  const { error } = await createClient().storage.from('materials').upload(path, small, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

export async function shareOverview() {
  const top = await call<ShareOverview>('staffroom_overview');
  return { ...top, weekMaterials: await withPictures(top.weekMaterials, row => row.cover, (row, coverUrl) => ({ ...row, coverUrl })) };
}
export async function browseShares(o: { page: number; search: string; category: ShareCategory | null; level: ShareLevel | null; sort: ShareSort; view: ShareView }) {
  const found = await call<Paged<SharedItem>>('staffroom_browse', { p_page: o.page, p_size: SHARE_PAGE, p_search: o.search, p_category: o.category, p_level: o.level, p_sort: o.sort, p_view: o.view });
  return { ...found, rows: await withPictures(found.rows, row => row.cover, (row, coverUrl) => ({ ...row, coverUrl })) };
}
/** cover: a stored path, '' to take the cover off, undefined to leave it. */
export const saveShare = (o: { material: string; title: string; note: string; category: ShareCategory; level: ShareLevel | null; request?: number | null; cover?: string }) =>
  call<null>('staffroom_share_save', { p_material: o.material, p_title: o.title, p_note: o.note, p_category: o.category, p_level: o.level, p_request: o.request ?? null, p_cover: o.cover ?? null });
export const viewShare = (material: string) => call<null>('staffroom_view', { p_material: material });
export const unshare = (material: string) => call<null>('staffroom_unshare', { p_material: material });
export const recommendShare = (material: string) => call<null>('recommend_staffroom_material', { p_material: material });
export const toggleSavedShare = (material: string) => call<boolean>('staffroom_save_toggle', { p_material: material });
/** Counts the download and answers with a link that is good for one minute. */
export async function takeShare(material: string) {
  const file = await call<{ path: string; name: string }>('staffroom_download', { p_material: material });
  return getMaterialDownloadUrl(file.path, file.name);
}
export const shareComments = (material: string, page: number) => call<Paged<ShareComment>>('staffroom_comment_list', { p_material: material, p_page: page });
export const addShareComment = (material: string, body: string) => call<null>('staffroom_comment_add', { p_material: material, p_body: body });
export const removeShareComment = (id: number) => call<null>('staffroom_comment_remove', { p_comment: id });
export const shareRequests = (page: number, state: 'open' | 'answered') => call<Paged<ShareRequest>>('staffroom_request_list', { p_page: page, p_size: REQUEST_PAGE, p_state: state });
export const addShareRequest = (o: { title: string; body: string; category: ShareCategory; level: ShareLevel | null }) =>
  call<number>('staffroom_request_add', { p_title: o.title, p_body: o.body, p_category: o.category, p_level: o.level });
export const wantShareRequest = (id: number) => call<boolean>('staffroom_request_want', { p_request: id });
export const removeShareRequest = (id: number) => call<null>('staffroom_request_remove', { p_request: id });

/** The board: posts teachers write for each other. */
export const POST_KINDS = [
  { id: 'story', en: 'Lesson story', ko: '수업 이야기', icon: 'auto_stories' },
  { id: 'question', en: 'Question', ko: '질문', icon: 'help' },
  { id: 'tip', en: 'Tip', ko: '수업 팁', icon: 'lightbulb' },
  { id: 'free', en: 'Chat', ko: '수다', icon: 'coffee' },
] as const;
export type PostKind = (typeof POST_KINDS)[number]['id'];
export const POST_PAGE = 15;
export type Post = {
  id: number; kind: PostKind; title: string; excerpt: string; body?: string; image: string | null; imageUrl?: string; author: string; authorLevel: number;
  own: boolean; likes: number; comments: number; views: number; createdAt: string; liked: boolean;
};
export async function listPosts(o: { page: number; kind: PostKind | null; sort: 'new' | 'hot'; search: string; mine?: boolean }) {
  const found = await call<Paged<Post>>('staffroom_post_list', { p_page: o.page, p_size: POST_PAGE, p_kind: o.kind, p_sort: o.sort, p_search: o.search, p_mine: !!o.mine });
  return { ...found, rows: await withPictures(found.rows, row => row.image, (row, imageUrl) => ({ ...row, imageUrl })) };
}
export async function openPost(id: number) {
  const post = await call<Post & { body: string }>('staffroom_post_open', { p_post: id });
  return { ...post, imageUrl: await pictureUrl(post.image) };
}
/** image: a stored path, '' to take the picture off, undefined to leave it. */
export const savePost = (o: { id?: number; kind: PostKind; title: string; body: string; image?: string }) =>
  call<number>('staffroom_post_save', { p_post: o.id ?? null, p_kind: o.kind, p_title: o.title, p_body: o.body, p_image: o.image ?? null });
export const removePost = (id: number) => call<null>('staffroom_post_remove', { p_post: id });
export const likePost = (id: number) => call<boolean>('staffroom_post_like', { p_post: id });
export const postComments = (post: number, page: number) => call<Paged<ShareComment>>('staffroom_post_comment_list', { p_post: post, p_page: page });
export const addPostComment = (post: number, body: string) => call<null>('staffroom_post_comment_add', { p_post: post, p_body: body });
export const removePostComment = (id: number) => call<null>('staffroom_post_comment_remove', { p_comment: id });

/** A teacher's level, 1 to 20, from what they share, write and teach. */
export type MyLevel = {
  points: number; level: number; steps: number[]; floor: number; next: number | null; rank: number;
  counts: { shares: number; downloads: number; votes: number; notes: number; answers: number; lessons: number; posts: number; likes: number };
};
export type LevelRow = { id: string; name: string; level: number; points: number; shares: number; own: boolean; place: number };
export const myLevel = () => call<MyLevel>('my_teacher_level');
export const levelBoard = (page: number) => call<Paged<LevelRow>>('teacher_level_board', { p_page: page, p_size: 10 });
/** What each thing a teacher does is worth. The database counts with the same numbers. */
export const LEVEL_RULES = [
  { key: 'shares', points: 10, en: 'Share a file', ko: '자료를 나누면', icon: 'ios_share' },
  { key: 'answers', points: 15, en: 'Answer a request with a file', ko: '요청에 자료로 답하면', icon: 'task_alt' },
  { key: 'votes', points: 5, en: 'Each recommendation you get', ko: '내 자료가 추천받으면', icon: 'favorite' },
  { key: 'downloads', points: 2, en: 'Each teacher who takes your file', ko: '다른 쌤이 내 자료를 받으면', icon: 'download' },
  { key: 'posts', points: 3, en: 'Write a post', ko: '쌤 이야기에 글을 쓰면', icon: 'edit_note' },
  { key: 'likes', points: 1, en: 'Each like on your post', ko: '내 글이 공감받으면', icon: 'thumb_up' },
  { key: 'notes', points: 2, en: 'Write how a file went in class', ko: '받은 자료에 후기를 쓰면', icon: 'rate_review' },
  { key: 'lessons', points: 3, en: 'Teach a lesson', ko: '수업을 마치면', icon: 'school' },
] as const;
export const LEVEL_TIERS = [
  { en: 'Seed', ko: '씨앗쌤', icon: 'grain' },
  { en: 'Sprout', ko: '새싹쌤', icon: 'psychiatry' },
  { en: 'Bloom', ko: '꽃쌤', icon: 'local_florist' },
  { en: 'Tree', ko: '나무쌤', icon: 'park' },
  { en: 'Forest', ko: '숲쌤', icon: 'forest' },
] as const;
/** Levels come in five names of four steps each: 씨앗쌤 1–4 … 숲쌤 1–4. */
export function levelTier(level: number) {
  const safe = Math.min(20, Math.max(1, Math.round(level) || 1));
  return { ...LEVEL_TIERS[Math.ceil(safe / 4) - 1], step: ((safe - 1) % 4) + 1, level: safe };
}
