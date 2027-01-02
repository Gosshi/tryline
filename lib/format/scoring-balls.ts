export type Ball = {
  mark?: "DG" | "+2" | "PT";
  minute: number | null;
  /** 動き出すまでのミリ秒 */
  start?: number;
};

/** 上限を超えた分を「ほか N」の数にまとめる。 */
export function ballSlots(balls: Ball[], limit: number, reserveDropGoals = false) {
  if (balls.length <= limit) return balls;
  let visible = balls.slice(0, limit - 1);
  if (reserveDropGoals) {
    const dropGoals = balls
      .filter((ball) => ball.mark === "DG")
      .slice(0, limit - 1);
    visible = [
      ...balls
        .filter((ball) => ball.mark !== "DG")
        .slice(0, limit - 1 - dropGoals.length),
      ...dropGoals,
    ];
  }
  return [...visible, balls.length - visible.length];
}
