import { explain } from './errors';
import { createClient } from '@/lib/supabase/client';

export type ChatRoomSummary = {
  id: string;
  teacherId: string;
  studentId: string;
  /** A chat between two teachers; its two id columns then hold the two teachers. */
  peer: boolean;
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
};

export async function listChatRooms(userId: string, role: 'teacher' | 'student', page = 1, query = '', unread = false): Promise<ChatRoomSummary[]> {
  const { data, error } = await createClient().rpc('my_chat_rooms', { p_role: role, p_page: page, p_query: query.trim(), p_unread: unread });
  if (error) throw new Error(error.message);
  return data as ChatRoomSummary[];
}
export type ChatPeopleView = 'lesson' | 'soon' | 'recent' | 'new' | 'match';
/**
 * Someone the member has a lesson with: a student for a teacher, a teacher for a student. In the `lesson` view a row is
 * one person in one lesson and carries that lesson's own facts; in the other views it is one person over all their lessons.
 */
export type ChatPerson = {
  id: string; name: string; avatarUrl: string | null; flag: string | null;
  /** The student's Korean level; null for a teacher. */ level: string | null;
  /** The chat with them, if one was ever opened. */ roomId: string | null;
  /** The lesson of the row, or the one with their soonest (else latest) class. */ lessonTitle: string;
  /** How many lessons connect them. */ lessons: number;
  /** Their soonest class still to come and their latest one that has started. */ next: string | null; last: string | null;
  // Only in the `lesson` view:
  lessonKey?: string; lessonType?: string; /** Classes they booked in this lesson. */ sessions?: number;
  /** The lesson's next and last class and how many people it has, over everyone in it. */ lessonNext?: string | null; lessonLast?: string | null; lessonMembers?: number;
};

/** One page of the people the member has a lesson with; the database filters, orders and cuts the page. */
export async function listChatPeople(role: 'teacher' | 'student', view: ChatPeopleView, query = '', page = 1, size = 20): Promise<ChatPerson[]> {
  const { data, error } = await createClient().rpc('my_chat_people', { p_role: role, p_view: view, p_query: query.trim(), p_page: page, p_size: size });
  if (error) throw new Error(error.message);
  return data as ChatPerson[];
}
export type ChatTeacher = { id: string; name: string; avatarUrl: string | null; headline: string | null; specialties: string[]; roomId: string | null };

/** One page of the school's teachers, to find one to write to: by name, introduction, specialty or lesson title. No words gives the list as it is. */
export async function searchChatTeachers(query = '', page = 1, size = 20): Promise<ChatTeacher[]> {
  const { data, error } = await createClient().rpc('chat_teacher_search', { p_query: query.trim(), p_page: page, p_size: size });
  if (error) throw new Error(error.message);
  return data as ChatTeacher[];
}
/** The chat between the signed-in teacher and another teacher, made if there is none. */
export async function openTeacherChat(teacherId: string): Promise<string> {
  const { data, error } = await createClient().rpc('open_teacher_chat', { p_teacher: teacherId });
  if (error) throw new Error(error.message);
  return data as string;
}
export async function countUnreadChatMessages(): Promise<number> {
  const { data, error } = await createClient().rpc('my_chat_unread_count');
  if (error) throw new Error(error.message);
  return Number(data);
}

export async function getOrCreateRoom(teacherId: string, studentId: string): Promise<string> {
  const supabase = createClient();

  const { data: existing, error: findError } = await supabase
    .from('chat_rooms')
    .select('id')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .maybeSingle();

  if (findError) throw new Error(findError.message);
  if (existing) return existing.id;

  const { data: created, error: createError } = await supabase
    .from('chat_rooms')
    .insert({ teacher_id: teacherId, student_id: studentId })
    .select('id')
    .single();

  if (createError) throw new Error(createError.message);
  return created.id;
}

export type ChatRoomInfo = {
  id: string;
  otherUserId: string;
  teacherId: string;
  studentId: string;
  /** A chat between two teachers. */
  peer: boolean;
  otherUserName: string;
  otherUserAvatar: string | null;
};

