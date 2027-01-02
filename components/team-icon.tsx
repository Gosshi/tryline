import { KitBadge } from "@/components/kit-badge";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import { getTeamBadgeText, type ResolvedTeamKit } from "@/lib/format/team-kit";

/** 国は国旗、クラブはチームの色の盾。名前は必ず横に文字で置く。 */
export function TeamIcon({
  kit,
  team,
}: {
  kit: ResolvedTeamKit;
  team: { shortCode: string; slug: string };
}) {
  const flag = getTeamFlagSvg(team.slug);

  return flag ? (
    <svg
      aria-hidden
      className="h-[22px] w-[33px] shrink-0 outline outline-1 outline-[var(--color-ink)]"
      dangerouslySetInnerHTML={{ __html: flag }}
      viewBox="0 0 3 2"
    />
  ) : (
    <svg aria-hidden className="h-8 w-8 shrink-0" viewBox="0 0 32 33">
      <KitBadge kit={kit} text={getTeamBadgeText(team.slug, team.shortCode)} />
    </svg>
  );
}
