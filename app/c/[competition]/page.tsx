import Link from "next/link";
import { notFound } from "next/navigation";

import { CalendarSubscribe } from "@/components/calendar-subscribe";
import { CompetitionTitle } from "@/components/competition-title";
import { CompetitionViewingGuide } from "@/components/competition-viewing-guide";
import { FixtureDays } from "@/components/fixture-days";
import { JapanMatchesBlock } from "@/components/japan-matches-block";
import { MatchBand } from "@/components/match-band";
import { SeasonRankings } from "@/components/season-rankings";
import { SpoilerGuardToggle } from "@/components/spoiler-guard-toggle";
import { StandingsTable } from "@/components/standings-table";
import { TouchlineMotion } from "@/components/touchline-motion";
import { UserStateProvider } from "@/components/user-state-provider";
import {
  getCompetitionRetirementNotice,
  isRetiredCompetitionFamily,
} from "@/lib/competitions/retired";
import {
  getCompetitionGuide,
  listFamilies,
  listSeasonsByFamily,
  selectLatestSeasonWithMatches,
} from "@/lib/db/queries/competitions";
import { getMatchBroadcastsForMatches } from "@/lib/db/queries/match-broadcasts";
import { getScoringEventsForMatches } from "@/lib/db/queries/match-events";
import {
  getLastFinishedMatches,
  getRecentlyReviewedMatchesForFamily,
  listMatchesForCompetition,
} from "@/lib/db/queries/matches";
import {
  getPoolStandingsForCompetition,
  getStandingsForCompetition,
} from "@/lib/db/queries/standings";
import {
  formatCompetitionTitle,
  formatFamilyName,
  getCompetitionFamilyColor,
} from "@/lib/format/competition";
import {
  formatKickoffJstDate,
  formatShortJstDate,
  getCountdownLabel,
} from "@/lib/format/kickoff";
import { formatGroupLabel } from "@/lib/format/match-groups";
import { getResultHeadline, getWinnerName } from "@/lib/format/result-headline";
import { getFinalRanking, isRoundRobinFamily } from "@/lib/format/season-history";
import {
  formatCompetitionBroadcastSentence,
  getCompetitionHubState,
  getLeaderLabel,
  getSeasonBroadcastGuide,
  getSeasonPeriodLabel,
  isJapanMatch,
  selectStandingsExcerpt,
} from "@/lib/format/season-summary";
import { listSeasonTeams } from "@/lib/format/season-teams";
import { resolveTeamKit } from "@/lib/format/team-kit";
import { isSeasonNotStarted } from "@/lib/season-standings";
import { createCompetitionOgImage } from "@/lib/seo/og-image";
import { SITE_URL } from "@/lib/site";

import type { MatchListItem } from "@/lib/db/queries/matches";
import type { Metadata } from "next";

type Props = {
  params: Promise<{ competition: string }>;
};

export const revalidate = 3600;

const SECTION_CLASS =
  "border-t-[3px] border-[var(--color-ink)] pt-3 [border-top-style:double]";
const HEADING_CLASS = "font-heading text-2xl font-extrabold";
const PILL_CLASS =
  "inline-flex min-h-11 items-center rounded-full border border-[var(--color-ink)] px-5 text-sm font-bold transition-colors hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]";
const DOMESTIC_FAMILIES = new Set(["league-one", "premiership", "top-14"]);
/** 1 節の試合がこれより多い大会は、次の節をまるごとではなく数試合だけ見せる。 */
const MAX_ROUND_MATCHES = 8;
const NEXT_MATCH_LIMIT = 6;

export async function generateStaticParams() {
  const families = await listFamilies();

  return families.map((competition) => ({ competition }));
}

