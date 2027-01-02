import { hasConfirmedSourcedFactLineup } from "@/lib/content/fabrication-guard";
import {
  hasConfirmedProjectedLineups,
  sanitizeUnconfirmedProjectedLineups,
} from "@/lib/llm/lineups";

import {
  buildPersona,
  buildSignalsBlock,
  buildStandingsBlock,
  KICKOFF_TIMEZONE_INSTRUCTION,
  MATCH_DURATION_INSTRUCTION,
  NON_LEAGUE_ONE_PLAYER_NAME_STYLE_INSTRUCTION,
  PROHIBITIONS_BLOCK,
} from "./shared-prompt-blocks";

import type {
  AdditionalSignal,
  AssembledContentInput,
  TacticalPoint,
} from "@/lib/llm/types";

export const PROMPT_VERSION = "preview@3.16.0";

type CorePatternType = "context" | "form" | "numeric";

const NUMERIC_AXES = [
  "攻撃力（平均得点）と守備力（平均失点）の対比",
  "得失点差（avg_score_diff_last_5）の対比",
  "直近5試合の勝率（win_rate_last_5）の対比",
] as const;

const DATA_SPARSE_STRATEGIES = [
  "- recent_form の直近5試合スコアから攻撃力・守備力・連勝/連敗ストリークを読み取り本文に反映すること",
  "- competition_standings の現在順位・勝ち点差から、この試合の大会的意味を具体的に述べること",
  "- h2h_last_5 の直近対戦傾向を引用し、今回の試合との比較・見どころを示すこと",
  "- key_stats.home/away の win_rate_last_5 を使い「好調（0.8〜）」「低調（0.2以下）」等の表現で状態を描写すること",
  "- 平均得点と平均失点は分けて比べること。得失点差だけから攻撃や守備の優劣を決めないこと",
  "- key_stats.home/away の result_streak が winning/losing の場合は連勝・連敗ストリーク（何連勝/連敗かは recent_form から数える）を明示すること",
  "- 「情報が少ない」「選手不明」等の逃げ表現は一切禁止。手元のデータで書き切ること",
] as const;

function selectCorePattern(assembled: AssembledContentInput): CorePatternType {
  const phase = assembled.match_phase;
  if (
    phase === "playoff_final" ||
    phase === "playoff_semifinal" ||
    phase === "playoff_third_place" ||
    phase === "playoff_other"
  ) {
    return "context";
  }

  const homeStreak = assembled.key_stats.home.result_streak;
  const awayStreak = assembled.key_stats.away.result_streak;
  if (
    homeStreak === "winning" ||
    homeStreak === "losing" ||
    awayStreak === "winning" ||
    awayStreak === "losing"
  ) {
    return "form";
  }

  return "numeric";
}

function selectNumericAxis(matchId: string): (typeof NUMERIC_AXES)[number] {
  const charCodeSum = [...matchId].reduce(
    (sum, char) => sum + char.charCodeAt(0),
    0,
  );

  return NUMERIC_AXES[charCodeSum % NUMERIC_AXES.length] ?? NUMERIC_AXES[0];
}

function buildSceneBlock(
  assembled: AssembledContentInput,
  matchId: string,
): string {
  const pattern = selectCorePattern(assembled);
  const lines = [
    "## 最初の節（必須、250字以内）: # この試合の核心",
    "読者が試合を見るとき、どの場面に目を向ければいいかを一つ決めて書くこと。その場面で誰が何をするかと、なぜそこを見るのかの根拠を、入力にある事実で示す。2〜4文に分け、1文に一つのことだけを書く。",
  ];

  if (assembled.sourced_facts.length > 0) {
    lines.push(
      "【場面の選び方】sourced_facts と直近の試合から、次の順で探し、最初に見つかったものを使うこと。",
      "1. この試合だけの出来事（初出場、復帰、主将や主力の欠場、いつもと違う位置での起用、節目の記録）",
      "2. 直近の試合で実際に起きたこと（大敗、逆転、特定のプレーからの得点や失点）",
      "3. 前回の対戦で勝敗を分けたこと",
      "4. 順位や成績の違い",
      "選んだ出来事が、試合のどの場面に現れるかまで書く。根拠が足りず場面にできないときは、次の候補に移る。",
    );
    if (pattern === "context") {
      lines.push("大会での意味（何が懸かるか）も、この節で一文だけ書くこと。");
    }
  } else if (pattern === "context") {
    lines.push("大会での意味（何が懸かるか）から場面を決めること。");
  } else if (pattern === "form") {
    lines.push("連勝・連敗や直近の試合の変化から場面を決めること。");
  } else {
    lines.push(`${selectNumericAxis(matchId)}から場面を決めること。`);
  }

  lines.push("この節を最初に必ず出力すること。");

  return lines.join("\n");
}