export async function getChatRoomInfo(roomId: string, currentUserId: string): Promise<ChatRoomInfo | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('chat_rooms')
    .select('id, teacher_id, student_id, peer, profiles!teacher_id(name, avatar_url), student:profiles!student_id(name, avatar_url)')
    .eq('id', roomId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  const teacherProfile = Array.isArray(data.profiles) ? data.profiles[0] : data.profiles;
  const studentProfile = Array.isArray(data.student) ? data.student[0] : data.student;
  const isTeacher = data.teacher_id === currentUserId;
  const other = isTeacher ? studentProfile : teacherProfile;

  return {
    id: data.id,
    teacherId: data.teacher_id,
    studentId: data.student_id,
    peer: data.peer,
    otherUserId: isTeacher ? data.student_id : data.teacher_id,
    otherUserName: other?.name ?? '상대방',
    otherUserAvatar: other?.avatar_url ?? null,
  };
}

export type ChatMessageRow = {
  id: string;
  roomId: string;
  senderId: string;
  type: 'text' | 'file';
  text: string | null;
  fileName: string | null;
  fileUrl: string | null;
  fileSize: string | null;
  createdAt: string;
};

export async function listMessages(roomId: string, before?: { createdAt: string; id: string }): Promise<ChatMessageRow[]> {
  const { data, error } = await createClient().rpc('chat_message_page', { p_room: roomId, p_before: before?.createdAt || null, p_before_id: before?.id || null });
  if (error) throw new Error(error.message);
  return (data as { id: string; room_id: string; sender_id: string; type: 'text' | 'file'; text: string | null; file_name: string | null; file_url: string | null; file_size: string | null; created_at: string }[]).reverse().map(row => ({ id: row.id, roomId: row.room_id, senderId: row.sender_id, type: row.type, text: row.text, fileName: row.file_name, fileUrl: row.file_url, fileSize: row.file_size, createdAt: row.created_at }));
}

export async function sendMessage(roomId: string, senderId: string, text: string): Promise<ChatMessageRow> {
  if (!text.trim() || text.length > 4000) throw new Error('메시지를 1~4000자로 입력해주세요.');
  const supabase = createClient();
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({ room_id: roomId, sender_id: senderId, type: 'text', text })
    .select('id, room_id, sender_id, type, text, file_name, file_url, file_size, created_at')
    .single();
  if (error) throw new Error(explain(error, [
    [/Chat blocked/, '상대방과 대화할 수 없는 상태예요.'],
    [/rate limit/i, '메시지를 너무 빨리 보내고 있어요. 잠시 후 다시 보내 주세요.'],
    ['23514', '메시지는 4,000자까지 보낼 수 있어요.'],
  ], '메시지를 보내지 못했어요. 연결을 확인하고 다시 보내 주세요.'));

  return {
    id: data.id,
    roomId: data.room_id,
    senderId: data.sender_id,
    type: data.type,
    text: data.text,
    fileName: data.file_name,
    fileUrl: data.file_url,
    fileSize: data.file_size,
    createdAt: data.created_at,
  };
}

export function subscribeToMessages(roomId: string, onInsert: (message: ChatMessageRow) => void) {
  const supabase = createClient();
  // 채널 이름은 고유해야 한다 — 같은 이름으로 여러 컴포넌트가 동시에 구독하면
  // 두 번째 subscribe() 호출이 "cannot add postgres_changes callbacks after subscribe()" 에러를 낸다.
  const channel = supabase
    .channel(`chat-room-${roomId}-${Math.random().toString(36).slice(2)}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `room_id=eq.${roomId}` },
      (payload) => {
        const row = payload.new as {
          id: string;
          room_id: string;
          sender_id: string;
          type: 'text' | 'file';
          text: string | null;
          file_name: string | null;
          file_url: string | null;
          file_size: string | null;
          created_at: string;
        };
        onInsert({
          id: row.id,
          roomId: row.room_id,
          senderId: row.sender_id,
          type: row.type,
          text: row.text,
          fileName: row.file_name,
          fileUrl: row.file_url,
          fileSize: row.file_size,
          createdAt: row.created_at,
        });
      },
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function markRoomRead(roomId: string, userId: string): Promise<void> {
  const supabase = createClient();
  const mark = () => supabase
    .from('chat_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('room_id', roomId)
    .neq('sender_id', userId)
    .is('read_at', null);
  // One more try on a failure, so a dropped request does not leave the unread badge behind.
  if ((await mark()).error) await mark();
  // The menus' count of unread messages is taken again at once (see useUnreadMessages).
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('gossaem:unread-changed'));
}