const COMPETITION_DESCRIPTIONS: Record<string, string> = {
  "six-nations":
    "シックス・ネーションズ（シックスネイションズ、6カ国対抗）はイングランド・アイルランド・スコットランド・ウェールズ・フランス・イタリアが争うヨーロッパ最高峰の国際ラグビー大会。毎年2〜3月に開催されます。",
  premiership:
    "プレミアシップはイングランドの最高峰クラブラグビーリーグ。各クラブがリーグ戦を戦い、上位チームによるプレーオフで優勝チームを決定します。",
  urc: "ユナイテッド・ラグビー・チャンピオンシップ（URC）はアイルランド・スコットランド・ウェールズ・イタリア・南アフリカのクラブが参加する欧州・南ア混合リーグです。",
  "top-14":
    "トップ14はフランスの最高峰クラブラグビーリーグ。全14クラブによるリーグ戦とプレーオフで構成され、スタッド・ド・フランスでの決勝が最大の見どころです。",
  "super-rugby-pacific":
    "スーパーラグビー・パシフィックはニュージーランド・オーストラリア・フィジーのクラブが争う南半球最高峰のクラブラグビー大会です。",
  "rugby-championship":
    "ラグビーチャンピオンシップは南半球強豪国ニュージーランド・南アフリカ・アルゼンチン・オーストラリアが争う国際ラグビー大会。毎年7〜9月に開催されます。",
  "nations-championship":
    "ネーションズチャンピオンシップは World Rugby が 2026 年に創設した国際ラグビー大会。シックス・ネーションズ 6 か国と南半球・アジア 6 か国（NZ・南アフリカ・オーストラリア・アルゼンチン・日本・フィジー）が 7 月と 11 月の 2 フェーズで対戦し、11 月末のファイナルズウィークエンドで王者を決めます。",
  rwc: "ラグビーワールドカップは4年に1度開催されるラグビーユニオン最大の国際大会。世界各国がプール戦からノックアウトを経て世界一を決めます。",
  "autumn-nations":
    "オータムネーションズシリーズは毎年11月に開催される秋の国際マッチシリーズ。ヨーロッパのティア1国が南半球・太平洋諸国を迎えてホームゲームを行います。",
  pnc: "パシフィック・ネーションズカップは日本・フィジー・サモア・トンガ・アメリカ・カナダなどが参加するアジア太平洋の国際大会。日本代表の重要な強化機会です。",
  "league-one":
    "ジャパンラグビー リーグワンは、日本の最高峰クラブが争う国内プロラグビーリーグです。シーズンを通じて上位進出と優勝を争います。",
  "lipovitan-challenge-cup":
    "リポビタンDチャレンジカップは大正製薬冠スポンサーの日本代表国内開催テストマッチシリーズ。2026年はオーストラリア・カナダ・フィジー代表と対戦します。",
};

function getCompetitionKindLabel(
  family: string,
  matches: MatchListItem[],
): string | null {
  if (DOMESTIC_FAMILIES.has(family)) return "国内リーグ";

  const kinds = new Set(
    matches.flatMap(({ awayTeam, homeTeam }) => [awayTeam.kind, homeTeam.kind]),
  );

  if (kinds.size !== 1) return null;

  return kinds.has("national")
    ? "国際大会"
    : kinds.has("club")
      ? "クラブの大会"
      : null;
}

function getRoundName(match: MatchListItem, family: string): string | null {
  return match.round === null && !match.roundName
    ? null
    : formatGroupLabel(
        { round: match.round, roundName: match.roundName, type: "round" },
        family,
      );
}

