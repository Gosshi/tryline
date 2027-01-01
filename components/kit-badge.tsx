import type { ResolvedTeamKit } from "@/lib/format/team-kit";

const SHIELD = "M16 2 L29 7 L29 18.5 Q29 27 16 31 Q3 27 3 18.5 L3 7 Z";

export function KitBadge({
  kit,
  text,
}: {
  kit: ResolvedTeamKit;
  text: string;
}) {
  return (
    <>
      <path d={SHIELD} fill={kit.accent} />
      <path
        d={SHIELD}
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
