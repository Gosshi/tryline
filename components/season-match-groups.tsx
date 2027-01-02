"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";

import { CalendarMatchRow } from "@/components/calendar/calendar-match";
import { MatchBand } from "@/components/match-band";
import { formatPoolName } from "@/lib/format/competition";
import { formatKickoffJstDate } from "@/lib/format/kickoff";
import {
  formatGroupLabel,
  getRoundFilterValue,
  groupMatchesByDay,
} from "@/lib/format/match-groups";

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

const JAPAN_FILTER: RoundFilter = { label: "日本", value: "japan" };
const PILL_CLASS =
  "inline-flex min-h-11 shrink-0 items-center rounded-full border border-[var(--color-ink)] px-4 text-sm font-bold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";

function isJapanMatch(match: MatchListItem): boolean {
  return match.homeTeam.slug === "japan" || match.awayTeam.slug === "japan";
}

/** 節がある大会は節を 1 つずつ、プールがある大会は日ごとに並べる。 */
export function SeasonMatchGroups({
  contentStatusMap,
  family,
  groupedMatches,
  initialNow,
  matchNotes,
  roundHubBasePath,
}: SeasonMatchGroupsProps) {
  const roundFilters = useMemo(
    () => getRoundFilters(groupedMatches),
    [groupedMatches],
  );

  return roundFilters.length > 0 ? (
    <PoolSchedule
      contentStatusMap={contentStatusMap}
      groupedMatches={groupedMatches}
      matchNotes={matchNotes}
      roundFilters={roundFilters}
    />
  ) : (
    <RoundSchedule
      contentStatusMap={contentStatusMap}
      family={family}
      groupedMatches={groupedMatches}
      initialNow={initialNow}
      matchNotes={matchNotes}
      roundHubBasePath={roundHubBasePath}
    />
  );
}

function DayHeading({ count, kickoffAt }: { count: number; kickoffAt: string }) {
  const [date, weekday] = formatKickoffJstDate(kickoffAt).split(" ");
  const [, month, day] = date!.split("-").map(Number);

  return (
    <h3 className="flex items-baseline gap-2 border-t border-[var(--color-ink)] pb-1.5 pt-2 text-base font-bold">
      <span>
        <span className="font-number text-[28px] leading-none">
          {month}/{day}
        </span>
        {weekday}
      </span>
      <span className="ml-auto text-[13px] text-[var(--color-ink-muted)]">
        {count}試合
      </span>
    </h3>
  );
}

function getShortDate(kickoffAt: string): string {
  return formatKickoffJstDate(kickoffAt)
    .slice(5, 10)
    .split("-")
    .map(Number)
    .join("/");
}