const WRITING_BLOCK = [
  "【書き方】",
  "- 一段落に、表を見ただけでは分からないことを必ず一つ入れる。先発の一覧、平均得点、順位は同じページの表にあるので、場面の根拠に使うときだけ触れる。",
  "- 書いた文のチーム名を別のチームに替えても意味が通るなら、その文は削り、この試合の事実に置き換える。",
  "- 戦い方や狙いは、入力にその根拠があるものだけを書く。根拠が無い場合は、起用や過去の試合で実際に起きたことまでを書く。",
  "- 過去の試合に触れるときは、いつの、どの大会の試合かを書く。入力から時期が分からない出来事は使わない。",
  "- 「初」「だけ」「唯一」「最多」は、入力にその言葉か、それを確かめられる全員・全試合の記録があるときだけ使う。「2季ぶり」を「初」と書き換えない。",
  "- ラグビー用語を使うときは、初めて見る人にも何が起きるか分かる言葉を添える。",
  "- 最後の段落は、試合が始まってから自分の目で確かめられる場面を一つ示して終える。",
].join("\n");

const HEAVY_MARGIN = 30;

function buildRecentMatchBlock(assembled: AssembledContentInput): string {
  const lines = (["home", "away"] as const).flatMap((side) => {
    const team = assembled.match[`${side}_team`]?.name;
    if (!team) return [];
    return assembled.recent_form[side].slice(0, 3).flatMap((match, index) => {
      if (match.home_score === null || match.away_score === null) return [];
      const margin = Math.abs(match.home_score - match.away_score);
      if (index > 0 && margin < HEAVY_MARGIN) return [];
      const label = index === 0 ? "直前の試合" : `${margin}点差の試合`;
      return [
        `- ${team}の${label}: ${match.home_team_name} ${match.home_score}-${match.away_score} ${match.away_team_name}（${match.kickoff_at.slice(0, 10)} UTC）`,
      ];
    });
  });

  return lines.length === 0
    ? ""
    : [
        "【平均だけで済ませない試合】次の試合は、平均得点や平均失点に埋もれさせず、必要な場面で試合名とスコアを出して触れること。",
        ...lines,
      ].join("\n");
}

