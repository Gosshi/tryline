"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import {
  centerRoundCell,
  getRoundCellClass,
  ROUND_STRIP_CLASS,
  RoundCellLabel,
} from "@/components/round-cell";

export type RoundStripItem = {
  date: string | null;
  href: string;
  isCurrent: boolean;
  isDone: boolean;
  label: string;
};

/** シーズンの節を全部並べ、それぞれのページへつなぐ。 */
export function RoundStrip({ items }: { items: RoundStripItem[] }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    centerRoundCell(
      ref.current,
      ref.current?.querySelector<HTMLElement>('[aria-current="page"]'),
    );
  }, []);

  return (
    <nav aria-label="節を選ぶ" className={ROUND_STRIP_CLASS} ref={ref}>
      {items.map((item) => (
        <Link
          aria-current={item.isCurrent ? "page" : undefined}
          aria-label={item.label}
          className={getRoundCellClass(item.isCurrent, item.isDone)}
          href={item.href}
          key={item.href}
          prefetch={false}
        >
          <RoundCellLabel
            date={item.date}
            isSelected={item.isCurrent}
            label={item.label}
          />
        </Link>
      ))}
    </nav>
  );
}
