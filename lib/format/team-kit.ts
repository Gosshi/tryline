/** 盾の輪郭。32×33 の座標で描く。 */
export const KIT_BADGE_PATH =
  "M16 2 L29 7 L29 18.5 Q29 27 16 31 Q3 27 3 18.5 L3 7 Z";

export type TeamKit = { ground: string; accent: string; label: string };

export type ResolvedTeamKit = {
  ground: string;
  accent: string;
  label: string | null;
  nameColor: string;
  ballTextColor: string;
  ballStroke: string;
  lineColor: string;
};

const TEAM_KITS: Record<string, TeamKit> = {
  "new-zealand": { ground: "#000000", accent: "#ffffff", label: "NZ" },
  "south-africa": { ground: "#00553b", accent: "#ffb81c", label: "南アフリカ" },
  australia: { ground: "#ffb81c", accent: "#00432f", label: "豪州" },
  argentina: { ground: "#74acdf", accent: "#ffffff", label: "アルゼンチン" },
  england: { ground: "#ffffff", accent: "#c8102e", label: "イングランド" },
  ireland: { ground: "#00804c", accent: "#ffffff", label: "アイルランド" },
  france: { ground: "#1f3f93", accent: "#ffffff", label: "フランス" },
  scotland: { ground: "#14264a", accent: "#ffffff", label: "スコットランド" },
  wales: { ground: "#c8102e", accent: "#ffffff", label: "ウェールズ" },
  italy: { ground: "#0a68b8", accent: "#ffffff", label: "イタリア" },
  japan: { ground: "#bf1a2f", accent: "#ffffff", label: "日本" },
  fiji: { ground: "#ffffff", accent: "#000000", label: "フィジー" },
  samoa: { ground: "#0b3c8f", accent: "#ffffff", label: "サモア" },
  tonga: { ground: "#b3081f", accent: "#ffffff", label: "トンガ" },
  georgia: { ground: "#8a1a2b", accent: "#ffffff", label: "ジョージア" },
  usa: { ground: "#1b2a52", accent: "#ffffff", label: "アメリカ" },
  canada: { ground: "#d3122a", accent: "#ffffff", label: "カナダ" },
  uruguay: { ground: "#6fb7e4", accent: "#000000", label: "ウルグアイ" },
  chile: { ground: "#cf1f2b", accent: "#ffffff", label: "チリ" },
  portugal: { ground: "#a8101f", accent: "#ffffff", label: "ポルトガル" },
  spain: { ground: "#b8141f", accent: "#ffc72c", label: "スペイン" },
  romania: { ground: "#ffd100", accent: "#002b7f", label: "ルーマニア" },
  namibia: { ground: "#0a3a82", accent: "#ffffff", label: "ナミビア" },
  "hong-kong-china": {
    ground: "#c4122c",
    accent: "#ffffff",
    label: "HK China",
  },
  zimbabwe: { ground: "#00693c", accent: "#ffffff", label: "ジンバブエ" },
  "saitama-wild-knights": {
    ground: "#034c8d",
    accent: "#ffffff",
    label: "埼玉",
  },
  "kubota-spears": { ground: "#f05a22", accent: "#ffffff", label: "S東京ベイ" },
  "toyota-verblitz": { ground: "#12422a", accent: "#d6c27a", label: "トヨタV" },
  "tokyo-suntory-sungoliath": {
    ground: "#e9a745",
    accent: "#000000",
    label: "東京SG",
  },
  "kobelco-kobe-steelers": {
    ground: "#b3202e",
    accent: "#ffffff",
    label: "神戸S",
  },
  "toshiba-brave-lupus": {
    ground: "#e31b23",
    accent: "#ffffff",
    label: "BL武蔵",
  },
  "urayasu-d-rocks": { ground: "#2d3652", accent: "#ffffff", label: "浦安DR" },
  "canon-eagles": { ground: "#d70b1f", accent: "#000000", label: "横浜E" },
  "mitsubishi-dynaboars": {
    ground: "#015926",
    accent: "#ffffff",
    label: "相模原DB",
  },
  "ricoh-black-rams": { ground: "#000000", accent: "#ffffff", label: "BR東京" },
  "shizuoka-blue-revs": {
    ground: "#1948d3",
    accent: "#ffffff",
    label: "静岡BR",
  },
  "honda-heat": { ground: "#000000", accent: "#e60013", label: "栃木H" },
  bath: { ground: "#123e7c", accent: "#ffffff", label: "バース" },
  "bristol-bears": {
    ground: "#0b1f3a",
    accent: "#ffffff",
    label: "ブリストル",
  },
  "exeter-chiefs": {
    ground: "#000000",
    accent: "#ffffff",
    label: "エクセター",
  },
  gloucester: { ground: "#b5122b", accent: "#ffffff", label: "グロスター" },
  harlequins: { ground: "#4a2a22", accent: "#8fd0ee", label: "クインズ" },
  "leicester-tigers": {
    ground: "#00573f",
    accent: "#ffffff",
    label: "レスター",
  },
  "newcastle-falcons": {
    ground: "#0f1e46",
    accent: "#ffffff",
    label: "ニューカッスル",
  },
  "northampton-saints": {
    ground: "#00563b",
    accent: "#ffc72c",
    label: "セインツ",
  },
  "sale-sharks": { ground: "#14489c", accent: "#ffffff", label: "セール" },
  saracens: { ground: "#000000", accent: "#ee2737", label: "サラセンズ" },
  blues: { ground: "#0a4ea2", accent: "#ffffff", label: "ブルーズ" },
  chiefs: { ground: "#000000", accent: "#ffc72c", label: "チーフス" },
  crusaders: { ground: "#c8102e", accent: "#000000", label: "クルセイダーズ" },
  highlanders: {
    ground: "#10264f",
    accent: "#ffc72c",
    label: "ハイランダーズ",
  },
  hurricanes: { ground: "#ffd100", accent: "#000000", label: "ハリケーンズ" },
  brumbies: { ground: "#0b1f47", accent: "#ffffff", label: "ブランビーズ" },
  force: { ground: "#0a5cab", accent: "#ffc72c", label: "フォース" },
  reds: { ground: "#7a1432", accent: "#ffffff", label: "レッズ" },
  rebels: { ground: "#13294b", accent: "#ffffff", label: "レベルズ" },
  waratahs: { ground: "#7cc4ea", accent: "#10264f", label: "ワラターズ" },
  "fijian-drua": { ground: "#4fb3e0", accent: "#10264f", label: "ドルア" },
  "moana-pasifika": { ground: "#007c80", accent: "#f0e2c4", label: "モアナ" },
  toulouse: { ground: "#000000", accent: "#ee2737", label: "トゥールーズ" },
  toulon: { ground: "#d0112b", accent: "#000000", label: "トゥーロン" },
  "bordeaux-begles": {
    ground: "#651b36",
    accent: "#ffffff",
    label: "ボルドー",
  },
  "la-rochelle": {
    ground: "#000000",
    accent: "#ffd100",
    label: "ラ・ロシェル",
  },
  clermont: { ground: "#ffcf00", accent: "#10306b", label: "クレルモン" },
  "racing-92": { ground: "#8fcdec", accent: "#12305e", label: "ラシン92" },
  "stade-francais": { ground: "#ef4a9b", accent: "#10204a", label: "スタッド" },
  lyon: { ground: "#cf1228", accent: "#000000", label: "リヨン" },
  montpellier: { ground: "#0c2f6b", accent: "#ffffff", label: "モンペリエ" },
  castres: { ground: "#1b62b5", accent: "#ffffff", label: "カストル" },
  bayonne: { ground: "#6db9e4", accent: "#ffffff", label: "バイヨンヌ" },
  pau: { ground: "#00553f", accent: "#ffffff", label: "ポー" },
  perpignan: { ground: "#93b4d2", accent: "#a50f20", label: "ペルピニャン" },
  vannes: { ground: "#14509e", accent: "#ffffff", label: "ヴァンヌ" },
  grenoble: { ground: "#c8142d", accent: "#ffffff", label: "グルノーブル" },
  "us-montauban": {
    ground: "#007a3d",
    accent: "#000000",
    label: "モントーバン",
  },
  leinster: { ground: "#0a3fa0", accent: "#ffffff", label: "レンスター" },
  munster: { ground: "#c8102e", accent: "#ffffff", label: "マンスター" },
  ulster: { ground: "#ffffff", accent: "#c8102e", label: "アルスター" },
  connacht: { ground: "#007a4a", accent: "#ffffff", label: "コノート" },
  "glasgow-warriors": {
    ground: "#000000",
    accent: "#6cc5ea",
    label: "グラスゴー",
  },
  edinburgh: { ground: "#14264a", accent: "#f58a4b", label: "エディンバラ" },
  cardiff: { ground: "#79b9e2", accent: "#000000", label: "カーディフ" },
  ospreys: { ground: "#000000", accent: "#ffffff", label: "オスプレイズ" },
  scarlets: { ground: "#cf1020", accent: "#ffffff", label: "スカーレッツ" },
  dragons: { ground: "#f5a11a", accent: "#000000", label: "ドラゴンズ" },
  benetton: { ground: "#006b3f", accent: "#ffffff", label: "ベネトン" },
  zebre: { ground: "#14285a", accent: "#ffd100", label: "ゼブレ" },
  bulls: { ground: "#6fbce8", accent: "#10264f", label: "ブルズ" },
  lions: { ground: "#c9182b", accent: "#ffffff", label: "ライオンズ" },
  sharks: { ground: "#000000", accent: "#ffffff", label: "シャークス" },
  stormers: { ground: "#123f8c", accent: "#ffffff", label: "ストーマーズ" },
};

