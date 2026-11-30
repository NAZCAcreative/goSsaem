import { cookies } from 'next/headers';
import { languageKey, uiLanguage } from './locale';
import { translateUi } from './messages';

export async function requestLanguage() {
  return uiLanguage((await cookies()).get(languageKey)?.value);
}

export async function localizedMetadata(metadata: { title: string; description?: string }) {
  const language = await requestLanguage();
  return {
    title: translateUi(metadata.title, language),
    ...(metadata.description ? { description: translateUi(metadata.description, language) } : {}),
  };
}
