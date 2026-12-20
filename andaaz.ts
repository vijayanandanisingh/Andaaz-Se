export type SourceModality = "speech" | "video" | "both";
export type ConfidenceLevel = "high" | "medium" | "low";
export type EvidenceStatus = "OBSERVED" | "INFERRED" | "UNKNOWN";
export type SyncStatus = "aligned" | "discrepancy" | "visual_only" | "speech_only";
export type ThinkingMode = "low" | "medium" | "high";

export interface PreservedExpression {
  phrase: string;
  language: string;
  literalMeaning: string;
  culinaryMeaning: string;
  quantityNote: string;
}

export interface AudioSegment {
  timestamp: string;
  endTimestamp?: string;
  speakerQuote: string;
  language: string;
  source?: "gemini_transcribe" | "amazon_transcribe" | "user_notes";
  speakerLabel?: string;
  minWordConfidence?: number;
  lowConfidenceWords?: string[];
  preservedExpressions: PreservedExpression[];
  extractedCues: string[];
}

export interface VisualObservation {
  timestamp: string;
  frameIndex: number;
  ingredientsSeen: string[];
  utensils: string[];
  action: string;
  colorTextureChange: string;
  stage: string;
  completionIndicator: string;
  uncertaintyNote: string;
}

export interface AVSyncEvent {
  id: string;
  timestamp: string;
  spokenInstruction: string;
  visualEvidence: string;
  aiInterpretation: string;
  source: SourceModality;
  status: SyncStatus;
  discrepancyDetail: string;
  confidence: ConfidenceLevel;
  evidenceStatus?: EvidenceStatus;
  heatLevel: string;
  duration: string;
}

export interface IngredientItem {
  name: string;
  spokenQuantity: string;
  visualEstimate: string;
  finalQuantity: string;
  unit?: string;
  preparation: string;
  source: SourceModality;
  confidence: ConfidenceLevel;
  evidenceStatus?: EvidenceStatus;
  timestamp?: string;
  transcriptionConfidence?: number;
  disputedWithVisual?: boolean;
  needsClarification: boolean;
  clarificationNote: string;
}

export interface RecipeStep {
  stepNumber: number;
  timestamp: string;
  title: string;
  instruction: string;
  heatLevel: string;
  heatEvidenceStatus?: EvidenceStatus;
  duration: string;
  durationEvidenceStatus?: EvidenceStatus;
  technique: string;
  visualIndicator: string;
  source: SourceModality;
  confidence: ConfidenceLevel;
  evidenceStatus?: EvidenceStatus;
  originalCue: string;
  warning: string;
  needsClarification: boolean;
  clarificationQuestion: string;
}

export interface CulturalTip {
  tip: string;
  context: string;
  sourceQuote: string;
}

export interface TraditionalTechnique {
  name: string;
  explanation: string;
  whyItMatters: string;
}

export interface RegionalGlossaryItem {
  expression: string;
  language: string;
  meaning: string;
  contextInDish: string;
}

export interface WarningItem {
  issue: string;
  consequence: string;
  howToAvoid: string;
}

export interface FollowUpQuestion {
  id: string;
  relatedStepNumber: number;
  relatedTimestamp: string;
  question: string;
  category: "ingredient" | "quantity" | "technique" | "discrepancy" | "timing" | "origin";
  priority: "high" | "medium" | "low";
  suggestedOptions: string[];
}

export interface AndaazAnalysisResult {
  recipeInfo: {
    dishName: string;
    dishNameEvidence?: EvidenceStatus;
    dishNameBasis?: string;
    isPartialDemonstration?: boolean;
    missingSignatureIngredients?: string[];
    alternativeNames?: string[];
    regionalOrigin: string;
    regionalOriginEvidence?: EvidenceStatus;
    estimatedPrepTime: string;
    estimatedCookTime: string;
    servings: string;
    sourceLanguages: string[];
    cookVoiceSummary: string;
    preparationSteps?: string[];
  };
  audioTranscript: AudioSegment[];
  visualObservations: VisualObservation[];
  avSyncTimeline: AVSyncEvent[];
  ingredients: IngredientItem[];
  steps: RecipeStep[];
  culturalKnowledge: {
    originalTips: CulturalTip[];
    traditionalTechniques: TraditionalTechnique[];
    regionalExpressions: RegionalGlossaryItem[];
    commonMistakesAndWarnings: WarningItem[];
    familyVariations: string[];
  };
  uncertaintyReport: {
    missingQuantities: string[];
    contradictoryInstructions: string[];
    unclearIngredients: string[];
    unreconstructableSteps: string[];
    followUpQuestions: FollowUpQuestion[];
  };
  overallSummary: {
    totalEvidencePoints: number;
    bothAudioVisualCount: number;
    speechOnlyCount: number;
    videoOnlyCount: number;
    discrepanciesFound: number;
    itemsNeedingClarification: number;
    notes: string;
  };
}

export interface MediaFramePayload {
  timestamp: string;
  mimeType: string;
  data: string; // raw base64 without data URL prefix
  label?: string;
}

export interface AmazonTranscribeItem {
  start_time?: string | number;
  end_time?: string | number;
  type?: "pronunciation" | "punctuation" | string;
  speaker_label?: string;
  alternatives?: Array<{
    confidence?: string | number;
    content?: string;
  }>;
}

export interface AmazonTranscribePayload {
  jobName?: string;
  accountId?: string;
  status?: "QUEUED" | "IN_PROGRESS" | "COMPLETED" | "FAILED" | string;
  results?: {
    transcripts?: Array<{ transcript?: string }>;
    items?: AmazonTranscribeItem[];
    language_code?: string;
    language_identification?: Array<{ code?: string; score?: string | number }>;
    speaker_labels?: {
      speakers?: number;
      segments?: Array<{
        start_time?: string;
        end_time?: string;
        speaker_label?: string;
      }>;
    };
    audio_segments?: Array<{
      id?: number;
      transcript?: string;
      start_time?: string;
      end_time?: string;
      speaker_label?: string;
    }>;
  };
}

export interface AnalyzeRequestPayload {
  video?: { mimeType: string; data: string; fileName: string; durationSec?: number } | null;
  audio?: { mimeType: string; data: string; fileName: string } | null;
  frames: MediaFramePayload[];
  transcriptText: string;
  amazonTranscribe?: AmazonTranscribePayload | null;
  dishHint: string;
  cookName: string;
  regionHint: string;
  languageHint: string;
  thinkingMode: ThinkingMode;
}

export interface AnalysisMeta {
  model: string;
  thinkingMode: ThinkingMode;
  elapsedMs: number;
  inputMode: "native_video" | "keyframes_audio" | "keyframes_text" | "audio_text" | "text_only";
  framesCount: number;
  analyzedAt: string;
  hasVideo?: boolean;
  hasAudio?: boolean;
  audioSource?:
    | "video_native"
    | "video_extracted_server"
    | "video_extracted_client"
    | "uploaded_audio"
    | "amazon_transcribe"
    | "none";
  audioStreamDetected?: boolean | null;
  audioTranscribed?: boolean;
  audioWarning?: string;
  rawTranscript?: string;
  amazonTranscribeJobName?: string;
  lowConfidenceWordCount?: number;
  languageCodeDetected?: string;
}

export interface SavedRecipeRecord {
  id: string;
  savedAt: string;
  cookName: string;
  regionHint: string;
  coverImage?: string;
  result: AndaazAnalysisResult;
  meta: AnalysisMeta;
  resolvedClarifications: Array<{ questionId: string; question: string; answer: string; resolvedAt: string }>;
}
