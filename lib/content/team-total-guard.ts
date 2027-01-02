import type { AssembledContentInput } from "@/lib/llm/types";

export const TEAM_TOTAL_MISMATCH_ISSUE =
  "得点・失点・トライ・勝ち点の数値が試合データと一致しません";

type Standing = AssembledContentInput["competition_standings"][number];

// Only totals with an unambiguous unit. A bare "N点" is also used for score
// bands and running margins, which cannot be checked against a fixed value.
const TOTAL_CLAIM_PATTERN =
  /(\d+(?:\.\d+)?)\s*(?:総得点|得点(?!差)|失点|トライ)|(?:得失点差|勝ち点|勝点)(?:は|が|で|も)?\s*[+＋\-−－]?(\d+(?:\.\d+)?)(?!差)/g;
const BARE_TOTAL_PATTERN =
  /(?:総得点|得点|失点|得失点差|トライ|勝ち点|勝点)\s*[+＋\-−－]?(\d+(?:\.\d+)?)/g;
const NUMBER_PATTERN = /\d+(?:\.\d+)?/g;

const ENGLISH_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

const normalizeDigits = (text: string) =>
  text.replace(/[０-９．]/g, (char) =>
    String.fromCharCode(char.charCodeAt(0) - 0xfee0),
  );
const normalizeValue = (value: number) => Math.round(Math.abs(value) * 10) / 10;

function collectNumbers(value: unknown, target: Set<number>): void {
  if (typeof value === "number") {
    target.add(normalizeValue(value));
  } else if (Array.isArray(value)) {
    value.forEach((entry) => collectNumbers(entry, target));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach((entry) => collectNumbers(entry, target));
  }
}

function collectTextNumbers(text: string, target: Set<number>): void {
  for (const match of normalizeDigits(text).matchAll(NUMBER_PATTERN)) {
    target.add(normalizeValue(Number(match[0])));
  }
  for (const word of text.toLocaleLowerCase().match(/[a-z]+/g) ?? []) {
    const value = ENGLISH_NUMBERS[word];
    if (value !== undefined) target.add(value);
  }
}

function addDifferences(values: number[], target: Set<number>): void {
  values.forEach((left, index) => {
    for (const right of values.slice(index + 1)) {
      target.add(normalizeValue(left - right));
    }
  });
}

function addMatchNumbers(
  matches: AssembledContentInput["recent_form"]["home"],
  teamName: string,
  target: Set<number>,
): void {
  const scores = matches.flatMap((match) => {
    if (match.home_score === null || match.away_score === null) return [];
    return match.home_team_name === teamName
      ? [[match.home_score, match.away_score] as const]
      : [[match.away_score, match.home_score] as const];
  });

  // Any run of consecutive matches can be totalled or averaged in the text.
  for (let start = 0; start < scores.length; start += 1) {
    let scored = 0;
    let conceded = 0;
    for (let end = start; end < scores.length; end += 1) {
      scored += scores[end]![0];
      conceded += scores[end]![1];
      const count = end - start + 1;
      for (const value of [scored, conceded, scored - conceded]) {
        target.add(normalizeValue(value));
        target.add(normalizeValue(value / count));
      }
      target.add(normalizeValue(scored + conceded));
    }
  }
}

export function getMatchTeamStandings(input: AssembledContentInput): Standing[] {
  const names = new Set(
    [input.match.home_team, input.match.away_team].flatMap((team) =>
      team ? [team.name, team.name_ja, team.english_name].filter(Boolean) : [],
    ),
  );
  return input.competition_standings.filter((row) => names.has(row.team_name));
}

function addStandingNumbers(rows: Standing[], target: Set<number>): void {
  collectNumbers(rows, target);
  for (const row of rows) {
    target.add(normalizeValue(row.points_for - row.points_against));
  }
  for (const key of [
    "points_for",
    "points_against",
    "tries_for",
    "total_points",
  ] as const) {
    addDifferences(
      rows.map((row) => row[key]),
      target,
    );
  }
}

export function collectSupportedNumbers(
  input: AssembledContentInput,
): Set<number> {
  const supported = new Set<number>();
  const home = input.match.home_team?.name ?? "";
  const away = input.match.away_team?.name ?? "";

  addStandingNumbers(getMatchTeamStandings(input), supported);
  collectNumbers(
    [
      input.key_stats,
      input.match.home_score,
      input.match.away_score,
      input.score_timeline,
      input.derived_stats,
      input.team_stats,
    ],
    supported,
  );
  addDifferences(
    [input.key_stats.home, input.key_stats.away].flatMap((stats) =>
      [
        stats.avg_points_for_last_5,
        stats.avg_points_against_last_5,
        stats.avg_score_diff_last_5,
      ].filter((value): value is number => value !== null),
    ),
    supported,
  );
  addMatchNumbers(input.recent_form.home, home, supported);
  addMatchNumbers(input.recent_form.away, away, supported);
  addMatchNumbers(input.h2h_last_5, home, supported);
  input.sourced_facts.forEach((fact) =>
    collectTextNumbers(fact.fact, supported),
  );

  // "この区間で2トライ": any count up to the match total is possible.
  const tries = input.match_events.filter((event) => event.type === "try");
  for (let count = 1; count <= tries.length; count += 1) supported.add(count);

  return supported;
}

function splitSentences(text: string): string[] {
  return text.split(/(?<=[。\n])/);
}

/** Returns the phrases whose number appears nowhere in the match input. */
export function findUnsupportedTeamTotals(
  text: string,
  input: AssembledContentInput,
): string[] {
  const supported = collectSupportedNumbers(input);
  const ownNames = new Set(
    getMatchTeamStandings(input).map((row) => row.team_name),
  );
  const unsupported = new Set<string>();

  for (const sentence of splitSentences(normalizeDigits(text))) {
    // Another team's totals are fine when the sentence names that team.
    const named = new Set<number>();
    addStandingNumbers(
      input.competition_standings.filter(
        (row) => !ownNames.has(row.team_name) && sentence.includes(row.team_name),
      ),
      named,
    );
    for (const match of sentence.matchAll(TOTAL_CLAIM_PATTERN)) {
      const value = normalizeValue(Number(match[1] ?? match[2]));
      if (!supported.has(value) && !named.has(value)) {
        unsupported.add(match[0].trim());
      }
    }
  }

  return [...unsupported];
}

/** Stage 2 writes "得点236" as well as "236得点", so both orders are read. */
export function hasUnsupportedTacticalNumber(
  text: string,
  input: AssembledContentInput,
  supported: Set<number>,
): boolean {
  if (findUnsupportedTeamTotals(text, input).length > 0) return true;
  return [...normalizeDigits(text).matchAll(BARE_TOTAL_PATTERN)].some(
    (match) => !supported.has(normalizeValue(Number(match[1]))),
  );
}
