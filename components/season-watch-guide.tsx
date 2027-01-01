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
      className="rounded-[var(--radius-md)] bg-white p-4 shadow-[var(--shadow-soft)] sm:p-6"
    >
      <h2
        id="season-watch-guide-heading"
        className="font-heading text-xl font-extrabold text-[var(--color-ink)] sm:text-2xl"
      >
        日本での視聴方法
      </h2>
      <div className="mt-2 flex flex-wrap gap-2">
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
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--color-accent)] px-3 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-panel)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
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
      <p className="mt-2 text-sm leading-6 text-[var(--color-ink-muted)]">
        {guide.answer}
      </p>
    </section>
  );
}
