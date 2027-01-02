import { KitBadge } from "@/components/kit-badge";
import { buildPitchShapes, getCrossbarY } from "@/lib/format/pitch-shapes";
import { getTeamFlagSvg } from "@/lib/format/team-identity";
import { getTeamBadgeText, resolveTeamKit } from "@/lib/format/team-kit";

const LAYOUTS = {
  narrow: {
    height: 226,
    markWidth: 98,
    postHalfWidth: 66,
    postTop: 14,
    strokeWidth: 10,
    tryLine: 200,
    width: 390,
  },
  wide: {
    height: 360,
    markWidth: 180,
    postHalfWidth: 130,
    postTop: 18,
    strokeWidth: 12,
    tryLine: 316,
    width: 1088,
  },
};

/** チームの色を一面に使い、ポールの間に国旗か盾を置く。 */
export function TeamPitch({
  team,
}: {
  team: { shortCode: string; slug: string };
}) {
  const kit = resolveTeamKit(team.slug);
  const flag = getTeamFlagSvg(team.slug);

  return (["narrow", "wide"] as const).map((layout) => {
    const pitch = LAYOUTS[layout];
    const centerY =
      (pitch.postTop + getCrossbarY(pitch.tryLine, pitch.postHalfWidth)) / 2;
    const frame = {
      height: (pitch.markWidth * 2) / 3,
      width: pitch.markWidth,
      x: (pitch.width - pitch.markWidth) / 2,
      y: centerY - pitch.markWidth / 3,
    };

    return (
      <svg
        aria-hidden
        className={`h-auto w-full ${layout === "narrow" ? "sm:hidden" : "hidden sm:block"}`}
        data-pitch-figure={layout}
        key={layout}
        viewBox={`0 0 ${pitch.width} ${pitch.height}`}
      >
        <g
          dangerouslySetInnerHTML={{
            __html: buildPitchShapes({ ...pitch, away: kit, home: kit }),
          }}
        />
        <g className="tl-pitch-mark">
          {flag ? (
            <>
              <svg
                {...frame}
                dangerouslySetInnerHTML={{ __html: flag }}
                viewBox="0 0 3 2"
              />
              <rect {...frame} fill="none" stroke="#17191f" strokeWidth={5} />
              <rect {...frame} fill="none" stroke="#ffffff" strokeWidth={3} />
            </>
          ) : (
            <g
              transform={`translate(${pitch.width / 2} ${centerY}) scale(${(pitch.markWidth * 0.76) / 29}) translate(-16 -16.5)`}
            >
              <KitBadge
                kit={kit}
                text={getTeamBadgeText(team.slug, team.shortCode)}
              />
            </g>
          )}
        </g>
      </svg>
    );
  });
}