export function buildGeneratePreviewPrompt(
  assembled: AssembledContentInput,
  tacticalPoints: TacticalPoint[],
  additionalSignals: AdditionalSignal[],
): string {
  const hasLineups = hasConfirmedProjectedLineups(assembled.projected_lineups);
  const hasSourcedFactLineup = hasConfirmedSourcedFactLineup(
    assembled.sourced_facts,
  );
  const hasSourcedFacts = assembled.sourced_facts.length > 0;
  const hasPlayerReferenceData = hasLineups || hasSourcedFactLineup;
  const isDataSparse =
    assembled.match_events.length === 0 &&
    !hasPlayerReferenceData &&
    !hasSourcedFacts;
  const hasSourcedFactsWithoutPlayerReference =
    hasSourcedFacts && !hasPlayerReferenceData;
  const structureInstruction = hasPlayerReferenceData
    ? [
        "構成: 最初の節（この試合の核心）に続けて3セクション構成。",
        "文字数目安: 1セクション目400-500字、2セクション目600-700字、3セクション目300-400字。全体で1,500字以上を下限とし、下回ってはならない。",
        "各セクションの見出し名はこの試合の特性に応じて自由に設定すること（「両チーム現状」に固定しない）。3セクションのうち1つはキープレイヤー/注目マッチアップを扱うセクションにすること。",
        "見出し行には内容を要約した具体的なタイトルのみを書くこと。「セクション1」「セクション2」「Section 1」等の連番ラベルを見出しに含めてはならない。",
      ].join("\n")
    : isDataSparse
      ? [
          "構成: 最初の節（この試合の核心）に続けて3セクション構成。",
          "文字数目安: 1セクション目500-600字、2セクション目400-500字、3セクション目400-500字。全体で1,500字以上を下限とし、下回ってはならない。",
          "各セクションの見出し名はこの試合の特性に応じて自由に設定すること。キープレイヤーセクションは省略すること（ラインアップデータなし）。",
          "見出し行には内容を要約した具体的なタイトルのみを書くこと。「セクション1」「セクション2」「Section 1」等の連番ラベルを見出しに含めてはならない。",
        ].join("\n")
      : [
          "構成: 最初の節（この試合の核心）に続けて3セクション構成。",
          "文字数目安: 1セクション目400-500字、2セクション目600-700字、3セクション目300-400字。全体で1,500字以上を下限とし、下回ってはならない。",
          "各セクションの見出し名はこの試合の特性に応じて自由に設定すること。キープレイヤーセクションは省略すること（ラインアップデータなし）。",
          "見出し行には内容を要約した具体的なタイトルのみを書くこと。「セクション1」「セクション2」「Section 1」等の連番ラベルを見出しに含めてはならない。",
        ].join("\n");
  const persona = buildPersona("preview");
  const sceneBlock = buildSceneBlock(
    assembled,
    assembled.match.id,
  );
  const prohibitionsBlock = PROHIBITIONS_BLOCK;
  const signalsBlock = buildSignalsBlock(additionalSignals);
  const sourcedFactsBlock =
    assembled.sourced_facts.length === 0
      ? [
          "【sourced_facts: なし】外部記事・モデル訓練データ由来の統計・負傷・欠場・選手コメント・発言を一切使用してはならない。",
          "記述できるのは試合イベント・スコア・順位表・ラインアップなど入力データに存在するものだけ。",
          "数値を伴う統計が入力にない場合は、統計に触れずスコアの流れと戦術描写のみで構成すること。",
        ].join("\n")
      : [
          "【出典付き補強事実 sourced_facts】以下はallowlist済みの信頼ソースから抽出した事実です。場面を説明するのに役立つ事実から使うこと。件数を増やすために、つながりの無い事実を並べてはならない。",
          "使う場合は必ず自分の日本語で言い換えること。原文の長い直接引用は禁止。同一ソースから複数引用しないこと。",
          "sourced_facts に含まれないWeb由来の負傷・欠場・統計・発言を推測して書いてはならない。",
          JSON.stringify(assembled.sourced_facts),
        ].join("\n");
  const standingsBlock = buildStandingsBlock(
    assembled.competition_standings,
    "preview",
    assembled.standings_freshness,
  );
  const dataSparseBlock = isDataSparse
    ? [
        "【データスパースモード】ラインアップデータは存在しない。以下の代替戦略でプレビューを構成すること:",
        ...DATA_SPARSE_STRATEGIES,
      ].join("\n")
    : hasSourcedFactsWithoutPlayerReference
      ? [
          "【補強事実を軸にしたプレビュー】ラインアップデータは存在しないが、sourced_facts に含まれる事実を本文の具体性の中心にすること。直近フォーム・順位・対戦傾向の数値も併用し、統計比較だけで本文を構成してはならない。",
          ...DATA_SPARSE_STRATEGIES,
        ].join("\n")
      : "";
  const lineupUsageBlock = hasLineups
    ? [
        "【ラインアップ実名活用】projected_lineups に存在する選手名は、本文の論旨に必要な場合だけ登場させること。",
        "- 先発一覧は試合ページに表として掲載されているため、背番号と実名を連続して並べる羅列を本文で繰り返してはならない。",
        "- 選手名に言及する場合は、前戦の実績、負傷・復帰、起用変更の意味、対面との関係など、その選手固有の根拠を必ず添えること。根拠を書けない選手には言及しないこと。",
        "- キーポジション（9番、10番、11番・14番・15番、主将、2番など）を優先し、先発選手は「先発」として扱うこと。",
        "- is_starter が false の選手は「ベンチ」「リザーブ」「途中投入候補」として区別し、先発扱いしないこと。",
        "- 向かい合う選手同士を比べるときは、両方の選手に入力の根拠があるときだけ書くこと。",
        "- match_events に存在する選手名も実在名として利用してよい。ただし projected_lineups・match_events に存在しない選手名、役職、引退・移籍などの外部文脈は創作しないこと。",
        "- 片側のチームだけに confirmed なラインアップがある場合、実名への言及は掲載された側だけに限定し、もう一方の選手名を推測してはならない。",
      ].join("\n")
    : hasSourcedFactLineup
      ? [
          "【ラインアップ実名活用】sourced_facts に列挙された試合登録メンバーの実名は積極的に本文へ登場させること。",
          "- sourced_facts に存在する選手名だけを使用し、そこにない選手名・役職・引退・移籍などの外部文脈は創作しないこと。",
          "- 背番号と先発・リザーブの区分が sourced_facts にある場合だけ、その区分を本文で使ってよい。",
          "- 片側のチームだけにラインアップ fact がある場合、実名への言及は掲載された側だけに限定し、もう一方の選手名を推測してはならない。",
        ].join("\n")
      : "";
  const playerNameInstruction =
    hasPlayerReferenceData || assembled.match_events.length > 0
      ? "選手名は入力データ（projected_lineups・match_events・sourced_facts）に含まれるものだけを使用すること。データに存在しない選手名を推測・創作してはならない。"
      : "選手名は入力データ（projected_lineups・match_events・sourced_facts）に含まれるものだけを使用すること。データに存在しない選手名を推測・創作してはならない。ラインアップが空の場合は選手名に言及せず、チームの戦術・スコア・展開の描写に集中すること。";
  const matchPhaseBlock = (() => {
    const phase = assembled.match_phase;
    const competitionLabel = [
      assembled.match.competition?.name,
      assembled.match.competition?.season,
    ]
      .filter(Boolean)
      .join(" ");

    if (phase === "playoff_final") {
      return `この試合は${competitionLabel}の決勝戦です。勝者がチャンピオンとなります。プレビュー冒頭でこの一戦の重みを強調し、タイトル争いの文脈を示すこと。`;
    }

    if (phase === "playoff_semifinal") {
      return "この試合はプレーオフ準決勝です。決勝進出をかけた一戦としての緊張感と文脈をプレビューに反映すること。";
    }

    if (phase === "playoff_third_place") {
      return "この試合は3位決定戦です。決勝ではありません。3位（ブロンズ）を懸けた一戦として描写し、「決勝」「チャンピオン」「優勝」「タイトル」という表現を使わないこと。";
    }

    if (phase === "playoff_other") {
      return "この試合はプレーオフ戦です。その意義と文脈をプレビューに含めること。";
    }

    return "";
  })();
  const japaneseNameGlossary = assembled.japanese_name_glossary ?? [];
  const sanitizedAssembled = sanitizeUnconfirmedProjectedLineups({
    ...assembled,
    competition_standings: standingsBlock ? assembled.competition_standings : [],
  });
  const japaneseNameGlossaryBlock =
    japaneseNameGlossary.length === 0
      ? ""
      : [
          "【日本語表記グロッサリ】チーム名・大会名・選手名は以下の日本語表記を必ず使うこと。source の英語表記は本文に出さないこと。",
          JSON.stringify(japaneseNameGlossary),
        ].join("\n");
  const nameStyleInstruction =
    assembled.match.competition?.family === "league-one"
      ? "選手名は日本語表記を使用すること。外国人選手は英語の人名をカタカナに変換し、姓名の間に中点（・）を入れること。チーム名は日本語または通称表記を使用すること。"
      : NON_LEAGUE_ONE_PLAYER_NAME_STYLE_INSTRUCTION;

  return [
    persona,
    sceneBlock,
    WRITING_BLOCK,
    prohibitionsBlock,
    KICKOFF_TIMEZONE_INSTRUCTION,
    MATCH_DURATION_INSTRUCTION,
    structureInstruction,
    matchPhaseBlock,
    "各セクションが指定範囲の下限を下回った場合は、入力データにある recent_form・h2h_last_5・competition_standings・key_stats・projected_lineups・match_events・sourced_facts から具体的な根拠を追加して書き足すこと。",
    "全体が1,500字未満の場合は出力前に薄いセクションを加筆すること。水増し、同義反復、一般論、「字数確認済み」などのメタコメントは禁止。",
    "事実は入力データと一致させること。直接引用は15語以内。",
    "事実は試合データと sourced_facts に含まれるものだけを使用すること。入力にない統計・スコア・負傷・欠場・発言・選手名を推測・創作してはならない。",
    playerNameInstruction,
    lineupUsageBlock,
    "出力は日本語マークダウン本文のみ。",
    "強調記号（**、*、__、_）・コードブロック（```）は禁止。本文中で最も重要な一文だけを Markdown の引用（>）として1回使用し、それ以外の引用は禁止。見出し(#)と箇条書き(-)のみ使用すること。",
    japaneseNameGlossaryBlock,
    nameStyleInstruction,
    "この試合はまだ行われていない。結果、勝者、予想スコアを書かないこと。過去の試合は home_score と away_score が最終スコアである。",
    `試合データ: ${JSON.stringify(sanitizedAssembled)}`,
    buildRecentMatchBlock(assembled),
    dataSparseBlock,
    standingsBlock,
    sourcedFactsBlock,
    [
      "戦術ポイント（tactical_dimension / home_situation / away_situation / matchup_implication を本文の根拠として使うこと）:",
      JSON.stringify(tacticalPoints),
    ].join("\n"),
    signalsBlock,
  ]
    .filter(Boolean)
    .join("\n\n");
}
