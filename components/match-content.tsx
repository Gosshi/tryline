import { Fragment } from "react";

import { PaywallViewBoundary } from "@/components/paywall-view-tracker";
import { TrackedLink } from "@/components/tracked-link";
import { PREMIUM_SALES_ENABLED } from "@/lib/billing/paywall";
import { parseMarkdown, selectMatchLead } from "@/lib/match-content/markdown";

import type { PublishedMatchContent } from "@/lib/db/queries/match-content";
import type { MarkdownBlock } from "@/lib/match-content/markdown";

type MatchContentProps = {
  content: PublishedMatchContent;
  contentType: "preview" | "recap";
  hasLockedContent?: boolean;
  hideLead?: boolean;
  isPremium: boolean;
  isSample?: boolean;
  language?: "ja" | "en";
  lockedContentMd?: string | null;
  lockedLoading?: boolean;
  matchId?: string;
  matchTitle?: string;
  nextLockedHeading?: string | null;
  showCta?: boolean;
};

type InlineChunk =
  | { type: "text"; value: string }
  | { type: "link"; href: string; text: string };

function formatGeneratedAt(generatedAt: string, language: "ja" | "en"): string {
  const formatter = new Intl.DateTimeFormat(
    language === "en" ? "en-US" : "ja-JP",
    {
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
      minute: "2-digit",
      month: "2-digit",
      timeZone: "Asia/Tokyo",
      year: "numeric",
    },
  );

  const parts = formatter.formatToParts(new Date(generatedAt));
  const indexedParts = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  if (language === "ja") {
    return `${indexedParts.year}年${Number(indexedParts.month)}月${Number(indexedParts.day)}日更新`;
  }

  const timestamp = `${indexedParts.year}-${indexedParts.month}-${indexedParts.day} ${indexedParts.hour}:${indexedParts.minute} JST`;

  return `Updated ${timestamp}`;
}

function toHeadingId(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^\w぀-ヿ一-鿿-]/g, "")
    .slice(0, 60);
}

