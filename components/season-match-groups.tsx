"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import { MatchCard } from "@/components/match-card";
import { RoundHeading } from "@/components/round-heading";
import { formatPoolName } from "@/lib/format/competition";

import type { MatchContentStatus } from "@/lib/db/queries/match-content";
import type { MatchListItem } from "@/lib/db/queries/matches";
import type { GroupKey } from "@/lib/format/match-groups";
import type { SeasonMatchNote } from "@/lib/format/season-summary";

type SeasonMatchGroupsProps = {
  contentStatusMap: Record<string, MatchContentStatus>;
  family?: string;
  groupedMatches: Array<[GroupKey, MatchListItem[]]>;
  initialNow?: string;
  matchNotes?: Record<string, SeasonMatchNote>;
  roundHubBasePath?: string;
};

type RoundFilter = {
  label: string;
  value: string;
};

type MatchClassification = "test" | "tour";

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden="true"
      className={`h-4 w-4 text-[var(--color-ink-muted)] transition-transform ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      viewBox="0 0 24 24"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function shouldCollapseRoundGroups(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
): boolean {
  return (
    groupedMatches.length >= 10 &&
    groupedMatches.every(([groupKey]) => groupKey.type === "round")
  );
}

export function getDefaultOpenGroupIndex(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
  now = new Date(),
): number {
  if (groupedMatches.length === 0) {
    return -1;
  }

  const completedIndex = groupedMatches.reduce(
    (latestIndex, [, matches], index) => {
      const allStarted = matches.every(
        (match) => new Date(match.kickoffAt).getTime() <= now.getTime(),
      );

      return allStarted ? index : latestIndex;
    },
    -1,
  );

  if (completedIndex === -1) {
    return 0;
  }

  if (completedIndex === groupedMatches.length - 1) {
    return completedIndex;
  }

  return completedIndex + 1;
}

export function getDefaultOpenGroupIndexes(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
  now = new Date(),
): Set<number> {
  if (groupedMatches.length === 0) {
    return new Set();
  }

  const center = getDefaultOpenGroupIndex(groupedMatches, now);

  if (center < 0) {
    return new Set([0]);
  }

  return new Set(
    [center - 1, center, center + 1].filter(
      (index) => index >= 0 && index < groupedMatches.length,
    ),
  );
}

// Return original indexes so expansion state and round links keep their identity.
export function getSeasonGroupDisplayOrder(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
  defaultOpenIndexes: ReadonlySet<number>,
): number[] {
  const indexes = groupedMatches.map((_, index) => index);
  const open = indexes.filter((index) => defaultOpenIndexes.has(index));

  const firstOpen = open[0];
  const lastOpen = open[open.length - 1];

  if (firstOpen === undefined || lastOpen === undefined) return indexes;

  return [
    ...open,
    ...indexes.filter((index) => index > lastOpen),
    ...indexes.filter((index) => index < firstOpen).reverse(),
  ];
}

export function SeasonMatchGroups({
  contentStatusMap,
  family,
  groupedMatches,
  initialNow,
  matchNotes,
  roundHubBasePath,
}: SeasonMatchGroupsProps) {
  const pathname = usePathname();
  const roundFilters = useMemo(
    () => getRoundFilters(groupedMatches),
    [groupedMatches],
  );
  const [selectedRound, setSelectedRound] = useState("all");
  const showRoundFilter = roundFilters.length > 0;
  const visibleGroups = useMemo(
    () =>
      showRoundFilter
        ? filterGroupsByRound(groupedMatches, selectedRound, roundFilters)
        : groupedMatches,
    [groupedMatches, roundFilters, selectedRound, showRoundFilter],
  );
  const collapsible = shouldCollapseRoundGroups(groupedMatches);
  const now = useMemo(() => new Date(initialNow ?? Date.now()), [initialNow]);
  const defaultOpenIndexes = useMemo(
    () => getDefaultOpenGroupIndexes(visibleGroups, now),
    [now, visibleGroups],
  );
  const reorderRounds =
    visibleGroups.length > 1 &&
    visibleGroups.every(([key]) => key.type === "round");
  const displayOrder = reorderRounds
    ? getSeasonGroupDisplayOrder(visibleGroups, defaultOpenIndexes)
    : visibleGroups.map((_, index) => index);
  const firstPastIndex = reorderRounds
    ? Math.min(...defaultOpenIndexes) - 1
    : -1;
  const defaultScrollIndex = useMemo(() => {
    const indexes = [...defaultOpenIndexes].sort((left, right) => left - right);

    return indexes[Math.floor(indexes.length / 2)] ?? -1;
  }, [defaultOpenIndexes]);
  const didAutoScroll = useRef(false);
  const [openIndexes, setOpenIndexes] = useState<Set<number>>(() =>
    collapsible
      ? defaultOpenIndexes
      : new Set(visibleGroups.map((_, index) => index)),
  );

  useEffect(() => {
    setOpenIndexes(
      collapsible
        ? defaultOpenIndexes
        : new Set(visibleGroups.map((_, index) => index)),
    );
  }, [collapsible, defaultOpenIndexes, visibleGroups]);

  useEffect(() => {
    if (!collapsible || didAutoScroll.current || defaultScrollIndex < 0) {
      return;
    }

    const target = document.querySelector<HTMLElement>(
      `[data-round-index="${defaultScrollIndex}"]`,
    );

    target?.scrollIntoView({ behavior: "smooth", block: "start" });
    didAutoScroll.current = true;
  }, [collapsible, defaultScrollIndex]);

  return (
    <>
      {showRoundFilter && (
        <Suspense
          fallback={
            <RoundFilterTabs roundFilters={roundFilters} selectedRound="all" />
          }
        >
          <RoundFilterControls
            onRoundChange={setSelectedRound}
            roundFilters={roundFilters}
          />
        </Suspense>
      )}

      {visibleGroups.length === 0 ? (
        <div className="rounded-sm border border-[var(--color-rule)] bg-card px-6 py-10 text-center">
          <p className="text-sm font-medium text-[var(--color-ink)]">
            この絞り込みに該当する試合はありません。
          </p>
          <Link
            className="mt-4 inline-flex text-sm font-medium text-[var(--color-accent)] underline underline-offset-4"
            href={pathname}
          >
            全試合に戻る
          </Link>
        </div>
      ) : (
        displayOrder.map((index) => {
          const group = visibleGroups[index];
          if (!group) return null;
          const [groupKey, roundMatches] = group;
          const key =
            groupKey.type === "round"
              ? (groupKey.round ?? groupKey.roundName ?? "unassigned")
              : `week-${groupKey.weekIndex}`;
          const isOpen = openIndexes.has(index);
          const roundHubHref = getRoundHubHref(groupKey, roundHubBasePath);
          const roundHubRound =
            groupKey.type === "round" ? groupKey.round : null;

          return (
            <section className="space-y-2" key={key}>
              {index === firstPastIndex && (
                <h3 className="border-t border-[var(--color-rule)] pt-4 text-sm font-semibold text-[var(--color-ink-muted)]">
                  これまでの節
                </h3>
              )}
              {collapsible ? (
                <>
                  <button
                    aria-expanded={isOpen}
                    className="flex w-full items-center justify-between gap-4 py-1 text-left"
                    data-round-index={index}
                    onClick={() =>
                      setOpenIndexes((current) => {
                        const next = new Set(current);

                        if (next.has(index)) {
                          next.delete(index);
                        } else {
                          next.add(index);
                        }

                        return next;
                      })
                    }
                    type="button"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-3">
                        {groupKey.type === "round" &&
                          groupKey.round !== null && (
                            <span
                              aria-hidden="true"
                              data-round-number
                              className="font-number text-[64px] font-semibold italic tabular-nums leading-none tracking-[-0.06em] text-[var(--color-brass)]"
                            >
                              {String(groupKey.round).padStart(2, "0")}
                            </span>
                          )}
                        <div className="min-w-0 flex-1">
                          <RoundHeading family={family} groupKey={groupKey} />
                        </div>
                      </div>
                    </div>
                    <ChevronIcon open={isOpen} />
                  </button>
                  {roundHubHref && (
                    <RoundHubLink href={roundHubHref} round={roundHubRound} />
                  )}
                  <div
                    className={
                      isOpen
                        ? "divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)]"
                        : "hidden"
                    }
                  >
                    {roundMatches.map((match) => (
                      <ClassifiedMatchCard
                        contentStatus={contentStatusMap[match.id]}
                        family={family}
                        key={match.id}
                        match={match}
                        note={matchNotes?.[match.id]}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex min-w-0 items-center gap-3">
                      {groupKey.type === "round" && groupKey.round !== null && (
                        <span
                          aria-hidden="true"
                          data-round-number
                          className="font-number text-[64px] font-semibold italic tabular-nums leading-none tracking-[-0.06em] text-[var(--color-brass)]"
                        >
                          {String(groupKey.round).padStart(2, "0")}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <RoundHeading family={family} groupKey={groupKey} />
                      </div>
                    </div>
                    {roundHubHref && (
                      <div className="text-center">
                        <RoundHubLink
                          href={roundHubHref}
                          round={roundHubRound}
                        />
                      </div>
                    )}
                  </div>
                  <div className="divide-y divide-[var(--color-rule)] border-y border-[var(--color-rule)]">
                    {roundMatches.map((match) => (
                      <ClassifiedMatchCard
                        contentStatus={contentStatusMap[match.id]}
                        family={family}
                        key={match.id}
                        match={match}
                        note={matchNotes?.[match.id]}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          );
        })
      )}
    </>
  );
}

function RoundFilterControls({
  onRoundChange,
  roundFilters,
}: {
  onRoundChange: (round: string) => void;
  roundFilters: RoundFilter[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roundParam = searchParams.get("round");
  const selectedRound = isRoundFilterValue(roundParam, roundFilters)
    ? roundParam
    : "all";

  useEffect(() => {
    onRoundChange(selectedRound);
  }, [onRoundChange, selectedRound]);

  return (
    <RoundFilterTabs
      onSelect={(filter) => {
        const params = new URLSearchParams(searchParams.toString());

        if (filter.value === "all") {
          params.delete("round");
        } else {
          params.set("round", filter.value);
        }

        onRoundChange(filter.value);
        const query = params.toString();
        router.push(query ? `${pathname}?${query}` : pathname, {
          scroll: false,
        });
      }}
      roundFilters={roundFilters}
      selectedRound={selectedRound}
    />
  );
}

function RoundFilterTabs({
  onSelect,
  roundFilters,
  selectedRound,
}: {
  onSelect?: (filter: RoundFilter) => void;
  roundFilters: RoundFilter[];
  selectedRound: string;
}) {
  return (
    <div
      aria-label="ラウンドで絞り込み"
      className="flex gap-2 overflow-x-auto pb-1"
      role="tablist"
    >
      {roundFilters.map((filter) => {
        const selected = selectedRound === filter.value;

        return (
          <button
            aria-selected={selected}
            className={
              selected
                ? "inline-flex min-h-11 shrink-0 items-center rounded-full bg-[var(--color-accent)] px-4 py-2 text-xs font-bold text-white"
                : "inline-flex min-h-11 shrink-0 items-center rounded-full border border-[var(--color-rule)] bg-card px-4 py-2 text-xs font-semibold text-[var(--color-ink-muted)] transition-colors hover:border-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }
            key={filter.value}
            onClick={onSelect ? () => onSelect(filter) : undefined}
            role="tab"
            type="button"
          >
            {filter.label}
          </button>
        );
      })}
    </div>
  );
}

export function getMatchClassification(
  family: string | undefined,
  match: MatchListItem,
): MatchClassification | null {
  if (family !== "greatest-rivalry") {
    return null;
  }

  if (
    match.homeTeam.kind === "national" &&
    match.awayTeam.kind === "national"
  ) {
    return "test";
  }

  if (match.homeTeam.kind === "club" || match.awayTeam.kind === "club") {
    return "tour";
  }

  return null;
}

function ClassifiedMatchCard({
  contentStatus,
  family,
  match,
  note,
}: {
  contentStatus: MatchContentStatus | undefined;
  family: string | undefined;
  match: MatchListItem;
  note?: SeasonMatchNote;
}) {
  const classification = getMatchClassification(family, match);
  const defaultContentStatus = {
    hasPreview: false,
    hasRecap: false,
  };

  if (!classification) {
    return (
      <MatchCard
        contentStatus={contentStatus ?? defaultContentStatus}
        layout="row"
        match={match}
        note={note}
      />
    );
  }

  const isTestMatch = classification === "test";

  return (
    <div
      className={
        isTestMatch
          ? "rounded-sm border-2 border-[var(--color-accent)] bg-card p-1.5"
          : "rounded-sm border border-[var(--color-rule)] bg-[var(--color-panel)] p-1"
      }
      data-match-type={classification}
    >
      <div className="flex items-center justify-between px-2 pb-1 pt-0.5">
        <span
          className={
            isTestMatch
              ? "rounded-full bg-[var(--color-accent)] px-2 py-0.5 text-[10px] font-black tracking-wide text-white"
              : "rounded-full border border-[var(--color-rule)] bg-card px-2 py-0.5 text-[10px] font-bold tracking-wide text-[var(--color-ink-muted)]"
          }
        >
          {isTestMatch ? "テストマッチ" : "ツアー戦"}
        </span>
        {isTestMatch && (
          <span className="text-[10px] font-semibold text-[var(--color-accent)]">
            代表戦
          </span>
        )}
      </div>
      <MatchCard
        contentStatus={contentStatus ?? defaultContentStatus}
        layout="row"
        match={match}
        note={note}
      />
    </div>
  );
}

function getRoundHubHref(
  groupKey: GroupKey,
  roundHubBasePath: string | undefined,
): string | null {
  if (
    !roundHubBasePath ||
    groupKey.type !== "round" ||
    groupKey.round === null
  ) {
    return null;
  }

  return `${roundHubBasePath}/round/${groupKey.round}`;
}

function RoundHubLink({ href, round }: { href: string; round: number | null }) {
  return (
    <Link
      className="inline-flex text-xs font-semibold text-[var(--color-accent)] underline-offset-4 transition-colors hover:text-[var(--color-ink)] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      href={href}
    >
      {round === null ? "この節のページ" : `第${round}節の結果・日程 →`}
    </Link>
  );
}

function isRoundFilterValue(
  value: string | null,
  roundFilters: RoundFilter[],
): value is string {
  return roundFilters.some((filter) => filter.value === value);
}

function normalizeRoundLabel(value: string | null): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function isKnockoutLabel(value: string): boolean {
  return /(?:knockout|quarter|semi|final|playoff|third-place|bronze)/.test(
    normalizeRoundLabel(value),
  );
}

function isRegularRoundLabel(value: string): boolean {
  return (
    /^(?:round|week)-\d+$/.test(normalizeRoundLabel(value)) ||
    /^第\d+節$/.test(value)
  );
}

function getGroupLabels(
  groupKey: GroupKey,
  matches: MatchListItem[],
): string[] {
  return [
    groupKey.type === "round" ? groupKey.roundName : null,
    ...matches.flatMap((match) => [match.poolName, match.roundName]),
  ].filter((label): label is string => Boolean(label));
}

function getPoolLabel(
  labels: string[],
  poolValues: Set<string>,
): string | null {
  return (
    labels.map(normalizeRoundLabel).find((label) => poolValues.has(label)) ??
    null
  );
}

export function getRoundFilters(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
): RoundFilter[] {
  const pools = new Map<string, string>();

  for (const [groupKey, matches] of groupedMatches) {
    for (const label of getGroupLabels(groupKey, matches)) {
      const value = normalizeRoundLabel(label);

      if (
        value &&
        !isKnockoutLabel(label) &&
        !isRegularRoundLabel(label) &&
        !pools.has(value)
      ) {
        pools.set(value, label);
      }
    }
  }

  if (pools.size < 2) {
    return [];
  }

  const poolValues = new Set(pools.keys());
  const hasKnockoutMatches = groupedMatches.some(([groupKey, matches]) =>
    matches.some(
      (match) =>
        getPoolLabel(
          [
            match.poolName,
            match.roundName,
            groupKey.type === "round" ? groupKey.roundName : null,
          ].filter((label): label is string => Boolean(label)),
          poolValues,
        ) === null,
    ),
  );

  return [
    { label: "全試合", value: "all" },
    ...[...pools]
      .sort(([, left], [, right]) => left.localeCompare(right))
      .map(([value, label]) => ({
        label: formatPoolName(label),
        value,
      })),
    ...(hasKnockoutMatches
      ? [{ label: "ノックアウト", value: "knockout" }]
      : []),
  ];
}

export function filterGroupsByRound(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
  filter: string,
  roundFilters: RoundFilter[],
): Array<[GroupKey, MatchListItem[]]> {
  if (filter === "all") {
    return groupedMatches;
  }

  const poolValues = new Set(
    roundFilters
      .map((roundFilter) => roundFilter.value)
      .filter((value) => value !== "all" && value !== "knockout"),
  );

  return groupedMatches.flatMap(([groupKey, matches]) => {
    const filteredMatches = matches.filter((match) => {
      const poolLabel = getPoolLabel(
        [
          match.poolName,
          match.roundName,
          groupKey.type === "round" ? groupKey.roundName : null,
        ].filter((label): label is string => Boolean(label)),
        poolValues,
      );

      return filter === "knockout" ? poolLabel === null : poolLabel === filter;
    });

    return filteredMatches.length > 0 ? [[groupKey, filteredMatches]] : [];
  });
}
