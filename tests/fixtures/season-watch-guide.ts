import { snippetMatch } from "./competition-search-snippets";

import type { MatchBroadcast } from "@/lib/db/queries/match-broadcasts";

const teams = {
  ireland: { slug: "ireland", name: "アイルランド", shortCode: "IRE" },
  england: { slug: "england", name: "イングランド", shortCode: "ENG" },
  scotland: { slug: "scotland", name: "スコットランド", shortCode: "SCO" },
  italy: { slug: "italy", name: "イタリア", shortCode: "ITA" },
  france: { slug: "france", name: "フランス", shortCode: "FRA" },
  wales: { slug: "wales", name: "ウェールズ", shortCode: "WAL" },
};

// https://www.sixnationsrugby.com/en/news/1203762/2027-fixtures-round-by-round-guide-to-every-match
const fixtures = [
  ["ireland", "england", "02-05T20:10", null],
  ["scotland", "italy", "02-06T14:10", 3],
  ["france", "wales", "02-06T16:40", null],
  ["italy", "ireland", "02-13T14:10", 7],
  ["scotland", "wales", "02-13T16:40", 3],
  ["england", "france", "02-14T15:10", 2],
  ["wales", "ireland", "02-20T14:10", null],
  ["england", "italy", "02-20T16:40", 5],
  ["france", "scotland", "02-21T15:10", null],
  ["scotland", "ireland", "03-05T20:10", null],
  ["italy", "france", "03-06T14:10", null],
  ["wales", "england", "03-06T16:40", null],
  ["italy", "wales", "03-13T14:10", null],
  ["england", "scotland", "03-13T16:40", null],
  ["ireland", "france", "03-13T20:10", null],
] as const;

export const watchMatches = fixtures.map(([home, away, kickoff], index) =>
  snippetMatch({
    id: `six-nations-watch-${index + 1}`,
    kickoffAt: `2027-${kickoff}:00Z`,
    round: Math.floor(index / 3) + 1,
    homeTeam: teams[home],
    awayTeam: teams[away],
  }),
);

export const priorWatchMatches = watchMatches.map((match, index) => ({
  ...match,
  homeTeam: match.awayTeam,
  awayTeam: match.homeTeam,
  status: "finished" as const,
  homeScore: 20,
  awayScore: 20 + (fixtures[index]![3] ?? 10),
}));

export const rwcWatchMatches = [
  snippetMatch({ awayTeam: teams.france, kickoffAt: "2027-10-08T23:00:00Z" }),
];

const service = (
  serviceName: string,
  displayOrder: number,
  kind: MatchBroadcast["kind"],
  scope: MatchBroadcast["scope"],
  url: string,
): MatchBroadcast => ({
  serviceName,
  displayOrder,
  kind,
  scope,
  url,
  verifiedAt: "2027-01-01T03:00:00Z",
  sourceUrl: null,
});

const lemino = service(
  "Lemino",
  0,
  "streaming",
  "competition",
  "https://lemino.docomo.ne.jp/",
);
const live = service(
  "WOWOWライブ",
  0,
  "tv",
  "match",
  "https://www.wowow.co.jp/sports/rugby/",
);
const prime = { ...live, serviceName: "WOWOWプライム" };
const onDemand = service(
  "WOWOWオンデマンド",
  1,
  "streaming",
  "match",
  "https://www.wowow.co.jp/sports/rugby/",
);

const matchLemino: MatchBroadcast = { ...lemino, displayOrder: 2, scope: "match" };

// Mirrors production: a match-level row hides the competition default, so the
// nine WOWOW fixtures carry their own Lemino row.
export const watchBroadcasts = new Map(
  watchMatches.map((match, index) => [
    match.id,
    index < 9 ? [[2, 5].includes(index) ? prime : live, onDemand, matchLemino] : [lemino],
  ]),
);
