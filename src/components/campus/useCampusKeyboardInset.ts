'use client';

import { useEffect, type RefObject } from 'react';

/** The bottom of the map can extend below the visible viewport while a phone keyboard is open. */
export function useCampusKeyboardInset(ref: RefObject<HTMLElement>, active: boolean) {
  useEffect(() => {
    const element = ref.current, viewport = window.visualViewport;
    if (!active || !element || !viewport) return;
    const update = () => {
      const inset = viewport.scale === 1 ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) : 0;
      element.style.setProperty('--campus-keyboard-inset', inset + 'px');
    };
    update();
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
      element.style.removeProperty('--campus-keyboard-inset');
    };
  }, [active, ref]);
}