/** 次に見せる試合と見出し。節が小さければ残りを全部、大きければ早い順に数試合。 */
function selectNextMatches(
  matches: MatchListItem[],
  family: string,
  season: string,
  isPreSeason: boolean,
): { heading: string; matches: MatchListItem[] } {
  const upcoming = matches
    .filter(
      (match) =>
        match.status === "scheduled" &&
        Date.parse(match.kickoffAt) >= Date.now(),
    )
    .sort((left, right) => left.kickoffAt.localeCompare(right.kickoffAt));
  const round = upcoming[0]?.round ?? null;
  const roundMatches = matches.filter(
    (match) => match.round === round && match.status !== "cancelled",
  );
  const showsRound = round !== null && roundMatches.length <= MAX_ROUND_MATCHES;
  const selected = showsRound
    ? upcoming.filter((match) => match.round === round)
    : upcoming.slice(0, NEXT_MATCH_LIMIT);
  const roundLabel =
    showsRound && upcoming[0] ? getRoundName(upcoming[0], family) : null;

  return {
    heading: isPreSeason
      ? `${/^\d{4}$/.test(season) ? `${season}年` : season}の開幕`
      : roundLabel
        ? selected.length === roundMatches.length
          ? `次は${roundLabel}`
          : `${roundLabel}の残りの試合`
        : "次の試合",
    matches: selected,
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { competition } = await params;
  const name = formatFamilyName(competition);
  const overview =
    COMPETITION_DESCRIPTIONS[competition] ??
    `${name} の全シーズン試合結果・順位表・日本語レビュー一覧。`;
  const fallbackDescription = `${overview} 最新シーズンの順位表・日程・試合結果と、日本での視聴方法を掲載。`;
  const fallbackTitle =
    competition === "lipovitan-challenge-cup"
      ? `${name} オーストラリア・カナダ・フィジー代表`
      : `${name} 順位表・日程・日本での視聴方法`;

  let title = fallbackTitle;
  let description = fallbackDescription;
  try {
    const seasons = await listSeasonsByFamily(competition);
    const latestSeason = selectLatestSeasonWithMatches(seasons);
    if (latestSeason) {
      const matches = await listMatchesForCompetition(latestSeason.slug);
      const broadcastsByMatch = await getMatchBroadcastsForMatches(
        matches.map((match) => match.id),
      );
      const state = getCompetitionHubState(matches);
      const competitionTitle = formatCompetitionTitle(
        latestSeason,
        latestSeason.season,
      );
      const activeMatches = matches.filter(
        (match) => match.status !== "cancelled",
      );
      let seasonSentence = "";
      if (state === "pre") {
        const first = [...activeMatches].sort(
          (left, right) =>
            Date.parse(left.kickoffAt) - Date.parse(right.kickoffAt),
        )[0];
        if (first) {
          const date = new Intl.DateTimeFormat("ja-JP", {
            timeZone: "Asia/Tokyo",
            month: "long",
            day: "numeric",
          }).format(new Date(first.kickoffAt));
          seasonSentence = `${competitionTitle}は${date}開幕、全${activeMatches.length}試合の日程を日本時間で掲載。`;
        }
      } else if (state === "active") {
        seasonSentence = `${competitionTitle}の最新結果・次の試合・日程を日本時間で掲載。`;
      } else if (state === "post") {
        seasonSentence = `${competitionTitle}の全試合結果を掲載。`;
      }
      const broadcastSentence =
        formatCompetitionBroadcastSentence(broadcastsByMatch);
      description = `${seasonSentence}${broadcastSentence ?? ""}${fallbackDescription}`;
      title =
        competition === "lipovitan-challenge-cup"
          ? fallbackTitle
          : `${name} ${latestSeason.season} 日程・順位表・日本での視聴方法`;
    }
  } catch (error) {
    console.error(
      "[competition-hub-metadata] Failed to load season data",
      error,
    );
  }

  return {
    description,
    openGraph: {
      description,
      images: [
        createCompetitionOgImage({
          accentColor: getCompetitionFamilyColor(competition),
          familyName: formatFamilyName(competition),
        }),
      ],
      title: `${title} | Tryline`,
      type: "website",
      url: `${SITE_URL}/c/${competition}`,
    },
    title,
  };
}

export default async function CompetitionHubPage({ params }: Props) {
  const { competition } = await params;
  const [seasons, recentReviews, guide] = await Promise.all([
    listSeasonsByFamily(competition),
    getRecentlyReviewedMatchesForFamily(competition, 3),
    getCompetitionGuide(competition),
  ]);

  if (seasons.length === 0) {
    notFound();
  }

  const reviewEvents = await getScoringEventsForMatches(
    recentReviews.map((match) => match.id),
  );

  const latestSeason = selectLatestSeasonWithMatches(seasons);

  if (!latestSeason) {
    notFound();
  }

  const [matches, standings, poolStandings] = await Promise.all([
    listMatchesForCompetition(latestSeason.slug),
    getStandingsForCompetition(latestSeason.slug),
    getPoolStandingsForCompetition(latestSeason.slug),
  ]);
  const broadcastsByMatch = await getMatchBroadcastsForMatches(
    matches.map((match) => match.id),
  );
  const state = getCompetitionHubState(matches);
  const isRoundRobin = isRoundRobinFamily(competition);
  const pastSeasons = seasons.filter(
    (season) => season.slug !== latestSeason.slug || state === "post",
  );
  const today = formatKickoffJstDate(new Date().toISOString()).slice(0, 10);
  const [pastRankings, lastMatches] = await Promise.all([
    isRoundRobin
      ? Promise.all(
          pastSeasons.map(async (season) =>
            getFinalRanking(
              await getStandingsForCompetition(season.slug),
              season.endDate !== null && season.endDate < today,
            ),
          ),
        )
      : [],
    isRoundRobin
      ? new Map<string, MatchListItem>()
      : getLastFinishedMatches(pastSeasons.map(({ id }) => id)),
  ]);
  const seasonNotStarted = isSeasonNotStarted(
    matches,
    standings,
    poolStandings,
  );
  const hasJapan = matches.some(
    (match) => match.status !== "cancelled" && isJapanMatch(match),
  );
  const next = selectNextMatches(
    matches,
    competition,
    latestSeason.season,
    state === "pre",
  );
  const periodLabel = getSeasonPeriodLabel({
    competitionSlug: latestSeason.slug,
    matches,
    state,
  });
  const leaderLabel = getLeaderLabel({
    poolStandings,
    seasonNotStarted,
    standings,
  });
  const seasonBroadcastGuide = getSeasonBroadcastGuide(broadcastsByMatch);
  const hasStandings = standings.length > 0 || poolStandings.length > 0;
  const showStandings =
    !seasonNotStarted &&
    (hasStandings || (state === "post" && latestSeason.champion !== null));
  const excerptStandings = selectStandingsExcerpt(standings, hasJapan);
  const seasonHref = `/c/${competition}/${latestSeason.season}`;
  const teams = listSeasonTeams(matches);
  const retirementNotice = getCompetitionRetirementNotice(competition);
  const metaItems = [
    state === "pre"
      ? "開幕前"
      : state === "active"
        ? "開催中"
        : state === "post"
          ? "終了"
          : null,
    getCompetitionKindLabel(competition, matches),
    teams.length > 0 ? `${teams.length}チーム` : null,
    periodLabel,
  ].filter((item) => item !== null);

  const showBroadcast =
    state === "pre" ||
    state === "active" ||
    seasonBroadcastGuide.services.length > 0;

  return (
    <UserStateProvider>
      <TouchlineMotion page="competition" className="bg-paper min-h-screen">
        <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-4 sm:px-6 sm:py-6 md:px-8">
          <header>
            <div className="flex min-h-[38px] flex-wrap gap-x-4 border-b border-t-[3px] border-[var(--color-rule)] border-t-[var(--color-ink)] py-2 text-[13px] font-bold [border-top-style:double]">
              {metaItems.map((item) => (
                <p key={item}>{item}</p>
              ))}
            </div>
            <h1 className="text-balance pb-2.5 pt-3.5 font-heading text-[28px] font-extrabold leading-tight [overflow-wrap:anywhere] [word-break:keep-all] min-[360px]:text-[30px] sm:text-[46px]">
              <CompetitionTitle name={formatFamilyName(competition)} />
            </h1>
            {teams.length > 0 && (
              <div aria-hidden className="flex h-3.5">
                {teams.map((team) => (
                  <span
                    className="flex-1"
                    key={team.slug}
                    style={{ backgroundColor: resolveTeamKit(team.slug).ground }}
                  />
                ))}
              </div>
            )}
            {retirementNotice && (
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--color-ink-muted)]">
                {retirementNotice}
              </p>
            )}
            {COMPETITION_DESCRIPTIONS[competition] && (
              <p className="mt-3 max-w-2xl leading-7">
                {COMPETITION_DESCRIPTIONS[competition]}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {(state === "pre" || state === "active") &&
                !isRetiredCompetitionFamily(competition) && (
                  <CalendarSubscribe
                    button
                    location="competition_hub"
                    subscription={{
                      feed: latestSeason.slug,
                      subject: formatCompetitionTitle(
                        latestSeason,
                        latestSeason.season,
                      ),
                    }}
                  />
                )}
              <Link className={PILL_CLASS} href={seasonHref}>
                {latestSeason.season}の{state === "pre" ? "全日程" : "日程・結果"}
              </Link>
            </div>
          </header>

          {next.matches.length > 0 && (
            <section
              aria-labelledby="next-matches-heading"
              className={SECTION_CLASS}
            >
              <div className="flex items-baseline justify-between gap-3">
                <h2 className={HEADING_CLASS} id="next-matches-heading">
                  {next.heading}
                </h2>
                {state === "pre" && (
                  <span className="shrink-0 text-lg font-bold text-[var(--color-brass)]">
                    {getCountdownLabel(next.matches[0]!.kickoffAt, Date.now())}
                  </span>
                )}
              </div>
              <FixtureDays matches={next.matches} />
              <p className="mt-2 text-[13px] text-[var(--color-ink-muted)]">
                時刻は日本時間です。
              </p>
            </section>
          )}

          {hasJapan && (
            <div className={SECTION_CLASS}>
              <JapanMatchesBlock matches={matches} seasonHref={seasonHref} />
            </div>
          )}

          {showStandings && (
            <section
              aria-labelledby="standings-heading"
              className={`${SECTION_CLASS} space-y-3`}
            >
              <h2 className={HEADING_CLASS} id="standings-heading">
                {state === "post" ? "最終順位" : "順位"}
              </h2>
              {state === "post" && latestSeason.champion && (
                <p className="font-bold">優勝: {latestSeason.champion}</p>
              )}
              {leaderLabel && poolStandings.length > 0 && (
                <p className="text-sm font-bold">{leaderLabel}</p>
              )}
              {excerptStandings.length > 0 && (
                <StandingsTable
                  compact
                  accentColor={getCompetitionFamilyColor(competition)}
                  standings={excerptStandings}
                  title={null}
                />
              )}
              {hasStandings && (
                <Link className={PILL_CLASS} href={`${seasonHref}/standings`}>
                  順位表をすべて見る
                </Link>
              )}
            </section>
          )}

          {recentReviews.length > 0 && (
            <section
              aria-labelledby="recent-reviews-heading"
              className={SECTION_CLASS}
            >
              <div className="flex items-center justify-between gap-2">
                <h2
                  className={`${HEADING_CLASS} whitespace-nowrap max-[359px]:text-xl`}
                  id="recent-reviews-heading"
                >
                  最近のレビュー
                </h2>
                <SpoilerGuardToggle
                  className="shrink-0 border-[var(--color-ink)] max-[359px]:px-2"
                  location="competition_reviews"
                />
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:gap-4">
                {recentReviews.map((match) => (
                  <MatchBand
                    headline={getResultHeadline(match, reviewEvents[match.id])}
                    key={match.id}
                    location="competition_reviews"
                    match={match}
                    tag={getRoundName(match, competition)}
                    venueLabel={`${formatShortJstDate(match.kickoffAt).replace("/", "月")}日`}
                  />
                ))}
              </div>
            </section>
          )}

          {pastSeasons.length > 0 && (
            <section
              aria-labelledby="past-seasons-heading"
              className={SECTION_CLASS}
            >
              <h2 className={HEADING_CLASS} id="past-seasons-heading">
                {pastRankings.some((ranking) => ranking.length > 0)
                  ? "年ごとの順位"
                  : "これまでのシーズン"}
              </h2>
              {isRoundRobin ? (
                <SeasonRankings
                  seasons={pastSeasons.map((season, index) => ({
                    href:
                      season.publishedContentCount > 0
                        ? `/c/${competition}/${season.season}`
                        : null,
                    matchCount: season.matchCount,
                    ranking: pastRankings[index] ?? [],
                    season: season.season,
                  }))}
                />
              ) : (
                <ul className="mt-2 grid gap-x-10 sm:grid-cols-2">
                  {pastSeasons.map((season) => {
                    const last = lastMatches.get(season.id);
                    const final =
                      last && getRoundName(last, competition) === "決勝"
                        ? last
                        : null;
                    const winner = final && getWinnerName(final);

                    return (
                      <li
                        className="border-b border-[var(--color-rule)] pb-4 pt-2"
                        key={season.slug}
                      >
                        {season.publishedContentCount > 0 ? (
                          <Link
                            className="group flex min-h-11 items-center gap-3.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                            href={`/c/${competition}/${season.season}`}
                          >
                            <span className="font-number text-xl font-bold">
                              {season.season}
                            </span>
                            <span className="text-sm underline underline-offset-4 group-hover:text-[var(--color-accent)]">
                              {season.matchCount}試合の日程と結果
                            </span>
                          </Link>
                        ) : (
                          <p className="flex min-h-11 items-center gap-3.5 text-[var(--color-ink-muted)]">
                            <span className="font-number text-xl font-bold">
                              {season.season}
                            </span>
                            <span className="text-sm">準備中</span>
                          </p>
                        )}
                        {final ? (
                          <div className="mt-1 grid">
                            <MatchBand
                              headline={winner && `${winner} 優勝`}
                              location="competition_finals"
                              match={final}
                              scoreLabel="決勝"
                              venueLabel={null}
                            />
                          </div>
                        ) : (
                          season.slug !== latestSeason.slug &&
                          season.champion && (
                            <p className="text-sm font-bold">
                              優勝: {season.champion}
                            </p>
                          )
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}

          {showBroadcast && (
            <section
              aria-labelledby="broadcast-heading"
              className={SECTION_CLASS}
            >
              <h2 className={HEADING_CLASS} id="broadcast-heading">
                日本での視聴方法
              </h2>
              <div className="flex flex-wrap gap-x-5">
                {seasonBroadcastGuide.services.map((service) => (
                  <a
                    className="inline-flex min-h-11 items-center text-[15px] font-bold underline underline-offset-4 hover:text-[var(--color-accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                    href={service.url}
                    key={service.serviceName}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {service.serviceName}
                  </a>
                ))}
              </div>
              <p className="max-w-3xl text-[15px] leading-7">
                {seasonBroadcastGuide.answer}
              </p>
            </section>
          )}

          <CompetitionViewingGuide
            hideBroadcastServices={showBroadcast}
            markdown={guide?.guideJa ?? null}
            sourceUrl={guide?.sourceUrl ?? null}
            verifiedAt={guide?.verifiedAt ?? null}
          />
        </div>
      </TouchlineMotion>
    </UserStateProvider>
  );
}
