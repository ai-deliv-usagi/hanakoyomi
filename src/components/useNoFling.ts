import { useEffect, useRef, type RefObject } from 'react';

/**
 * 横になぞっている間、ブラウザのスクロール処理を止める。
 * 止めないと「はじき」とみなされ、指を離した直後のタップが無視される。
 * Reactの onTouchMove では止められないので、直接登録する。
 */
export function useNoFling<T extends HTMLElement>(swiping: RefObject<boolean>): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current!;
    const stop = (event: TouchEvent) => {
      if (swiping.current && event.cancelable) event.preventDefault();
    };
    element.addEventListener('touchmove', stop, { passive: false });
    return () => element.removeEventListener('touchmove', stop);
  }, [swiping]);
  return ref;
}
