import { formatVenueDisplay, normalizeVenue } from "@/lib/format/venue-timezone";

// 日本語の正式名か通称を確認できた会場だけを載せる。ない会場は元の表記で出す。
const VENUE_NAMES_JA: Record<string, string> = {
  "agf field (tokyo)": "AGFフィールド",
  "ajinomoto stadium (tokyo)": "味の素スタジアム",
  "balcom bmw stadium (hiroshima)": "バルコムBMWスタジアム",
  "best denki stadium (fukuoka)": "ベスト電器スタジアム",
  "chichibunomiya rugby stadium, tokyo": "秩父宮ラグビー場",
  "crasus dome oita (oita)": "クラサスドーム大分",
  "ekimae real estate stadium (saga)": "駅前不動産スタジアム",
  "hakatanomori athletic stadium (fukuoka)": "博多の森陸上競技場",
  "hanazono rugby stadium (osaka)": "東大阪市花園ラグビー場",
  "hanazono rugby stadium, higashiōsaka": "東大阪市花園ラグビー場",
  "hawaiians stadium iwaki (fukushima)": "ハワイアンズスタジアムいわき",
  "iai stadium nihondaira (shizuoka)": "IAIスタジアム日本平",
  "ishin me-life stadium (yamaguchi)": "維新みらいふスタジアム",
  "iwagin stadium (iwate)": "いわぎんスタジアム",
  "j village stadium (fukushima)": "Jヴィレッジスタジアム",
  "jit recycle ink stadium (yamanashi)": "JIT リサイクルインク スタジアム",
  "kamaishi unosumai memorial stadium (iwate)": "釜石鵜住居復興スタジアム",
  "kashiwanoha park stadium (chiba)": "柏の葉公園総合競技場",
  "kobe universiade memorial stadium (hyogo)":
    "神戸総合運動公園ユニバー記念競技場",
  "komazawa olympic park general sports ground (tokyo)":
    "駒沢オリンピック公園総合運動場",
  "kumagaya rugby stadium (saitama)": "熊谷ラグビー場",
  "kurume sports centre athletic stadium (fukuoka)":
    "久留米総合スポーツセンター陸上競技場",
  "mikuni world stadium, kitakyushu, japan":
    "ミクニワールドスタジアム北九州",
  "mikuni world stadium kitakyushu (fukuoka)":
    "ミクニワールドスタジアム北九州",
  "mufg stadium（japan national stadium） (tokyo)":
    "MUFGスタジアム（国立競技場）",
  "nagano u stadium (nagano)": "長野Uスタジアム",
  "nippatsu mitsuzawa stadium (kanagawa)": "ニッパツ三ツ沢球技場",
  "nissan stadium (kanagawa)": "日産スタジアム",
  "noevir stadium, kobe, japan": "ノエビアスタジアム神戸",
  "noevir stadium kobe (hyogo)": "ノエビアスタジアム神戸",
  "paloma mizuho rugby stadium (aichi)": "パロマ瑞穂ラグビー場",
  "prince chichibu memorial rugby ground (tokyo)": "秩父宮ラグビー場",
  "sagamihara gion stadium (kanagawa)": "相模原ギオンスタジアム",
  "shiranami stadium (kagoshima)": "白波スタジアム",
  "shizuoka stadium ecopa (shizuoka)": "エコパスタジアム",
  "spears edoriku field（edogawa athletic stadium） (tokyo)":
    "スピアーズえどりくフィールド",
  "takebishi stadium kyoto (kyoto)": "たけびしスタジアム京都",
  "tba (tokyo)": "会場未定（東京）",
  "toyota stadium (aichi)": "豊田スタジアム",
  "uvance todoroki stadium by fujitsu (kanagawa)":
    "Uvance とどろきスタジアム by Fujitsu",
  "wave stadium kariya (aichi)": "ウェーブスタジアム刈谷",
  "yamaha stadium (shizuoka)": "ヤマハスタジアム",
  "yanmar hanasaka stadium (osaka)": "ヤンマーハナサカスタジアム",
  "yanmar stadium nagai (osaka)": "ヤンマースタジアム長居",
  "yumenoshima (tokyo)": "夢の島競技場",
  "yurtec stadium sendai (miyagi)": "ユアテックスタジアム仙台",
};

export function formatVenueJa(venue: string | null): string {
  if (!venue) return "";

  const normalized = normalizeVenue(venue);

  return Object.hasOwn(VENUE_NAMES_JA, normalized)
    ? VENUE_NAMES_JA[normalized]!
    : formatVenueDisplay(venue);
}
