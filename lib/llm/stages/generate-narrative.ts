import { createModelTextResponse } from "@/lib/llm/claude-client";
import {
  getContentLengthRequirement,
  isShortRecapInput,
  measureContentLength,
} from "@/lib/llm/content-length";
import { MODELS } from "@/lib/llm/models";
import {
  buildGeneratePreviewPrompt,
  PROMPT_VERSION as PREVIEW_PROMPT_VERSION,
} from "@/lib/llm/prompts/generate-preview";
import {
  buildGenerateRecapPrompt,
  PROMPT_VERSION as RECAP_PROMPT_VERSION,
} from "@/lib/llm/prompts/generate-recap";
import {
  buildGeneratePreviewBPrompt,
  PROMPT_VERSION as PREVIEW_B_PROMPT_VERSION,
} from "@/lib/llm/prompts/variant-b/generate-preview-b";
import {
  buildGenerateRecapBPrompt,
  PROMPT_VERSION as RECAP_B_PROMPT_VERSION,
} from "@/lib/llm/prompts/variant-b/generate-recap-b";

import type {
  AdditionalSignal,
  AssembledContentInput,
  ContentLanguage,
  ContentType,
  TacticalPoint,
} from "@/lib/llm/types";

export const NARRATIVE_GENERATION_ATTEMPTS = 3;
const ENGLISH_PREVIEW_PROMPT_VERSION = "preview@2.0.0-en";
const ENGLISH_RECAP_PROMPT_VERSION = "recap@2.2.0-en";
const LENGTH_REVISION_PROMPT_VERSION = "length-revision@1.0.0";

export type NarrativeResponse = {
  content: string;
  modelVersion: string;
  promptVersion: string;
  prompt: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
};

export type GeneratedNarrativeResponse = NarrativeResponse & {
  promptVariant: "A" | "B";
};

export function selectProductionPromptVariant(options: {
  contentType: ContentType;
  language: ContentLanguage;
  hasEvents: boolean;
}): "A" | "B" {
  return options.contentType === "recap" &&
    options.language === "ja" &&
    options.hasEvents
    ? "B"
    : "A";
}

export function stripWrappingCodeFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```[^\r\n]*\r?\n([\s\S]*)\r?\n```$/);

  if (!match) {
    return text;
  }

  return match[1]?.trim() ?? "";
}

export async function generateNarrative(options: {
  assembled: AssembledContentInput;
  tacticalPoints: TacticalPoint[];
  contentType: ContentType;
  additionalSignals: AdditionalSignal[];
  attempt: number;
  entityViolationSurfaces?: string[];
  qaFeedback?: string[];
  language?: ContentLanguage;
  model?: string;
  promptVariant?: "A" | "B";
}): Promise<GeneratedNarrativeResponse> {
  const isPreview = options.contentType === "preview";
  const language = options.language ?? "ja";
  const promptVariant = options.promptVariant ?? selectProductionPromptVariant({
    contentType: options.contentType,
    language,
    hasEvents: options.assembled.match_events.length > 0,
  });
  const basePromptVersion = promptVariant === "B"
    ? isPreview ? PREVIEW_B_PROMPT_VERSION : RECAP_B_PROMPT_VERSION
    : isPreview ? PREVIEW_PROMPT_VERSION : RECAP_PROMPT_VERSION;
  const prompt =
    language === "en"
      ? buildEnglishNarrativePrompt(options)
      : buildJapaneseNarrativePrompt(options, promptVariant);

  const response = await createModelTextResponse({
    fallbackModel: MODELS.NARRATIVE_FALLBACK,
    model: options.model ?? MODELS.NARRATIVE,
    input: prompt,
  });

  return {
    content: stripWrappingCodeFence(response.text),
    modelVersion: response.model,
    promptVersion:
      language === "en"
        ? isPreview
          ? ENGLISH_PREVIEW_PROMPT_VERSION
          : ENGLISH_RECAP_PROMPT_VERSION
        : basePromptVersion,
    prompt,
    promptVariant,
    usage: response.usage,
  };
}

