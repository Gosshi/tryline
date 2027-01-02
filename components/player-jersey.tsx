import { resolveTeamKit } from "@/lib/format/team-kit";

const NAME_PARTICLE = /^(?:de|der|den|du|la|le|van|von|ter)$/i;

/** 背中に入れる名前。英字は姓だけ、「ショーン・スティーブンソン」は後ろ、「田村 煕」は前。 */
export function getJerseyName(name: string): string {
  const words = name.trim().split(/\s+/);

  if (!/[a-z]/i.test(name)) {
    return words.length > 1 ? words[0]! : name.split("・").at(-1)!;
  }

  let start = words.length - 1;
  while (start > 1 && NAME_PARTICLE.test(words[start - 1]!)) start -= 1;

  return words.slice(start).join(" ").toUpperCase();
}

export function PlayerJersey({
  jerseyNumber,
  name,
  teamSlug,
}: {
  jerseyNumber: number | null;
  name: string;
  teamSlug: string;
}) {
  const kit = resolveTeamKit(teamSlug);
  const jerseyName = getJerseyName(name);
  const nameWidth = [...jerseyName].reduce(
    (width, char) => width + (char.charCodeAt(0) < 0x2000 ? 0.82 : 1.08),
    0,
  );


  return (
    <svg
      aria-label={
        jerseyNumber === null
          ? "クラブの色のジャージ"
          : `背番号${jerseyNumber}のジャージ`
      }
      className="h-auto w-full"
      role="img"
      viewBox="0 0 240 236"
    >
      <path
        d="M78 14 L20 44 L2 112 L44 126 L54 96 V232 H186 V96 L196 126 L238 112 L220 44 L162 14 Q120 34 78 14Z"
        fill={kit.ground}
        stroke="#17191f"
        strokeWidth={1.5}
      />
      <path d="M78 14 Q120 34 162 14 L170 18 Q120 46 70 18Z" fill={kit.accent} />
      <path
        d="M5 101 L47 115 L44 126 L2 112Z M235 101 L193 115 L196 126 L238 112Z"
        fill={kit.accent}
      />
      <text
        className="font-number font-bold"
        fill={kit.nameColor}
        fontSize={Math.min(22, 124 / nameWidth)}
        letterSpacing={1.5}
        textAnchor="middle"
        x={120}
        y={78}
      >
        {jerseyName}
      </text>
      {jerseyNumber !== null && (
        <text
          className="font-number font-bold"
          fill={kit.nameColor}
          fontSize={138}
          textAnchor="middle"
          x={120}
          y={198}
        >
          {jerseyNumber}
        </text>
      )}
    </svg>
  );
}
