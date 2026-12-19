import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { useAuthStore } from '@/stores/auth-store';

export type LessonDraftType = 'group' | '1on1' | 'live';

type LessonDraftFields = {
  schedulingMode: 'fixed' | 'request';
  weekdays: number[];
  duration: string;
  language: string;
  supportedLanguages: string[];
  capacity: number;
  /** The teacher picked the number of students: it is then not put back to the most allowed. */
  capacityChosen: boolean;
  hasTargetAudience: boolean;
  imageUrl: string;
  videoUrl: string;
  title: string;
  level: string;
  category: string;
  price: string;
  description: string;
  date: string;
  startTime: string;
  endTime: string;
};

type LessonDraftState = LessonDraftFields & {
  type: LessonDraftType;
  freeTrial: boolean;
  /** Whose draft this is: another person signing in on the same browser starts from an empty form. */
  owner: string;
  setType: (type: LessonDraftType) => void;
  setField: <K extends keyof LessonDraftFields>(key: K, value: LessonDraftFields[K]) => void;
  setFreeTrial: (value: boolean) => void;
  reset: () => void;
};

const initialFields: LessonDraftFields = {
  schedulingMode: 'fixed',
  weekdays: [],
  duration: '50',
  language: '한국어',
  supportedLanguages: ['한국어'],
  capacity: 2,
  capacityChosen: false,
  hasTargetAudience: true,
  imageUrl: '',
  videoUrl: '',
  title: '',
  level: '누구나',
  category: '',
  price: '',
  description: '',
  date: '',
  startTime: '',
  endTime: '',
};

const KEY = 'gossaem-lesson-draft';

/**
 * The draft is kept in the browser as it is typed, so a reload, a closed tab or a phone that put the page away does not
 * empty the form. A picture too large for the browser's store is left out of what is kept: the rest still is.
 */
const draftStorage = createJSONStorage<Partial<LessonDraftState>>(() => ({
  getItem: (name) => { try { return window.localStorage.getItem(name); } catch { return null; } },
  setItem: (name, value) => {
    try { window.localStorage.setItem(name, value); } catch {
      try {
        const kept = JSON.parse(value) as { state?: { imageUrl?: string } };
        if (kept.state) kept.state.imageUrl = '';
        window.localStorage.setItem(name, JSON.stringify(kept));
      } catch { /* nothing can be kept in this browser: the form still works until the page is left */ }
    }
  },
  removeItem: (name) => { try { window.localStorage.removeItem(name); } catch { /* same */ } },
}));

export const useLessonDraftStore = create<LessonDraftState>()(persist((set) => ({
  ...initialFields,
  type: 'group',
  freeTrial: false,
  owner: '',
  setType: (type) => set({ type }),
  setField: (key, value) => set({ [key]: value } as Partial<LessonDraftState>),
  setFreeTrial: (freeTrial) => set({ freeTrial }),
  reset: () => set((state) => ({ ...initialFields, type: 'group', freeTrial: false, owner: state.owner })),
}), {
  name: KEY,
  version: 1,
  storage: draftStorage,
  // Read after the page is on screen (see useLessonDraftKept), so the server's page and the browser's first one agree.
  skipHydration: true,
  partialize: ({ setType: _a, setField: _b, setFreeTrial: _c, reset: _d, ...kept }) => kept,
}));

/**
 * Brings back the draft kept in this browser, once, and ties it to the person signed in. Each screen of the lesson
 * registration calls it. Returns whether the kept draft has been read: before that the form shows the empty one.
 */
export function useLessonDraftKept() {
  const userId = useAuthStore((state) => state.user?.id);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!useLessonDraftStore.persist.hasHydrated()) void useLessonDraftStore.persist.rehydrate();
    if (useLessonDraftStore.persist.hasHydrated()) { setReady(true); return; }
    return useLessonDraftStore.persist.onFinishHydration(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!userId || !useLessonDraftStore.persist.hasHydrated()) return;
    const state = useLessonDraftStore.getState();
    if (state.owner && state.owner !== userId) state.reset();
    if (state.owner !== userId) useLessonDraftStore.setState({ owner: userId });
  }, [userId, ready]);
  return ready;
}
