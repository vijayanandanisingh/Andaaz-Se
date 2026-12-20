import type {
  AmazonTranscribePayload,
  AnalysisMeta,
  AndaazAnalysisResult,
  MediaFramePayload,
  SavedRecipeRecord,
} from "./andaaz";

export interface AgentToolTraceItem {
  name: string;
  label: string;
  summary: string;
  status?: "ok" | "error" | "not_configured";
  jobName?: string;
}

export interface AgentShoppingItem {
  item: string;
  quantity: string;
  category: string;
  sourceDish: string;
  needsClarification: boolean;
}

export interface AgentScaledIngredient {
  name: string;
  originalQuantity: string;
  scaledQuantity: string;
  note: string;
  unchangedBecauseVague: boolean;
}

export interface AgentTimelinePhase {
  order: number;
  phase: "Prep" | "Cook" | "Finish";
  title: string;
  duration: string;
  heatLevel: string;
  visualCue: string;
}

export interface AgentArtifactShoppingList {
  type: "shopping_list";
  title: string;
  dishesIncluded: string[];
  items: AgentShoppingItem[];
  notes: string;
}

export interface AgentArtifactScaledRecipe {
  type: "scaled_recipe";
  dishName: string;
  originalServings: string;
  targetServings: number;
  scaleFactor: number;
  ingredients: AgentScaledIngredient[];
  techniqueNotes: string;
}

export interface AgentArtifactTimeline {
  type: "cooking_timeline";
  dishName: string;
  totalEstimate: string;
  steps: AgentTimelinePhase[];
}

export interface AgentArtifactRecipeDraft {
  type: "recipe_draft";
  cookName: string;
  regionHint: string;
  result: AndaazAnalysisResult;
  meta?: AnalysisMeta;
  validationWarnings?: string[];
}

export type AgentArtifact =
  | AgentArtifactShoppingList
  | AgentArtifactScaledRecipe
  | AgentArtifactTimeline
  | AgentArtifactRecipeDraft;

export interface AgentChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  toolTrace?: AgentToolTraceItem[];
  artifacts?: AgentArtifact[];
}

export interface AgentRequestPayload {
  message: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  activeRecord: SavedRecipeRecord | null;
  archive: SavedRecipeRecord[];
  thinkingMode?: "low" | "medium" | "high";
  /** Optional media/transcript inputs supplied by Person 2's FastAPI backend or caller */
  video?: { mimeType: string; data: string; fileName: string; durationSec?: number } | null;
  audio?: { mimeType: string; data: string; fileName: string } | null;
  frames?: MediaFramePayload[];
  transcriptText?: string;
  amazonTranscribe?: AmazonTranscribePayload | null;
  s3Uri?: string;
  mediaRef?: string;
  audioLanguageHint?: string;
  dishHint?: string;
  cookName?: string;
  regionHint?: string;
}

export interface AgentResponsePayload {
  reply: string;
  toolTrace: AgentToolTraceItem[];
  artifacts: AgentArtifact[];
  elapsedMs: number;
}
