import Link from "next/link";
import { notFound } from "next/navigation";

import { LangToggle } from "@/components/lang-toggle";
import { MatchContentSection } from "@/components/match-content-section";
import { MatchEventsSection } from "@/components/match-events-section";
import { MatchHeader } from "@/components/match-header";
import { MatchLineupsSection } from "@/components/match-lineups-section";
import { MatchSpoilerBoundary } from "@/components/match-spoiler-boundary";
import { PremiumMatchChat } from "@/components/premium-match-chat";
import { PremiumRecapSection } from "@/components/premium-recap-section";
import { SampleRecapCta } from "@/components/sample-recap-cta";
import { UserStateProvider } from "@/components/user-state-provider";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { getMatchEventsForMatch } from "@/lib/db/queries/match-events";
import { getMatchLineupsForMatch } from "@/lib/db/queries/match-lineups";
import {
  getMatchById,
  getMatchContentEn,
  listPrerenderMatchIds,
} from "@/lib/db/queries/matches";
import { formatCompetitionTitle } from "@/lib/format/competition";
import { formatRoundLabel } from "@/lib/format/round-label";
import { buildScoringFigure } from "@/lib/format/scoring-figure";
import { isUuid } from "@/lib/ids";
import { extractDescription } from "@/lib/match-content/description";
import { splitRecapForPaywall } from "@/lib/match-content/markdown";
import { isSampleMatch } from "@/lib/sample-matches";
import { createMatchOgImage } from "@/lib/seo/og-image";
import { SITE_URL } from "@/lib/site";

import type { Metadata } from "next";

type MatchEnglishPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const revalidate = 3600;

export async function generateStaticParams() {
  const matches = await listPrerenderMatchIds();

  return matches
    .filter((match) => match.competitionFamily === "league-one")
    .map(({ id }) => ({ id }));
}

export async function generateMetadata({
  params,
}: MatchEnglishPageProps): Promise<Metadata> {
  const { id } = await params;
  if (!isUuid(id)) {
    return { title: "Match Not Found" };
  }

  const [match, content] = await Promise.all([
    getMatchById(id),
    getMatchContentEn(id),
  ]);

  if (!match || (!content.preview && !content.recap)) {
    return {
      title: "Match Not Found",
    };
  }

  const competition = formatCompetitionTitle(
    match.competition.name,
    match.competition.season,
    "en",
  );
  const homeDisplayName = match.homeTeam.englishName ?? match.homeTeam.name;
  const awayDisplayName = match.awayTeam.englishName ?? match.awayTeam.name;
  const title = `${homeDisplayName} vs ${awayDisplayName} — ${competition}`;
  const sourceContent = content.recap ?? content.preview;
  const description = sourceContent
    ? extractDescription(sourceContent.contentMdJa)
    : `${homeDisplayName} vs ${awayDisplayName} rugby match analysis.`;
  const score =
    match.homeScore !== null && match.awayScore !== null
      ? `${match.homeScore}–${match.awayScore}`
      : undefined;

  return {
    alternates: {
      canonical: `/matches/${id}/en`,
      languages: {
        en: `/matches/${id}/en`,
        ja: `/matches/${id}`,
      },
    },
    description,
    openGraph: {
      description,
      images: [
        createMatchOgImage({
          away: awayDisplayName,
          competition,
          home: homeDisplayName,
          score,
          status: match.status === "in_progress" ? "live" : match.status,
        }),
      ],
      title,
      type: "article",
      url: `${SITE_URL}/matches/${id}/en`,
    },
    title,
  };
}

export default async function MatchEnglishPage({
  params,
}: MatchEnglishPageProps) {
  const { id } = await params;
  if (!isUuid(id)) {
    notFound();
  }

  const [match, englishContent, events, lineups] = await Promise.all([
    getMatchById(id),
    getMatchContentEn(id),
    getMatchEventsForMatch(id),
    getMatchLineupsForMatch(id),
  ]);

  if (!match || (!englishContent.preview && !englishContent.recap)) {
    notFound();
  }

  const homeDisplayName = match.homeTeam.englishName ?? match.homeTeam.name;
  const awayDisplayName = match.awayTeam.englishName ?? match.awayTeam.name;
  const scoring = buildScoringFigure({
    awayScore: match.awayScore,
    awayTeamId: match.awayTeamId,
    events,
    homeScore: match.homeScore,
    homeTeamId: match.homeTeamId,
    status: match.status,
  });
  const isSample = await isSampleMatch(id);
  const isFreeSampleRecap =
    isSample && englishContent.recap !== null;
  const recapSplit = PREMIUM_SALES_ENABLED && englishContent.recap
    ? splitRecapForPaywall(englishContent.recap.contentMdJa)
    : null;
  const freeRecapContent =
    englishContent.recap && recapSplit
      ? { ...englishContent.recap, contentMdJa: recapSplit.freeMd }
      : englishContent.recap;

  return (
    <UserStateProvider>
      <MatchSpoilerBoundary key={id} finished={match.status === "finished"}>
      <main className="min-h-screen bg-paper">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 md:px-8">
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-[var(--color-ink-muted)]">
            <li>
              <Link
                className="transition-colors hover:text-[var(--color-ink)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                href={`/c/${match.competition.family}/${match.competition.season}`}
              >
                {formatCompetitionTitle(
                  match.competition.name,
                  match.competition.season,
                  "en",
                )}
              </Link>
            </li>
            {match.round !== null && (
              <>
                <li aria-hidden className="select-none">
                  /
                </li>
                <li className="text-[var(--color-ink)]">
                  {formatRoundLabel(match.round, match.competition.family)}
                </li>
              </>
            )}
          </ol>
        </nav>

        <MatchHeader
          awayDisplayName={awayDisplayName}
          homeDisplayName={homeDisplayName}
          language="en"
          match={match}
          scoring={scoring}
        />

        <PremiumMatchChat isSample={isSample} matchId={id} />

        <div className="flex items-center justify-end">
          <LangToggle currentLang="en" matchId={match.id} />
        </div>

        <MatchEventsSection
          awayTeamId={match.awayTeamId}
          awayTeamName={awayDisplayName}
          awayTeamSlug={match.awayTeam.slug}
          events={events}
          finalAwayScore={match.awayScore}
          finalHomeScore={match.homeScore}
          homeTeamId={match.homeTeamId}
          homeTeamName={homeDisplayName}
          homeTeamSlug={match.homeTeam.slug}
          status={match.status}
        />

        <MatchLineupsSection
          awayTeamName={awayDisplayName}
          homeTeamId={match.homeTeamId}
          homeTeamName={homeDisplayName}
          players={lineups}
        />

        <section className="space-y-4">
          {englishContent.preview && (
            <MatchContentSection
              content={englishContent.preview}
              contentType="preview"
              isPremium={true}
              language="en"
              match={match}
              showCta={false}
            />
          )}
          {englishContent.recap && (
            isFreeSampleRecap ? (
              <>
                <MatchContentSection
                  content={englishContent.recap}
                  contentType="recap"
                  isPremium={true}
                  language="en"
                  match={match}
                />
                {PREMIUM_SALES_ENABLED && <SampleRecapCta language="en" matchId={id} />}
              </>
            ) : (
              <PremiumRecapSection
                content={freeRecapContent}
                hasLockedContent={recapSplit?.hasLocked ?? false}
                language="en"
                match={match}
                nextLockedHeading={recapSplit?.nextHeadingText ?? null}
              />
            )
          )}
        </section>
        </div>
      </main>
      </MatchSpoilerBoundary>
    </UserStateProvider>
  );
}
