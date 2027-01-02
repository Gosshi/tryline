import type { ResolvedTeamKit } from "@/lib/format/team-kit";

type PitchShapesOptions = {
  away: ResolvedTeamKit;
  ballRadius?: number;
  height: number;
  home: ResolvedTeamKit;
  /** ポールの中心から片側までの幅 */
  postHalfWidth: number;
  postTop: number;
  strokeWidth: number;
  tryLine: number;
  width: number;
};

const PAPER = "#f5f2eb";
const INK = "#17191f";

// 実際の寸法（幅 5.6m、クロスバーの高さ 3m）に合わせる。
export function getCrossbarY(tryLine: number, postHalfWidth: number): number {
  return Math.round(tryLine - (postHalfWidth * 2 * 3) / 5.6);
}

/** 両チームの色・芝・ゴールポスト。数値と定義済みの色だけから作る SVG の中身。 */
export function buildPitchShapes({
  away,
  ballRadius,
  height,
  home,
  postHalfWidth,
  postTop,
  strokeWidth,
  tryLine,
  width,
}: PitchShapesOptions): string {
  const center = width / 2;
  const crossbar = getCrossbarY(tryLine, postHalfWidth);
  const ballY = Math.round((postTop + crossbar) / 2);
  const post = (direction: -1 | 1, color: string) =>
    `<path class="tl-pitch-post" d="M${center + direction * postHalfWidth} ${postTop}V${tryLine}M${center} ${crossbar}H${center + direction * postHalfWidth}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>`;
  const grassTop = tryLine - strokeWidth * 1.6;

  return [
    `<rect class="tl-pitch-home" width="${center + 1}" height="${tryLine}" fill="${home.ground}"/>`,
    `<rect class="tl-pitch-away" x="${center}" width="${center}" height="${tryLine}" fill="${away.ground}"/>`,
    `<rect y="${grassTop}" width="${width}" height="${height - grassTop}" fill="#2c6344"/>`,
    post(-1, home.accent),
    post(1, away.accent),
    `<path d="M0 ${tryLine}H${width}" stroke="${PAPER}" stroke-width="${strokeWidth * 0.8}"/>`,
    ballRadius
      ? `<g transform="translate(${center} ${ballY})"><g class="tl-kick-x" style="--kick-x:${Math.round(width * -0.17)}px"><g class="tl-kick-y" style="--kick-y:${Math.round(height * 0.62)}px"><g class="tl-kick-spin"><g transform="rotate(-18)" stroke="${INK}" stroke-width="3"><ellipse rx="${ballRadius}" ry="${ballRadius * 0.7}" fill="${PAPER}"/><path d="M${-ballRadius * 0.6} 0H${ballRadius * 0.6}"/></g></g></g></g></g>`
      : "",
  ].join("");
}
