import { ContentPlaceholder } from "@/components/content-placeholder";
import { MatchContent } from "@/components/match-content";
import { publishesMatchArticles } from "@/lib/competitions/article-policy";
import { parseMarkdown, selectMatchLead } from "@/lib/match-content/markdown";
import { deriveContentState } from "@/lib/match-content/state";

import type { PublishedMatchContent } from "@/lib/db/queries/match-content";
import type { MatchDetail } from "@/lib/db/queries/matches";
import type { ReactNode } from "react";

type MatchContentSectionProps = {
  contentType: "preview" | "recap";
  content: PublishedMatchContent | null;
  afterBody?: ReactNode;
  betweenLeadAndBody?: ReactNode;
  hasLockedContent?: boolean;
  isPremium: boolean;
  isSample?: boolean;
  language?: "ja" | "en";
  lockedContentMd?: string | null;
  lockedLoading?: boolean;
  match: MatchDetail;
  nextLockedHeading?: string | null;
  showCta?: boolean;
};

const TITLES = {
  en: {
    preview: "Preview",
    recap: "Review",
  },
  ja: {
    preview: "プレビュー",
    recap: "レビュー",
  },
} as const;

export function MatchContentSection({
  afterBody,
  betweenLeadAndBody,
  content,
  contentType,
  hasLockedContent,
  isPremium,
  isSample = false,
  language = "ja",
  lockedContentMd,
  lockedLoading,
  match,
  nextLockedHeading,
  showCta,
}: MatchContentSectionProps) {
  const state = publishesMatchArticles(match.competition.family)
    ? deriveContentState({
        contentType,
        kickoffAt: new Date(match.kickoffAt),
        matchStatus: match.status,
        now: new Date(),
      })
    : "not_covered";
  const matchTitle =
    language === "en"
      ? `${match.homeTeam.englishName ?? match.homeTeam.name} vs ${match.awayTeam.englishName ?? match.awayTeam.name}`
      : `${match.homeTeam.name} 対 ${match.awayTeam.name}`;
  const blocks = content ? parseMarkdown(content.contentMdJa) : [];
  const { headingIndex, lead } = selectMatchLead(blocks);
  const contentHeading = headingIndex === null ? null : blocks[headingIndex];
  const sectionTitle =
    contentHeading?.type === "heading"
      ? contentHeading.text
      : TITLES[language][contentType];

  const isRecap = contentType === "recap";

  return (
    <div
      className="space-y-9"
      data-spoiler-content={
        isRecap && match.status === "finished" ? "recap" : undefined
      }
    >
      <section>
        <h2
          className={
            isRecap && lead
              ? "sr-only"
              : "font-heading text-2xl font-extrabold text-[var(--color-ink)]"
          }
        >
          {sectionTitle}
        </h2>
        {lead && (
          <p className="max-w-[32em] font-heading text-xl font-extrabold leading-[1.75] text-[var(--color-ink)] sm:text-[26px]">
            {lead.text}
          </p>
        )}
        {!content && (
          <div className="mt-3">
            <ContentPlaceholder state={state} type={contentType} />
          </div>
        )}
      </section>

      {content && betweenLeadAndBody}

      {content && (
        <section className="border-t-[3px] border-[var(--color-ink)] pt-4 [border-top-style:double]">
          <h2 className="sr-only">
            {language === "en"
              ? `${TITLES.en[contentType]} article`
              : `${TITLES.ja[contentType]}本文`}
          </h2>
          <MatchContent
            content={content}
            contentType={contentType}
            hasLockedContent={hasLockedContent}
            hideLead
            isPremium={isPremium}
            isSample={isSample}
            language={language}
            lockedContentMd={lockedContentMd}
            lockedLoading={lockedLoading}
            matchId={match.id}
            matchTitle={matchTitle}
            nextLockedHeading={nextLockedHeading}
            showCta={showCta}
          />
          {afterBody}
        </section>
      )}
    </div>
  );
}
