"use client";

import { useEffect, useState } from "react";

function formatRemaining(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(seconds / 86_400);
  const clock = [
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");

  return days > 0 ? `あと${days}日 ${clock}` : `あと ${clock}`;
}

/** サーバーでは日数だけを出し、表示後に毎秒の残り時間へ切り替える。 */
export function KickoffCountdown({
  initialLabel,
  kickoffAt,
  kickoffTimeTbd,
  prefix = "",
}: {
  initialLabel: string;
  kickoffAt: string;
  kickoffTimeTbd: boolean;
  prefix?: string;
}) {
  const [label, setLabel] = useState(initialLabel);

  useEffect(() => {
    if (kickoffTimeTbd) return;
    const update = () => {
      const remaining = Date.parse(kickoffAt) - Date.now();
      setLabel(
        remaining > 0 ? `${prefix}${formatRemaining(remaining)}` : "キックオフ",
      );
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [kickoffAt, kickoffTimeTbd, prefix]);

  return <span className="tabular-nums">{label}</span>;
}
