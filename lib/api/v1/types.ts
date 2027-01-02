export type ApiEnvelope<T> =
  | { data: T; error: null; success: true }
  | { data: null; error: string; success: false };

export type V1DemoReviewSessionData = {
  access_token: string;
  refresh_token: string;
};

export type V1CompetitionSummary = {
  name: string;
  season: string;
  slug: string;
};

/** 対戦相手と見分けられるように決めた、1 試合の中でのチームの色。 */
export type V1TeamKit = {
  accent: string;
  ball_stroke: string;
  ball_text_color: string;
  ground: string;
  line_color: string;
  name_color: string;
};

export type V1TeamSummary = {
  badge_text: string;
  color: string | null;
  flag_code: string | null;
  id: string | null;
  kit: V1TeamKit;
  name: string;
  /** 図やバッジの横に置く短い名前 */
  poster_name: string;
  score: number | null;
  short_code: string;
  slug: string;
};

export type V1CalendarMatch = {
  away_team: V1TeamSummary;
  broadcast_jp_url: string | null;
  competition: V1CompetitionSummary;
  has_broadcasts: boolean;
  has_preview: boolean;
  has_recap: boolean;
  home_team: V1TeamSummary;
  id: string;
  kickoff_utc: string;
  kickoff_time_tbd: boolean;
  /** 結果が分かる 1 行。スコアを隠しているときは出さない。 */
  result_headline: string | null;
  round: number | null;
  round_name: string | null;
  status: string;
  venue_ja: string | null;
};

export type V1CalendarData = {
  matches: V1CalendarMatch[];
};

export type V1StoryItemType = "preview" | "news" | "result" | "recap";

// Clients must ignore unknown future Story Item types instead of failing.
export type V1StoryItem = {
  contains_result: boolean;
  destination: { type: "match"; url: string };
  id: string;
  image: { landscape_url: string; portrait_url: string };
  premium_required: boolean;
  published_at: string;
  source_domain: string | null;
  source_url: string | null;
  summary: string | null;
  title: string;
  type: V1StoryItemType;
};

export type V1MatchStories = {
  items: V1StoryItem[];
  match: V1CalendarMatch;
  updated_at: string;
};

export type V1StoriesData = {
  matches: V1MatchStories[];
  week: { from: string; label: string; to: string };
};

export type V1MatchEvent = {
  id: string;
  is_penalty_try: boolean;
  minute: number | null;
  player_name: string;
  points: number | null;
  team_id: string;
  type: string;
};

export type V1MatchLineupPlayer = {
  is_starter: boolean;
  jersey_number: number;
  player_name: string;
  player_slug: string | null;
  position: string | null;
  team_id: string;
};

export type V1MatchBroadcast = {
  kind: "tv" | "streaming";
  service_name: string;
  url: string;
};

export type V1NextReadMatch = {
  away_team: V1TeamSummary;
  competition_name: string;
  has_recap: boolean;
  home_team: V1TeamSummary;
  id: string;
  kickoff_utc: string;
  kickoff_time_tbd: boolean;
  round: number | null;
  round_name: string | null;
  venue_ja: string | null;
};

export type V1NextMatchesData = {
  matches: V1NextReadMatch[];
};

export type V1ScoringFigureSide = {
  kicks: Array<{ kind: "drop_goal" | "penalty_goal"; minute: number | null }>;
  tries: Array<{
    converted: boolean;
    is_penalty_try: boolean;
    minute: number | null;
  }>;
};

/** 得点図。得点の記録が最終スコアと合わない試合では null。 */
export type V1ScoringFigure = {
  away: V1ScoringFigureSide;
  home: V1ScoringFigureSide;
};

export type V1ScoreFact = { text: string; value: string };

export type V1MatchDetail = {
  away_team: V1TeamSummary & { english_name: string | null };
  broadcast_jp_url: string | null;
  broadcasts: V1MatchBroadcast[];
  competition: V1CompetitionSummary & { family: string };
  event_integrity: "mismatch" | "unavailable" | "verified";
  events: V1MatchEvent[];
  home_team: V1TeamSummary & { english_name: string | null };
  id: string;
  kickoff_utc: string;
  kickoff_time_tbd: boolean;
  lineups: V1MatchLineupPlayer[];
  next_team_matches: V1NextReadMatch[];
  pool_name: string | null;
  /** 試合ごとのプレビュー・レビューを載せる大会か */
  publishes_articles: boolean;
  related_news: V1StoryItem[];
  related_recaps: V1NextReadMatch[];
  result_headline: string | null;
  round: number | null;
  round_name: string | null;
  score_facts: V1ScoreFact[];
  scoring_figure: V1ScoringFigure | null;
  status: string;
  venue: string | null;
  venue_ja: string | null;
};

export type V1MatchDetailData = {
  match: V1MatchDetail;
};

export type V1ContentItem = {
  content_md: string;
  content_type: "preview" | "recap";
  generated_at: string;
  model_version: string;
  prompt_version: string;
};

export type V1MatchContentData = {
  isPremium: boolean;
  locked: boolean;
  preview: V1ContentItem | null;
  recap: V1ContentItem | null;
};

export type V1CompetitionTeam = { ground: string; slug: string };

export type V1Competition = V1CompetitionSummary & {
  end_date: string | null;
  family: string;
  match_count: number;
  /** 終わっていない大会だけに入る。 */
  next_match: V1NextReadMatch | null;
  progress: { completed_rounds: number; total_rounds: number } | null;
  /** 更新を終えた大会 */
  retired: boolean;
  start_date: string | null;
  teams: V1CompetitionTeam[];
};

export type V1CompetitionsData = {
  competitions: V1Competition[];
};

export type V1CompetitionMatchesData = {
  matches: V1CalendarMatch[];
};

export type V1Standing = {
  bonus_points_losing: number;
  bonus_points_try: number;
  drawn: number;
  lost: number;
  played: number;
  points_against: number;
  points_for: number;
  position: number;
  team_color: string | null;
  team_name: string;
  team_short_code: string;
  team_slug: string | null;
  total_points: number;
  tries_for: number;
  won: number;
};

export type V1PoolStanding = {
  pool_name: string;
  standings: V1Standing[];
};

export type V1StandingsData = {
  competition: V1CompetitionSummary;
  pools: V1PoolStanding[];
  standings: V1Standing[];
};

export type V1MeData = {
  display_name: string | null;
  favorite_team_slugs: string[];
  isPremium: boolean;
  premium_until: string | null;
};

export type V1MeDeleteData = {
  deleted: true;
};

export type V1FavoritesData = {
  favorite_team_slugs: string[];
};

export type V1Rwc2027StatusData = {
  japan_ranking: number | null;
  japan_ranking_updated_at: string | null;
  kickoff_date: string | null;
};
