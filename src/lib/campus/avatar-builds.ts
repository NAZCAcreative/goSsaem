import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { characterBodies, type CharacterLook } from './character-look';

/**
 * Which builds characters are drawn with. Everyone is slim unless an admin has opened the other builds;
 * the build a person chose stays saved, so opening them shows it again.
 */
let open = false, asked: Promise<boolean> | undefined;

/** Asks once per page load. Without an answer the builds stay closed. */
export function loadAvatarBuilds() {
  return asked ??= (async () => {
    try { const { data } = await createClient().rpc('campus_avatar_builds'); open = data === 'all'; } catch { open = false; }
    return open;
  })();
}
/** The build a look is drawn with. */
export const shownBody = (body: CharacterLook['body']): CharacterLook['body'] => open ? body : 'idol';
/** The builds a person may choose from. */
export const offeredBodies = () => characterBodies.filter(body => open || body === 'idol');

/** For screens that offer builds: draws again once the answer is in. */
export function useAvatarBuilds() {
  const [known, setKnown] = useState(open);
  useEffect(() => { let live = true; void loadAvatarBuilds().then(value => { if (live) setKnown(value); }); return () => { live = false; }; }, []);
  return known;
}