const INK = "#17191f";
const WHITE = "#ffffff";
const PAPER = "#f5f2eb";
type KitColors = Pick<ResolvedTeamKit, "ground" | "accent" | "label">;
const UNKNOWN_KIT: KitColors = {
  ground: "#475467",
  accent: WHITE,
  label: null,
};

const TEAM_BADGE_TEXT: Record<string, string> = {
  "saitama-wild-knights": "WK",
  "kubota-spears": "SP",
  "toyota-verblitz": "TV",
  "tokyo-suntory-sungoliath": "SG",
  "kobelco-kobe-steelers": "KS",
  "toshiba-brave-lupus": "BL",
  "urayasu-d-rocks": "DR",
  "canon-eagles": "YE",
  "mitsubishi-dynaboars": "DB",
  "ricoh-black-rams": "BR",
  "shizuoka-blue-revs": "SBR",
  "honda-heat": "TH",
};

export function getTeamBadgeText(slug: string, shortCode: string): string {
  return Object.hasOwn(TEAM_BADGE_TEXT, slug) ? TEAM_BADGE_TEXT[slug]! : shortCode;
}

export function getTeamKitOrNull(slug: string): TeamKit | null {
  return Object.hasOwn(TEAM_KITS, slug) ? TEAM_KITS[slug]! : null;
}

