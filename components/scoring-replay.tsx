"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** 得点図の再生と省略。動きそのものは CSS にあり、ここは入れ直すだけ。 */
export function ScoringReplay({
  children,
  language,
}: {
  children: ReactNode;
  language: "en" | "ja";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const sync = () =>
      setPlaying(
        (root.getAnimations?.({ subtree: true }) ?? []).some(
          (animation) => animation.playState === "running",
        ),
      );
    sync();
    root.addEventListener("animationstart", sync);
    root.addEventListener("animationend", sync);
    return () => {
      root.removeEventListener("animationstart", sync);
      root.removeEventListener("animationend", sync);
    };
  }, []);

  function toggle() {
    const root = ref.current;
    if (!root) return;
    root.dataset.scoringMotion = "off";
    if (!playing) {
      void root.offsetWidth; // いったん止めた状態を確定させ、最初から再生する
      root.dataset.scoringMotion = "on";
    }
    setPlaying(!playing);
  }

  const labels =
    language === "ja"
      ? { replay: "もう一度見る", skip: "結果だけ見る" }
      : { replay: "Replay", skip: "Skip to result" };

  return (
    <div data-scoring-motion="on" ref={ref}>
      {children}
      <button
        className="tl-scoring-replay mt-2 min-h-11 rounded-full border border-[var(--color-ink)] px-4 text-sm font-bold hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        onClick={toggle}
        type="button"
      >
        {playing ? labels.skip : labels.replay}
      </button>
    </div>
  );
}
