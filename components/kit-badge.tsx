import { KIT_BADGE_PATH } from "@/lib/format/team-kit";

import type { ResolvedTeamKit } from "@/lib/format/team-kit";

export function KitBadge({
  kit,
  text,
}: {
  kit: ResolvedTeamKit;
  text: string;
}) {
  return (
    <>
      <path d={KIT_BADGE_PATH} fill={kit.accent} />
      <path
        d={KIT_BADGE_PATH}
        fill={kit.ground}
        transform="translate(16 16.5) scale(.86) translate(-16 -16.5)"
      />
      <text
        className="font-number"
        fill={kit.nameColor}
        fontSize={8.6}
        fontWeight={700}
        lengthAdjust={text.length >= 4 ? "spacingAndGlyphs" : undefined}
        textAnchor="middle"
        textLength={text.length >= 4 ? 17 : undefined}
        x={16}
        y={19.6}
      >
        {text}
      </text>
    </>
  );
}