export async function reviseNarrativeLength(options: {
  additionalSignals: AdditionalSignal[];
  assembled: AssembledContentInput;
  contentType: ContentType;
  currentContent: string;
  entityViolationSurfaces?: string[];
  language?: ContentLanguage;
  promptVersion: string;
  tacticalPoints: TacticalPoint[];
  model?: string;
}): Promise<NarrativeResponse> {
  const language = options.language ?? "ja";
  const requirement = getContentLengthRequirement(
    options.contentType,
    language,
    isShortRecapInput(options.contentType, options.assembled),
  );
  const currentLength = measureContentLength(
    options.currentContent,
    requirement,
  );
  const prompt =
    language === "en"
      ? buildEnglishLengthRevisionPrompt(
          options,
          requirement.min,
          currentLength,
        )
      : buildJapaneseLengthRevisionPrompt(
          options,
          requirement.min,
          currentLength,
        );

  const response = await createModelTextResponse({
    fallbackModel: MODELS.NARRATIVE_FALLBACK,
    model: options.model ?? MODELS.NARRATIVE,
    input: prompt,
  });

  return {
    content: stripWrappingCodeFence(response.text),
    modelVersion: response.model,
    promptVersion: `${options.promptVersion}+${LENGTH_REVISION_PROMPT_VERSION}`,
    prompt,
    usage: response.usage,
  };
}

