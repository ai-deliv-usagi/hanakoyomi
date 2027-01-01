/** スマホの共有画面を使えるか。パソコンではダウンロードのほうが分かりやすいので使わない。 */
export function canShareFile(file: File): boolean {
  return matchMedia('(pointer: coarse)').matches && !!navigator.canShare?.({ files: [file] });
}

/** スマホでは共有画面（「ファイルに保存」など）を、それ以外ではダウンロードを使う。タップ直後に呼ぶこと。 */
export async function saveFile(file: File, text?: string): Promise<void> {
  if (canShareFile(file)) {
    try {
      await navigator.share(text ? { files: [file], text } : { files: [file] });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** 実際の大きさに合わせた表記。 */
export function formatSize(bytes: number): string {
  return bytes < 1_000_000 ? `${Math.ceil(bytes / 1000)}KB` : `${(bytes / 1_000_000).toFixed(1)}MB`;
}