function RoundSchedule({
  contentStatusMap,
  family,
  groupedMatches,
  initialNow,
  matchNotes,
  roundHubBasePath,
}: SeasonMatchGroupsProps) {
  const defaultIndex = useMemo(
    () =>
      getDefaultOpenGroupIndex(
        groupedMatches,
        new Date(initialNow ?? Date.now()),
      ),
    [groupedMatches, initialNow],
  );
  const [selected, setSelected] = useState(defaultIndex);
  const stripRef = useRef<HTMLElement>(null);
  const hasStrip = groupedMatches.length > 1;

  useEffect(() => {
    const strip = stripRef.current;
    const button = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');

    if (strip && button) {
      strip.scrollLeft =
        button.offsetLeft -
        strip.offsetLeft -
        (strip.clientWidth - button.offsetWidth) / 2;
    }
  }, [selected]);

  return (
    <>
      {hasStrip && (
        <nav
          aria-label="節を選ぶ"
          className="-mx-4 flex overflow-x-auto border-y border-[var(--color-ink)] bg-card [scrollbar-width:none] sm:mx-0 [&::-webkit-scrollbar]:hidden"
          ref={stripRef}
        >
          {groupedMatches.map(([groupKey, matches], index) => {
            const label = formatGroupLabel(groupKey, family);
            const number = /^第(\d+)節$/.exec(label)?.[1];
            const isSelected = index === selected;
            const isDone = matches.every(({ status }) => status === "finished");

            return (
              <button
                aria-label={label}
                aria-pressed={isSelected}
                className={`min-h-[62px] min-w-14 flex-1 shrink-0 border-r border-[var(--color-rule)] px-2 py-2 text-center leading-tight transition-colors last:border-r-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ink)] ${
                  isSelected
                    ? "bg-[var(--color-accent)] text-white"
                    : `hover:bg-[#f3ecdc] ${isDone ? "bg-[#e9e3d6]" : ""}`
                }`}
                data-round-index={index}
                key={index}
                onClick={() => setSelected(index)}
                type="button"
              >
                <span
                  className={`block whitespace-nowrap font-bold ${number ? "font-number text-[22px]" : "py-1 text-sm"}`}
                >
                  {number ?? label}
                </span>
                <span
                  className={`block text-xs ${isSelected ? "" : "text-[var(--color-ink-muted)]"}`}
                >
                  {matches[0] && getShortDate(matches[0].kickoffAt)}
                </span>
              </button>
            );
          })}
        </nav>
      )}
      {groupedMatches.map(([groupKey, matches], index) => {
        const days = groupMatchesByDay(matches);
        const first = days[0]?.[0];
        const last = days.at(-1)?.[0];
        const hubHref = getRoundHubHref(groupKey, roundHubBasePath);
        const isDone = matches.every(({ status }) => status === "finished");

        return (
          <section
            className="space-y-3"
            data-round-panel={index}
            hidden={index !== selected}
            key={index}
          >
            <div className="flex flex-wrap items-baseline gap-x-3">
              <h2 className="font-heading text-[28px] font-extrabold">
                {formatGroupLabel(groupKey, family)}
              </h2>
              {first && last && (
                <span className="font-number text-xl font-bold">
                  {getShortDate(first.kickoffAt)}
                  {first !== last && ` – ${getShortDate(last.kickoffAt)}`}
                </span>
              )}
              <span className="text-sm font-bold text-[var(--color-brass)]">
                {isDone ? "結果" : index === defaultIndex ? "次の節" : "日程"}
              </span>
              {hubHref && groupKey.type === "round" && (
                <Link
                  className="ml-auto inline-flex min-h-11 items-center text-sm font-bold text-[var(--color-accent)] underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  href={hubHref}
                >
                  {`第${groupKey.round}節の結果・日程`}
                </Link>
              )}
            </div>
            {days.map((dayMatches) => (
              <div key={dayMatches[0]!.id}>
                <DayHeading
                  count={dayMatches.length}
                  kickoffAt={dayMatches[0]!.kickoffAt}
                />
                <div className="grid gap-3 pb-3 sm:grid-cols-2 sm:gap-4">
                  {dayMatches.map((match) => {
                    const classification = getMatchClassification(
                      family,
                      match,
                    );

                    return (
                      <div
                        className="grid"
                        data-match-type={classification ?? undefined}
                        key={match.id}
                      >
                        <MatchBand
                          contentStatus={contentStatusMap[match.id]}
                          location="season_schedule"
                          match={match}
                          note={matchNotes?.[match.id]}
                          tag={
                            classification === "test"
                              ? "テストマッチ"
                              : classification === "tour"
                                ? "ツアー戦"
                                : null
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        );
      })}
      {hasStrip && (
        <div className="flex justify-between">
          {([-1, 1] as const).map((step) => {
            const target = selected + step;

            return target >= 0 && target < groupedMatches.length ? (
              <button
                className={`${PILL_CLASS} hover:bg-card`}
                key={step}
                onClick={() => {
                  setSelected(target);
                  stripRef.current?.scrollIntoView({ block: "nearest" });
                }}
                type="button"
              >
                {step === -1 ? "前の節" : "次の節"}
              </button>
            ) : (
              <span key={step} />
            );
          })}
        </div>
      )}
    </>
  );
}

function PoolSchedule({
  contentStatusMap,
  groupedMatches,
  matchNotes,
  roundFilters,
}: Pick<
  SeasonMatchGroupsProps,
  "contentStatusMap" | "groupedMatches" | "matchNotes"
> & { roundFilters: RoundFilter[] }) {
  const [selectedRound, setSelectedRound] = useState("all");
  const filters = useMemo(() => {
    const [all, ...pools] = roundFilters;

    return groupedMatches.some(([, matches]) => matches.some(isJapanMatch))
      ? [all!, JAPAN_FILTER, ...pools]
      : roundFilters;
  }, [groupedMatches, roundFilters]);
  const days = useMemo(
    () =>
      groupMatchesByDay(
        filterGroupsByRound(groupedMatches, selectedRound, roundFilters).flatMap(
          ([, matches]) => matches,
        ),
      ),
    [groupedMatches, roundFilters, selectedRound],
  );

  return (
    <>
      <Suspense
        fallback={
          <RoundFilterButtons roundFilters={filters} selectedRound="all" />
        }
      >
        <RoundFilterControls
          onRoundChange={setSelectedRound}
          roundFilters={filters}
        />
      </Suspense>
      {days.map((matches) => (
        <section key={matches[0]!.id}>
          <DayHeading
            count={matches.length}
            kickoffAt={matches[0]!.kickoffAt}
          />
          <div className="grid pb-3 sm:grid-cols-2 sm:gap-x-9">
            {matches.map((match) => {
              const content = contentStatusMap[match.id];

              return (
                <div
                  className={
                    isJapanMatch(match)
                      ? "bg-card px-3 shadow-[inset_4px_0_#bf1a2f]"
                      : undefined
                  }
                  key={match.id}
                >
                  <CalendarMatchRow
                    broadcasts={matchNotes?.[match.id]?.broadcast ?? null}
                    label={match.poolName ? formatPoolName(match.poolName) : null}
                    location="season_schedule"
                    match={{
                      ...match,
                      hasPreview: content?.hasPreview ?? false,
                      hasRecap: content?.hasRecap ?? false,
                    }}
                  />
                </div>
              );
            })}
          </div>
        </section>
      ))}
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
    <RoundFilterButtons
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

function RoundFilterButtons({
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
      aria-label="日程の絞り込み"
      className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
      role="group"
    >
      {roundFilters.map((filter) => {
        const selected = selectedRound === filter.value;

        return (
          <button
            aria-pressed={selected}
            className={`${PILL_CLASS} ${selected ? "bg-[var(--color-ink-strong)] text-white" : "hover:bg-card"}`}
            key={filter.value}
            onClick={onSelect ? () => onSelect(filter) : undefined}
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

function isRoundFilterValue(
  value: string | null,
  roundFilters: RoundFilter[],
): value is string {
  return roundFilters.some((filter) => filter.value === value);
}

function isKnockoutLabel(value: string): boolean {
  return /(?:knockout|quarter|semi|final|playoff|third-place|bronze)/.test(
    getRoundFilterValue(value),
  );
}

function isRegularRoundLabel(value: string): boolean {
  return (
    /^(?:round|week)-\d+$/.test(getRoundFilterValue(value)) ||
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
    labels.map(getRoundFilterValue).find((label) => poolValues.has(label)) ??
    null
  );
}

export function getRoundFilters(
  groupedMatches: Array<[GroupKey, MatchListItem[]]>,
): RoundFilter[] {
  const pools = new Map<string, string>();

  for (const [groupKey, matches] of groupedMatches) {
    for (const label of getGroupLabels(groupKey, matches)) {
      const value = getRoundFilterValue(label);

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

  if (filter === JAPAN_FILTER.value) {
    return groupedMatches.flatMap(([groupKey, matches]) => {
      const japanMatches = matches.filter(isJapanMatch);

      return japanMatches.length > 0 ? [[groupKey, japanMatches]] : [];
    });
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