export function buildJapaneseNarrativePrompt(
  options: {
  assembled: AssembledContentInput;
  tacticalPoints: TacticalPoint[];
  contentType: ContentType;
  additionalSignals: AdditionalSignal[];
  entityViolationSurfaces?: string[];
  qaFeedback?: string[];
  },
  promptVariant: "A" | "B" = "A",
) {
  const feedback = [
    buildEntityViolationFeedbackBlock(options.entityViolationSurfaces, "ja"),
    buildQaFeedbackBlock(options.qaFeedback),
  ].filter(Boolean);
  if (promptVariant === "B") {
    const prompt = options.contentType === "preview"
      ? buildGeneratePreviewBPrompt(
          options.assembled,
          options.tacticalPoints,
          options.additionalSignals,
        )
      : buildGenerateRecapBPrompt(
          options.assembled,
          options.tacticalPoints,
          options.additionalSignals,
        );
    return [prompt, ...feedback].join("\n\n");
  }
  const basePrompt =
    options.contentType === "preview"
      ? buildGeneratePreviewPrompt(
          options.assembled,
          options.tacticalPoints,
          options.additionalSignals,
        )
      : buildGenerateRecapPrompt(
          options.assembled,
          options.tacticalPoints,
          options.additionalSignals,
        );
  const firstSectionInstruction =
    options.contentType === "preview"
      ? ""
      : [
          "【重要】第1セクション（試合概要）は 250〜350 字で完結させること。",
          "試合の結論（勝敗・スコア・最大のポイント）を簡潔にまとめる。",
        ].join("\n");

  return [
    firstSectionInstruction,
    ...feedback,
    basePrompt,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildQaFeedbackBlock(issues: string[] | undefined) {
  const unique = [...new Set(issues ?? [])].filter(Boolean);
  if (unique.length === 0) {
    return "";
  }

  return [
    "前回の原稿には次の指摘がありました。指摘ごとに試合データと sourced_facts で確かめ、誤りなら直すか削ってください。指摘のほうが誤りなら、正しい記述を残してください。指摘の存在には本文で触れません。",
    ...unique.map((issue) => `- ${issue}`),
  ].join("\n");
}

function buildEntityViolationFeedbackBlock(
  surfaces: string[] | undefined,
  language: ContentLanguage,
) {
  const uniqueSurfaces = [...new Set(surfaces ?? [])].filter(Boolean);
  if (uniqueSurfaces.length === 0) {
    return "";
  }

  const surfaceList = uniqueSurfaces.join("、");
  if (language === "en") {
    return `The previous draft contained person names that were not present in the input data (${surfaceList}). Do not mention these names or any other person name unless it appears in the input match data, match events, confirmed lineups, or sourced facts.`;
  }

  return `前回の出力には入力データに存在しない人名（${surfaceList}）が含まれていました。これらを含め、入力データにない人名は一切書かないこと。`;
}

function buildJapaneseLengthRevisionPrompt(
  options: {
    additionalSignals: AdditionalSignal[];
    assembled: AssembledContentInput;
    contentType: ContentType;
    currentContent: string;
    entityViolationSurfaces?: string[];
    tacticalPoints: TacticalPoint[];
  },
  minLength: number,
  currentLength: number,
) {
  const contentLabel =
    options.contentType === "preview" ? "プレビュー" : "レビュー";
  const signalsBlock =
    options.additionalSignals.length === 0
      ? ""
      : `追加シグナル: ${JSON.stringify(options.additionalSignals)}`;

  return [
    `あなたはTrylineの編集デスクです。以下の日本語${contentLabel}は字数下限未満です。`,
    `現在の本文長: ${currentLength}字 / 下限: ${minLength}字`,
    [
      "既存本文を全面的に書き換えず、見出し構成・主張・事実関係を維持したまま、薄いセクションに具体的な根拠を加筆してください。",
      "加筆に使える根拠は、試合データ、戦術ポイント、recent_form、h2h_last_5、competition_standings、key_stats、projected_lineups、match_events に含まれる情報だけです。",
      "水増し、同義反復、抽象的な一般論、入力にない選手名・統計・出来事の創作は禁止です。",
      "強調記号（**、*、__、_）・コードブロック・引用は使用禁止。見出し(#)と箇条書き(-)のみ使用できます。",
      "「加筆しました」「字数確認済み」などのメタコメントは出力しないでください。",
      `最終出力は${minLength}字以上の日本語マークダウン本文のみです。`,
    ].join("\n"),
    buildEntityViolationFeedbackBlock(options.entityViolationSurfaces, "ja"),
    `現在の本文:\n${options.currentContent}`,
    `試合データ: ${JSON.stringify(options.assembled)}`,
    `戦術ポイント: ${JSON.stringify(options.tacticalPoints)}`,
    signalsBlock,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildEnglishNarrativePrompt(options: {
  assembled: AssembledContentInput;
  tacticalPoints: TacticalPoint[];
  contentType: ContentType;
  additionalSignals: AdditionalSignal[];
  entityViolationSurfaces?: string[];
}) {
  const hasEvents = options.assembled.match_events.length > 0;
  const hasLineups =
    options.assembled.projected_lineups.home.length > 0 ||
    options.assembled.projected_lineups.away.length > 0;
  const isPreview = options.contentType === "preview";
  const contentLabel = isPreview ? "match preview" : "match recap";
  const structure = isPreview
    ? [
        "Structure for preview:",
        "1) Team Context and Form - 300-400 words. Current table position, recent results from recent_form, momentum.",
        "2) Tactical Themes - 400-500 words. Expected patterns of play, key positional battles, pressure points.",
        "3) Key Players and Prediction - 200-300 words. If lineups present, name key individuals. Otherwise focus on likely patterns based on form and head-to-head data.",
        "Target: 1,000+ words total.",
      ].join("\n")
    : [
        "Structure for recap:",
        "1) Match Overview - 300-400 words. Final score, flow of the match, decisive factor.",
        "2) Turning Points - 350-450 words. Based ONLY on the match_events data. Walk through scoring events in order and explain momentum shifts.",
        "3) Player of the Match - 200-300 words. Identify the standout performer with specific evidence from events. Omit this section if lineup data is missing.",
        "4) What It Means Next - 200-300 words. Table implications, next fixture context, form trajectory for both teams.",
        "Target: 1,200+ words total.",
      ].join("\n");
  const eventsInstruction =
    !isPreview && hasEvents
      ? `Scoring events must be based only on this data: ${JSON.stringify(options.assembled.match_events)}`
      : "";
  const sparseInstruction =
    !hasEvents && !hasLineups
      ? [
          "Data-sparse mode: do not invent players, scorers, injuries, or play-by-play detail.",
          "Use recent_form, competition_standings, h2h_last_5, key_stats, and the final score where available.",
        ].join("\n")
      : "";
  const signalsBlock =
    options.additionalSignals.length === 0
      ? ""
      : `Additional signals, if useful with careful attribution: ${JSON.stringify(options.additionalSignals)}`;
  const sourcedFactsBlock =
    options.assembled.sourced_facts.length === 0
      ? ""
      : [
          "Allowed sourced facts:",
          JSON.stringify(options.assembled.sourced_facts),
          "Use these facts only by paraphrasing. Do not invent web-sourced injuries, absences, quotes, statistics, or player news not listed here.",
        ].join("\n");

  return [
    `You are a rugby journalist. Write a detailed ${contentLabel} in English.`,
    [
      "HARD RULES - follow without exception:",
      "- Never use bold markers (**text** or __text__). Not in headings, not in bullet points. Nowhere.",
      "- Never use Japanese characters (hiragana, katakana, kanji). The output must be entirely in English.",
      "- Do not invent player names, events, or details not present in the input data.",
    ].join("\n"),
    "Write in fluent English Markdown for international rugby fans who want clear tactical analysis.",
    structure,
    "Use headings (#) and bullet lists (-) only. Do not use bold, italics, blockquotes, or code fences.",
    "Player names in the input may be in Japanese katakana. Convert them to their standard romanized English form using common rugby name conventions.",
    "Examples: チェスリン・コルビ -> Cheslin Kolbe, 流大 -> Yutaka Nagare, ケイレブ・トラスク -> Caleb Trask.",
    "If uncertain, produce a reasonable romanization rather than leaving any Japanese characters in the output.",
    "Keep facts consistent with the input data. Do not invent player names or events.",
    buildEntityViolationFeedbackBlock(options.entityViolationSurfaces, "en"),
    "If player lineups or events are missing, focus on team tactics, recent form, standings, head-to-head history, and match context.",
    "Direct quotations must be 15 words or fewer.",
    "The home_score and away_score fields are the authoritative final score when present. The higher score is the winner.",
    eventsInstruction,
    sourcedFactsBlock,
    !isPreview && !hasLineups
      ? "For recaps without lineup data, omit the Player of the Match section rather than inventing a standout player."
      : "",
    sparseInstruction,
    `Match data: ${JSON.stringify(options.assembled)}`,
    `Tactical points: ${JSON.stringify(options.tacticalPoints)}`,
    signalsBlock,
    "Return only the English Markdown body.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function buildEnglishLengthRevisionPrompt(
  options: {
    additionalSignals: AdditionalSignal[];
    assembled: AssembledContentInput;
    contentType: ContentType;
    currentContent: string;
    entityViolationSurfaces?: string[];
    tacticalPoints: TacticalPoint[];
  },
  minLength: number,
  currentLength: number,
) {
  const contentLabel =
    options.contentType === "preview" ? "match preview" : "match recap";
  const signalsBlock =
    options.additionalSignals.length === 0
      ? ""
      : `Additional signals: ${JSON.stringify(options.additionalSignals)}`;

  return [
    `You are Tryline's editor. The following English ${contentLabel} is below the required length.`,
    `Current length: ${currentLength} words / minimum: ${minLength} words.`,
    [
      "Keep the existing structure, argument, and facts, and expand only the thin sections with concrete details from the input data.",
      "Use only match data, tactical points, recent_form, h2h_last_5, competition_standings, key_stats, projected_lineups, and match_events.",
      "Do not pad with repetition, generic commentary, invented player names, invented statistics, or invented events.",
      "Never use Japanese characters. Use headings (#) and bullet lists (-) only. Do not use bold, italics, blockquotes, or code fences.",
      `Return only the revised English Markdown body with at least ${minLength} words.`,
    ].join("\n"),
    buildEntityViolationFeedbackBlock(options.entityViolationSurfaces, "en"),
    `Current body:\n${options.currentContent}`,
    `Match data: ${JSON.stringify(options.assembled)}`,
    `Tactical points: ${JSON.stringify(options.tacticalPoints)}`,
    signalsBlock,
  ]
    .filter(Boolean)
    .join("\n\n");
}
