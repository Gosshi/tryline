export const MODELS = {
  CHAT: "gpt-6-luna",
  FAST: "gpt-5.6-luna",
  // Checks the finished article. Falls back to FAST when Claude is unavailable.
  QA: "claude-sonnet-5-6",
  NARRATIVE: "gpt-5.6-terra",
  WEB_SEARCH: "gpt-5.6-terra",
} as const;

export type ContentModelOverrides = {
  fast?: string;
  narrative?: string;
};
