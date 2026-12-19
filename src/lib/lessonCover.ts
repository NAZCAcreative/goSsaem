import { createClient } from '@/lib/supabase/client';

/** The widest a lesson's cover is kept: wide enough for the lesson's own page, small enough to load at once in a list. */
const COVER_WIDTH = 1280;
const COVER_BUCKET = 'lesson-covers';

async function shrink(source: Blob): Promise<HTMLCanvasElement> {
  const picture = await createImageBitmap(source), scale = Math.min(1, COVER_WIDTH / picture.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale)); canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext('2d')!;
  // A picture with clear parts is laid on white: the file kept has no clear parts.
  pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas;
}

/** The picture a teacher chose, made small, to show in the form and keep in the draft until the lesson is saved. */
export async function coverPreview(file: File): Promise<string> {
  return (await shrink(file)).toDataURL('image/jpeg', .85);
}

/**
 * Makes a cover ready to be written into a lesson: a picture still held as data is made small and put in the
 * signed-in teacher's own folder of files, and its address is returned. An address is returned as it is.
 */
export async function storeLessonCover(image: string): Promise<string> {
  if (!image.startsWith('data:')) return image;
  const canvas = await shrink(await (await fetch(image)).blob());
  const blob = await new Promise<Blob>((done, fail) => canvas.toBlob(made => made ? done(made) : fail(new Error('The picture could not be prepared')), 'image/jpeg', .85));
  const db = createClient(), teacherId = (await db.auth.getUser()).data.user?.id;
  if (!teacherId) throw new Error('Sign in again to save the picture');
  const path = teacherId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
  const { error } = await db.storage.from(COVER_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw new Error(error.message);
  return db.storage.from(COVER_BUCKET).getPublicUrl(path).data.publicUrl;
}