/** 大きな図に載せる名前。入りきらない長さなら短い呼び名にする。 */
export function getTeamPosterName(
  team: { name: string; shortCode: string; slug: string },
  language: "en" | "ja" = "ja",
): string {
  const length = [...team.name].length;
  if (language === "en") return length <= 16 ? team.name : team.shortCode;

  return length <= 8
    ? team.name
    : (getTeamKitOrNull(team.slug)?.label ?? team.shortCode);
}

function linearRgb(hex: string): [number, number, number] {
  const channel = (offset: number) => {
    const srgb = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

function luminance(hex: string): number {
  const [r, g, b] = linearRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

function toOklab(hex: string): [number, number, number] {
  const [r, g, b] = linearRgb(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function colorsAreClose(first: string, second: string): boolean {
  const [l1, a1, b1] = toOklab(first);
  const [l2, a2, b2] = toOklab(second);
  return (l1 < 0.3 && l2 < 0.3) || Math.hypot(l1 - l2, a1 - a2, b1 - b2) < 0.2;
}

function readableTextColor(background: string): string {
  return contrast(INK, background) > contrast(WHITE, background) ? INK : WHITE;
}

function resolveKit({ ground, accent, label }: KitColors): ResolvedTeamKit {
  const ballTextColor = readableTextColor(accent);
  const lineColor =
    contrast(ground, PAPER) >= 2
      ? ground
      : contrast(accent, PAPER) >= 3
        ? accent
        : "#20232a";
  return {
    ground,
    accent,
    label,
    nameColor:
      contrast(accent, ground) >= 4.5 ? accent : readableTextColor(ground),
    ballTextColor,
    ballStroke: ballTextColor === INK ? accent : WHITE,
    lineColor,
  };
}

function swapKit(kit: KitColors): KitColors {
  return { ...kit, ground: kit.accent, accent: kit.ground };
}

export function resolveMatchKits(
  homeSlug: string,
  awaySlug: string,
): { home: ResolvedTeamKit; away: ResolvedTeamKit; dashAwayLine: boolean } {
  let home = getTeamKitOrNull(homeSlug) ?? UNKNOWN_KIT;
  let away = getTeamKitOrNull(awaySlug) ?? UNKNOWN_KIT;
  if (colorsAreClose(home.ground, away.ground)) {
    if (!colorsAreClose(home.ground, away.accent)) {
      away = swapKit(away);
    } else if (!colorsAreClose(home.accent, away.ground)) {
      home = swapKit(home);
    }
  }

  const resolvedHome = resolveKit(home);
  const resolvedAway = resolveKit(away);
  return {
    home: resolvedHome,
    away: resolvedAway,
    dashAwayLine: colorsAreClose(
      resolvedHome.lineColor,
      resolvedAway.lineColor,
    ),
  };
}

/** 相手を決めずに 1 チームだけを見せるときの色。 */
export function resolveTeamKit(slug: string): ResolvedTeamKit {
  return resolveKit(getTeamKitOrNull(slug) ?? UNKNOWN_KIT);
}