function parseInline(text: string): InlineChunk[] {
  const chunks: InlineChunk[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  let cursor = 0;

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;

    if (index > cursor) {
      chunks.push({ type: "text", value: text.slice(cursor, index) });
    }

    const [, linkText = "", href = "#"] = match;
    chunks.push({ href, text: linkText, type: "link" });
    cursor = index + match[0].length;
  }

  if (cursor < text.length) {
    chunks.push({ type: "text", value: text.slice(cursor) });
  }

  return chunks.map((chunk) =>
    chunk.type === "text"
      ? {
          ...chunk,
          value: chunk.value.replace(/[*_~`]/g, ""),
        }
      : chunk,
  );
}

function splitAtSecondHeading(blocks: MarkdownBlock[]): {
  free: MarkdownBlock[];
  locked: MarkdownBlock[];
} {
  let h1Count = 0;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];

    if (block?.type === "heading" && block.level === 1) {
      h1Count += 1;

      if (h1Count === 2) {
        return { free: blocks.slice(0, i), locked: blocks.slice(i) };
      }
    }
  }

  let h2Count = 0;

  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];

    if (block?.type === "heading" && block.level === 2) {
      h2Count += 1;

      if (h2Count === 2) {
        return { free: blocks.slice(0, i), locked: blocks.slice(i) };
      }
    }
  }

  return { free: blocks, locked: [] };
}

function renderInline(text: string) {
  return parseInline(text).map((chunk, index) => {
    if (chunk.type === "text") {
      return <Fragment key={`text-${index}`}>{chunk.value}</Fragment>;
    }

    return (
      <a
        className="underline underline-offset-4 hover:text-[var(--color-accent)]"
        href={chunk.href}
        key={`link-${index}`}
        rel="noreferrer noopener"
        target="_blank"
      >
        {chunk.text}
      </a>
    );
  });
}

function renderBlock(block: MarkdownBlock, index: number) {
  if (block.type === "blockquote") {
    return (
      <blockquote
        className="font-heading text-xl font-extrabold leading-relaxed text-[var(--color-accent)]"
        key={index}
      >
        {renderInline(block.text)}
      </blockquote>
    );
  }

  if (block.type === "heading") {
    if (block.level <= 1) {
      return (
        <h3
          className="scroll-mt-6 pt-2 font-heading first:pt-0 text-2xl font-extrabold leading-snug text-[var(--color-ink)]"
          id={toHeadingId(block.text)}
          key={index}
        >
          {renderInline(block.text)}
        </h3>
      );
    }

    return (
      <h4
        className="text-[17px] font-extrabold text-[var(--color-ink)]"
        key={index}
      >
        {renderInline(block.text)}
      </h4>
    );
  }

  if (block.type === "list") {
    return (
      <ul className="list-disc space-y-1 pl-6" key={index}>
        {block.items.map((item, itemIndex) => (
          <li key={`${index}-${itemIndex}`}>{renderInline(item)}</li>
        ))}
      </ul>
    );
  }

  if (block.type === "ordered-list") {
    return (
      <ol className="list-decimal space-y-1 pl-6" key={index}>
        {block.items.map((item, itemIndex) => (
          <li key={`${index}-${itemIndex}`}>{renderInline(item)}</li>
        ))}
      </ol>
    );
  }

  if (block.type === "table") {
    const [header = [], ...body] = block.rows;

    return (
      <div className="overflow-x-auto" key={index}>
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              {header.map((cell, cellIndex) => (
                <th
                  className="border px-2 py-1 text-left"
                  key={`${index}-h-${cellIndex}`}
                >
                  {renderInline(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, rowIndex) => (
              <tr key={`${index}-r-${rowIndex}`}>
                {row.map((cell, cellIndex) => (
                  <td
                    className="border px-2 py-1"
                    key={`${index}-c-${rowIndex}-${cellIndex}`}
                  >
                    {renderInline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <p key={index}>{renderInline(block.text)}</p>
  );
}

export function MatchContent({
  content,
  contentType,
  hasLockedContent = false,
  hideLead = false,
  isPremium,
  isSample = false,
  language = "ja",
  lockedContentMd = null,
  lockedLoading = false,
  matchId,
  matchTitle,
  nextLockedHeading = null,
  showCta = true,
}: MatchContentProps) {
  const isLocked = !isPremium;
  const combinedMarkdown =
    isPremium && lockedContentMd
      ? `${content.contentMdJa.trim()}\n\n${lockedContentMd.trim()}`
      : content.contentMdJa;
  const removeLead = (input: MarkdownBlock[]) => {
    if (!hideLead) {
      return input;
    }

    const { headingIndex, lead } = selectMatchLead(input);
    return input.filter(
      (_, index) => index !== headingIndex && index !== lead?.index,
    );
  };
  const allBlocks = parseMarkdown(combinedMarkdown);
  const freeBlocks = parseMarkdown(content.contentMdJa);
  const previewSplit =
    isLocked && contentType === "preview"
      ? splitAtSecondHeading(allBlocks)
      : { free: allBlocks, locked: [] };
  const visibleBlocks =
    isLocked && contentType === "recap"
      ? freeBlocks
      : isLocked
        ? previewSplit.free
        : allBlocks;
  const blocks = removeLead(visibleBlocks);
  const lockedBlocks =
    isLocked && contentType === "recap"
      ? []
      : isLocked
        ? previewSplit.locked
        : [];
  const nextHeading = isLocked
    ? contentType === "recap" && nextLockedHeading
      ? ({ level: 1, text: nextLockedHeading, type: "heading" } as const)
      : (lockedBlocks.find(
          (block): block is Extract<MarkdownBlock, { type: "heading" }> =>
            block.type === "heading",
        ) ?? undefined)
    : undefined;
  const hasLockedBlocks =
    isLocked &&
    (contentType === "recap" ? hasLockedContent : lockedBlocks.length > 0);
  return (
    <>
      <div className="relative max-w-[42em] space-y-5 text-[17px] leading-[1.95] text-[var(--color-ink)]">
        {blocks.map(renderBlock)}
        {nextHeading && (
          <p className="relative z-10 text-sm font-bold text-[var(--color-ink-muted)]">
            {language === "en" ? "Next section" : "次のセクション"}
            <span className="ml-2 text-[var(--color-ink)]">
              {nextHeading.text}
            </span>
          </p>
        )}
        {hasLockedBlocks && (
          <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-[var(--color-paper)] to-transparent" />
        )}
      </div>
      {hasLockedBlocks && lockedLoading && (
        <div
          aria-live="polite"
          className="mt-4 space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-4"
        >
          <div className="h-3 w-28 animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-full animate-pulse rounded bg-slate-200" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200" />
        </div>
      )}
      {PREMIUM_SALES_ENABLED && hasLockedBlocks && showCta && !lockedLoading && (
        <PaywallViewBoundary
          contentType={contentType}
          isSample={isSample}
          matchId={matchId}
          paywallLocation="match_content_locked_blocks"
        >
          <div className="mt-4 flex flex-col items-center gap-3 text-center">
            <p className="text-sm font-semibold text-slate-800">
            {language === "en"
              ? matchTitle
                ? `Read the full ${matchTitle} analysis with Premium`
                : "The full article is available with Premium"
              : matchTitle
                ? `${matchTitle} の勝負どころを最後まで読む`
                : "続きは Premium でご覧いただけます"}
          </p>
          <TrackedLink
            analytics={{
              content_type: contentType,
              cta_id: "match_content_locked_pricing",
              cta_location: "match_content_locked_blocks",
              destination: "pricing",
              label:
                language === "en"
                  ? "Read with Premium"
                  : matchTitle
                    ? "7日間無料でレビュー全文を読む"
                    : "Premium で全文を読む",
              language,
            }}
            className="inline-flex min-h-11 items-center rounded-full bg-[var(--color-accent)] px-5 text-sm font-bold text-white hover:bg-[var(--color-ink)]"
            href="/pricing"
          >
            {language === "en"
              ? "Read with Premium"
              : matchTitle
                ? "7日間無料でレビュー全文を読む"
                : "Premium で全文を読む"}
            </TrackedLink>
          </div>
        </PaywallViewBoundary>
      )}
      <p className="mt-6 text-[13px] text-[var(--color-ink-muted)]">
        <time dateTime={content.generatedAt}>
          {formatGeneratedAt(content.generatedAt, language)}
        </time>
      </p>
    </>
  );
}
