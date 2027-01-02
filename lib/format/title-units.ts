/** 見出しの 1 行の幅を全角の文字数で見積もる。 */
export function measureTitle(text: string): number {
  return [...text].reduce(
    (sum, character) => sum + (/[\x20-\x7e]/.test(character) ? 0.62 : 1),
    0,
  );
}
