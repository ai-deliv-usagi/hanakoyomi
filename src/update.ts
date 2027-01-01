import { useSyncExternalStore } from 'react';

const CHECK_EVERY_MS = 60 * 60_000;
let waiting = false;
const listeners = new Set<() => void>();

/**
 * 新しい版が届いたら、まだ何も操作していなければそのまま読み込み直す。
 * 入力や写真の取り込みの途中かもしれないときは、知らせるだけにする。
 */
export function watchUpdates(reload: () => void = () => window.location.reload()): void {
  const workers = navigator.serviceWorker;
  if (!workers || !import.meta.env.PROD) return;

  let touched = false;
  for (const type of ['pointerdown', 'keydown']) {
    window.addEventListener(type, () => (touched = true), { capture: true, once: true });
  }
  // 初めて開いたときにも制御が始まるが、それは更新ではない。
  let controlled = Boolean(workers.controller);
  workers.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true;
    } else if (!touched) {
      reload();
    } else {
      waiting = true;
      listeners.forEach((listener) => listener());
    }
  });

  void workers.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(
    (registration) => {
      // ホーム画面から開いたアプリは読み込み直されないまま使われるので、戻ってきたときにも確かめる。
      const check = () => {
        if (document.visibilityState === 'visible') void registration.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', check);
      setInterval(check, CHECK_EVERY_MS);
    },
    () => {}, // 登録できなくても、オフラインで開けないだけで記録はできる。
  );
}

/** 読み込み直せば新しい版になる状態か。 */
export const useUpdateReady = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => waiting,
  );
