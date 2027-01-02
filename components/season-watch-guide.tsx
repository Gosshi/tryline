import { TrackedLink } from "@/components/tracked-link";
import { getBroadcastKindLabel } from "@/lib/format/broadcast";

import type { SeasonBroadcastGuide } from "@/lib/format/season-summary";

export function SeasonWatchGuide({
  competitionSlug,
  guide,
  season,
}: {
  competitionSlug: string;
  guide: SeasonBroadcastGuide;
  season: string;
}) {
  return (
    <section
      aria-labelledby="season-watch-guide-heading"
      className="border-t border-[var(--color-ink)] pt-3"
    >
      <h2
        id="season-watch-guide-heading"
        className="text-[13px] font-bold text-[var(--color-brass)]"
      >
        日本での視聴方法
      </h2>
      <div className="flex flex-wrap gap-x-5">
        {guide.services.map((service) => (
          <TrackedLink
            analytics={{
              cta_id: "hub_watch_service",
              cta_location: "hub_watch_guide",
              destination: "broadcast_service",
              label: service.serviceName,
              competition_slug: competitionSlug,
              season,
            }}
            className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold underline underline-offset-4 hover:text-[var(--color-accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            href={service.url}
            key={service.serviceName}
            rel="noopener noreferrer"
            target="_blank"
          >
            <span className="text-xs text-[var(--color-ink-muted)]">
              {getBroadcastKindLabel(service.kind)}
            </span>{" "}
            {service.serviceName}
          </TrackedLink>
        ))}
      </div>
      <p className="text-[13px] leading-6 text-[var(--color-ink-muted)]">
        {guide.answer}
      </p>
    </section>
  );
}
