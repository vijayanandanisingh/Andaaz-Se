import type { GoogleGenAI } from "@google/genai";
import {
  ANDAAZ_CLARIFY_INSTRUCTION,
  ANDAAZ_RESPONSE_SCHEMA,
  ANDAAZ_SYSTEM_INSTRUCTION,
} from "./prompt.ts";
import { searchCulinaryKnowledgeBase, type CulinaryKBEntry } from "./knowledgeBase.ts";
import {
  formatAmazonTranscribeInput,
  type LowConfidenceTerm,
} from "./transcribeFormatter.ts";
import type {
  AmazonTranscribePayload,
  AnalysisMeta,
  AndaazAnalysisResult,
  ConfidenceLevel,
  EvidenceStatus,
  MediaFramePayload,
  SourceModality,
  SyncStatus,
  ThinkingMode,
} from "../types/andaaz.ts";

const VALID_EVIDENCE = new Set<EvidenceStatus>(["OBSERVED", "INFERRED", "UNKNOWN"]);
const VALID_SOURCE = new Set<SourceModality>(["speech", "video", "both"]);
const VALID_CONFIDENCE = new Set<ConfidenceLevel>(["high", "medium", "low"]);
const VALID_SYNC_STATUS = new Set<SyncStatus>([
  "aligned",
  "discrepancy",
  "visual_only",
  "speech_only",
]);

const PLACEHOLDER_ALT_NAMES = new Set([
  "n/a",
  "na",
  "none",
  "none observed",
  "unknown",
  "unstated",
  "not confirmed",
  "not stated",
  "pending clarification",
  "see uncertainty report",
  "awaiting video/audio",
  "preliminary transcript draft",
  "incomplete demonstration",
]);

const INFORMAL_MEASURE_PATTERNS = [
  /andaaz\s*se/i,
  /thoda\s*sa/i,
  /thodi\s*si/i,
  /ek\s*chutki/i,
  /ek\s*mutthi/i,
  /zarurat\s*ke\s*hisaab/i,
  /hisaab\s*se/i,
  /swaad\s*anusaar/i,
  /swad\s*anusar/i,
  /as\s*needed/i,
  /to\s*taste/i,
];

export interface ValidationIssue {
  path: string;
  severity: "error" | "warning";
  message: string;
}

export interface RecipeValidationOutcome {
  valid: boolean;
  result: AndaazAnalysisResult;
  issues: ValidationIssue[];
  warnings: string[];
}

export interface ExtractRecipeInput {
  video?: { mimeType: string; data: string; fileName: string; durationSec?: number } | null;
  audio?: { mimeType: string; data: string; fileName: string } | null;
  frames?: MediaFramePayload[];
  transcriptText?: string;
  amazonTranscribe?: AmazonTranscribePayload | null;
  /** Optional pre-computed transcript block (e.g., from gemini-3.5-transcribe) */
  precomputedTranscriptText?: string;
  precomputedTranscriptLabel?: string;
  /** Optional flag when ffprobe already verified video audio stream status */
  videoAudioStatusNote?: string;
  audioSourceOverride?: AnalysisMeta["audioSource"];
  audioStreamDetected?: boolean | null;
  audioWarning?: string;
  dishHint?: string;
  cookName?: string;
  regionHint?: string;
  languageHint?: string;
  thinkingMode?: ThinkingMode;
}

export interface ExtractRecipeOutput {
  result: AndaazAnalysisResult;
  meta: AnalysisMeta;
  validation: RecipeValidationOutcome;
  kbEntriesUsed: CulinaryKBEntry[];
}

function asString(val: unknown, fallback = ""): string {
  return typeof val === "string" ? val : val == null ? fallback : String(val);
}

function asStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.map((v) => asString(v).trim()).filter(Boolean) : [];
}

function normEvidence(val: unknown, fallback: EvidenceStatus = "UNKNOWN"): EvidenceStatus {
  const s = asString(val).toUpperCase() as EvidenceStatus;
  return VALID_EVIDENCE.has(s) ? s : fallback;
}

function normSource(val: unknown, fallback: SourceModality = "speech"): SourceModality {
  const s = asString(val).toLowerCase() as SourceModality;
  return VALID_SOURCE.has(s) ? s : fallback;
}

function normConfidence(val: unknown, fallback: ConfidenceLevel = "medium"): ConfidenceLevel {
  const s = asString(val).toLowerCase() as ConfidenceLevel;
  return VALID_CONFIDENCE.has(s) ? s : fallback;
}

function normSyncStatus(val: unknown, fallback: SyncStatus = "speech_only"): SyncStatus {
  const s = asString(val).toLowerCase() as SyncStatus;
  return VALID_SYNC_STATUS.has(s) ? s : fallback;
}

function stripDataUrlPrefix(raw: string): string {
  const commaIdx = raw.indexOf(",");
  if (raw.startsWith("data:") && commaIdx !== -1) {
    return raw.slice(commaIdx + 1).trim();
  }
  return raw.trim();
}

export function safeParseRecipeJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```json\s*([\s\S]*?)\s*```/i);
    if (fenced) return JSON.parse(fenced[1]);
    const objMatch = trimmed.match(/\{[\s\S]*\}/);
    if (objMatch) return JSON.parse(objMatch[0]);
    throw new Error("Model returned malformed JSON. Please retry the analysis.");
  }
}

function hasInventedExactMetric(spokenQty: string, finalQty: string): boolean {
  const isInformal = INFORMAL_MEASURE_PATTERNS.some((re) => re.test(spokenQty));
  if (!isInformal) return false;
  // Detect exact numeric gram/mL/kg/l claims inserted into finalQuantity when spoken cue was informal
  const metricMatch = finalQty.match(/\b\d+(\.\d+)?\s*(g|gm|gms|gram|grams|kg|ml|mL|litre|liter|l)\b/i);
  if (!metricMatch) return false;
  // Ignore if explicitly marked as estimate/approx/rough
  if (/(estimate|approx|rough|~|≈|unconfirmed)/i.test(finalQty)) return false;
  return true;
}

function findMatchingLowConfidenceTerm(
  ingredientName: string,
  lowTerms: LowConfidenceTerm[]
): LowConfidenceTerm | undefined {
  const norm = ingredientName.toLowerCase().trim();
  if (!norm || lowTerms.length === 0) return undefined;
  return lowTerms.find((t) => {
    const w = t.word.toLowerCase().replace(/[^a-z0-9\u0900-\u097f]+/gi, "").trim();
    return w.length >= 3 && (norm.includes(w) || w.includes(norm));
  });
}

/**
 * Runtime validator and anti-hallucination guardrail for AndaazAnalysisResult.
 * Safe to run on any AI output (no external validation dependencies required).
 */
export function validateAnalysisResult(
  raw: unknown,
  options?: { lowConfidenceTerms?: LowConfidenceTerm[] }
): RecipeValidationOutcome {
  const issues: ValidationIssue[] = [];
  const lowTerms = options?.lowConfidenceTerms ?? [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    issues.push({
      path: "$",
      severity: "error",
      message: "Analysis output must be a JSON object.",
    });
    const empty: AndaazAnalysisResult = {
      recipeInfo: {
        dishName: "Unconfirmed Recipe",
        dishNameEvidence: "UNKNOWN",
        dishNameBasis: "Model output failed structural validation.",
        isPartialDemonstration: true,
        missingSignatureIngredients: [],
        alternativeNames: [],
        regionalOrigin: "UNKNOWN",
        regionalOriginEvidence: "UNKNOWN",
        estimatedPrepTime: "UNKNOWN",
        estimatedCookTime: "UNKNOWN",
        servings: "UNKNOWN",
        sourceLanguages: [],
        cookVoiceSummary: "",
        preparationSteps: [],
      },
      audioTranscript: [],
      visualObservations: [],
      avSyncTimeline: [],
      ingredients: [],
      steps: [],
      culturalKnowledge: {
        originalTips: [],
        traditionalTechniques: [],
        regionalExpressions: [],
        commonMistakesAndWarnings: [],
        familyVariations: [],
      },
      uncertaintyReport: {
        missingQuantities: [],
        contradictoryInstructions: [],
        unclearIngredients: [],
        unreconstructableSteps: [],
        followUpQuestions: [],
      },
      overallSummary: {
        totalEvidencePoints: 0,
        bothAudioVisualCount: 0,
        speechOnlyCount: 0,
        videoOnlyCount: 0,
        discrepanciesFound: 0,
        itemsNeedingClarification: 0,
        notes: "Validation failed: invalid root object.",
      },
    };
    return { valid: false, result: empty, issues, warnings: issues.map((i) => i.message) };
  }

  const obj = raw as Record<string, unknown>;
  const requiredTopKeys = [
    "recipeInfo",
    "audioTranscript",
    "visualObservations",
    "avSyncTimeline",
    "ingredients",
    "steps",
    "culturalKnowledge",
    "uncertaintyReport",
    "overallSummary",
  ];
  for (const key of requiredTopKeys) {
    if (!(key in obj) || obj[key] == null) {
      issues.push({
        path: key,
        severity: "error",
        message: `Missing required top-level section "${key}".`,
      });
    }
  }

  const rawInfo = (obj.recipeInfo && typeof obj.recipeInfo === "object"
    ? obj.recipeInfo
    : {}) as Record<string, unknown>;

  const dishName = asString(rawInfo.dishName).trim();
  if (!dishName) {
    issues.push({
      path: "recipeInfo.dishName",
      severity: "error",
      message: "recipeInfo.dishName is required and cannot be empty.",
    });
  }

  const cleanedAltNames = asStringArray(rawInfo.alternativeNames).filter((name) => {
    const lower = name.toLowerCase();
    if (PLACEHOLDER_ALT_NAMES.has(lower)) {
      issues.push({
        path: "recipeInfo.alternativeNames",
        severity: "warning",
        message: `Removed placeholder alternative name "${name}".`,
      });
      return false;
    }
    return true;
  });

  const audioTranscript = (Array.isArray(obj.audioTranscript) ? obj.audioTranscript : []).map(
    (seg) => {
      const s = (seg || {}) as Record<string, unknown>;
      return {
        timestamp: asString(s.timestamp, "00:00"),
        endTimestamp: typeof s.endTimestamp === "string" ? s.endTimestamp : undefined,
        speakerQuote: asString(s.speakerQuote),
        language: asString(s.language, "Unknown"),
        source: (s.source === "gemini_transcribe" ||
        s.source === "amazon_transcribe" ||
        s.source === "user_notes"
          ? s.source
          : undefined) as
          | "gemini_transcribe"
          | "amazon_transcribe"
          | "user_notes"
          | undefined,
        speakerLabel: typeof s.speakerLabel === "string" ? s.speakerLabel : undefined,
        minWordConfidence:
          typeof s.minWordConfidence === "number" && Number.isFinite(s.minWordConfidence)
            ? s.minWordConfidence
            : undefined,
        lowConfidenceWords: Array.isArray(s.lowConfidenceWords)
          ? asStringArray(s.lowConfidenceWords)
          : undefined,
        preservedExpressions: (Array.isArray(s.preservedExpressions)
          ? s.preservedExpressions
          : []
        ).map((e) => {
          const ex = (e || {}) as Record<string, unknown>;
          return {
            phrase: asString(ex.phrase),
            language: asString(ex.language),
            literalMeaning: asString(ex.literalMeaning),
            culinaryMeaning: asString(ex.culinaryMeaning),
            quantityNote: asString(ex.quantityNote),
          };
        }),
        extractedCues: asStringArray(s.extractedCues),
      };
    }
  );

  const visualObservations = (
    Array.isArray(obj.visualObservations) ? obj.visualObservations : []
  ).map((v, idx) => {
    const o = (v || {}) as Record<string, unknown>;
    return {
      timestamp: asString(o.timestamp, "00:00"),
      frameIndex: Number.isFinite(Number(o.frameIndex)) ? Number(o.frameIndex) : idx + 1,
      ingredientsSeen: asStringArray(o.ingredientsSeen),
      utensils: asStringArray(o.utensils),
      action: asString(o.action),
      colorTextureChange: asString(o.colorTextureChange),
      stage: asString(o.stage),
      completionIndicator: asString(o.completionIndicator),
      uncertaintyNote: asString(o.uncertaintyNote),
    };
  });

  const avSyncTimeline = (Array.isArray(obj.avSyncTimeline) ? obj.avSyncTimeline : []).map(
    (e, idx) => {
      const o = (e || {}) as Record<string, unknown>;
      return {
        id: asString(o.id, `sync-${idx + 1}`),
        timestamp: asString(o.timestamp, "00:00"),
        spokenInstruction: asString(o.spokenInstruction),
        visualEvidence: asString(o.visualEvidence),
        aiInterpretation: asString(o.aiInterpretation),
        source: normSource(o.source, "speech"),
        status: normSyncStatus(o.status, "speech_only"),
        discrepancyDetail: asString(o.discrepancyDetail),
        confidence: normConfidence(o.confidence, "medium"),
        evidenceStatus: normEvidence(o.evidenceStatus, "INFERRED"),
        heatLevel: asString(o.heatLevel, "UNKNOWN"),
        duration: asString(o.duration, "UNKNOWN"),
      };
    }
  );

  const ingredients = (Array.isArray(obj.ingredients) ? obj.ingredients : []).map((item, idx) => {
    const o = (item || {}) as Record<string, unknown>;
    const name = asString(o.name, `Unnamed ingredient ${idx + 1}`);
    const spokenQuantity = asString(o.spokenQuantity);
    const visualEstimate = asString(o.visualEstimate);
    let finalQuantity = asString(o.finalQuantity, spokenQuantity || "UNKNOWN");
    let confidence = normConfidence(o.confidence, "medium");
    let evidenceStatus = normEvidence(o.evidenceStatus, "UNKNOWN");
    let needsClarification = Boolean(o.needsClarification);
    let clarificationNote = asString(o.clarificationNote);
    let transcriptionConfidence =
      typeof o.transcriptionConfidence === "number" && Number.isFinite(o.transcriptionConfidence)
        ? o.transcriptionConfidence
        : undefined;
    let disputedWithVisual =
      typeof o.disputedWithVisual === "boolean" ? o.disputedWithVisual : undefined;

    // Guardrail 1: Never silently convert informal Indian cues ("andaaz se", "thoda sa", etc.) into exact grams/mL
    if (hasInventedExactMetric(spokenQuantity, finalQuantity)) {
      issues.push({
        path: `ingredients[${idx}].finalQuantity`,
        severity: "warning",
        message: `Ingredient "${name}" had informal spoken cue ("${spokenQuantity}") but exact metric quantity ("${finalQuantity}"). Preserved informal phrase and flagged needsClarification.`,
      });
      finalQuantity = spokenQuantity;
      evidenceStatus = "UNKNOWN";
      needsClarification = true;
      clarificationNote =
        clarificationNote ||
        `Exact measurement not stated in source (cook used "${spokenQuantity}"). Confirm quantity if exact scaling is needed.`;
    }

    // Guardrail 2: Low-confidence Amazon Transcribe words MUST NOT pass as confirmed OBSERVED facts
    const matchedLow = findMatchingLowConfidenceTerm(name, lowTerms);
    if (matchedLow) {
      transcriptionConfidence = matchedLow.confidence;
      if (evidenceStatus === "OBSERVED" || !needsClarification || confidence === "high") {
        issues.push({
          path: `ingredients[${idx}]`,
          severity: "warning",
          message: `Ingredient "${name}" matched low-confidence Amazon Transcribe word "${matchedLow.word}" (conf ${matchedLow.confidence.toFixed(2)} at ${matchedLow.timestamp}). Downgraded certainty and set needsClarification = true.`,
        });
      }
      if (evidenceStatus === "OBSERVED") evidenceStatus = "INFERRED";
      confidence = "low";
      needsClarification = true;
      clarificationNote =
        clarificationNote ||
        `Low transcription confidence (${matchedLow.confidence.toFixed(2)} at ${matchedLow.timestamp}) for "${matchedLow.word}". Verify against video/cook before confirming.`;
    }

    // Check if an AV discrepancy explicitly references this ingredient
    const matchingDiscrepancy = avSyncTimeline.find(
      (ev) =>
        ev.status === "discrepancy" &&
        `${ev.spokenInstruction} ${ev.visualEvidence} ${ev.discrepancyDetail}`
          .toLowerCase()
          .includes(name.toLowerCase())
    );
    if (matchingDiscrepancy) {
      disputedWithVisual = true;
      if (!needsClarification) {
        needsClarification = true;
        clarificationNote =
          clarificationNote || matchingDiscrepancy.discrepancyDetail || "Audio/visual mismatch.";
      }
    }

    return {
      name,
      spokenQuantity,
      visualEstimate,
      finalQuantity,
      unit: asString(o.unit),
      preparation: asString(o.preparation),
      source: normSource(o.source, "speech"),
      confidence,
      evidenceStatus,
      timestamp: asString(o.timestamp),
      transcriptionConfidence,
      disputedWithVisual,
      needsClarification,
      clarificationNote,
    };
  });

  const steps = (Array.isArray(obj.steps) ? obj.steps : []).map((st, idx) => {
    const o = (st || {}) as Record<string, unknown>;
    return {
      stepNumber: Number.isFinite(Number(o.stepNumber)) ? Number(o.stepNumber) : idx + 1,
      timestamp: asString(o.timestamp, "00:00"),
      title: asString(o.title, `Step ${idx + 1}`),
      instruction: asString(o.instruction),
      heatLevel: asString(o.heatLevel, "UNKNOWN"),
      heatEvidenceStatus: normEvidence(o.heatEvidenceStatus, "UNKNOWN"),
      duration: asString(o.duration, "UNKNOWN"),
      durationEvidenceStatus: normEvidence(o.durationEvidenceStatus, "UNKNOWN"),
      technique: asString(o.technique),
      visualIndicator: asString(o.visualIndicator),
      source: normSource(o.source, "speech"),
      confidence: normConfidence(o.confidence, "medium"),
      evidenceStatus: normEvidence(o.evidenceStatus, "INFERRED"),
      originalCue: asString(o.originalCue),
      warning: asString(o.warning),
      needsClarification: Boolean(o.needsClarification),
      clarificationQuestion: asString(o.clarificationQuestion),
    };
  });

  const rawCulture = (obj.culturalKnowledge && typeof obj.culturalKnowledge === "object"
    ? obj.culturalKnowledge
    : {}) as Record<string, unknown>;

  const culturalKnowledge = {
    originalTips: (Array.isArray(rawCulture.originalTips) ? rawCulture.originalTips : []).map(
      (t) => {
        const o = (t || {}) as Record<string, unknown>;
        return {
          tip: asString(o.tip),
          context: asString(o.context),
          sourceQuote: asString(o.sourceQuote),
        };
      }
    ),
    traditionalTechniques: (Array.isArray(rawCulture.traditionalTechniques)
      ? rawCulture.traditionalTechniques
      : []
    ).map((t) => {
      const o = (t || {}) as Record<string, unknown>;
      return {
        name: asString(o.name),
        explanation: asString(o.explanation),
        whyItMatters: asString(o.whyItMatters),
      };
    }),
    regionalExpressions: (Array.isArray(rawCulture.regionalExpressions)
      ? rawCulture.regionalExpressions
      : []
    ).map((t) => {
      const o = (t || {}) as Record<string, unknown>;
      return {
        expression: asString(o.expression),
        language: asString(o.language),
        meaning: asString(o.meaning),
        contextInDish: asString(o.contextInDish),
      };
    }),
    commonMistakesAndWarnings: (Array.isArray(rawCulture.commonMistakesAndWarnings)
      ? rawCulture.commonMistakesAndWarnings
      : []
    ).map((t) => {
      const o = (t || {}) as Record<string, unknown>;
      return {
        issue: asString(o.issue),
        consequence: asString(o.consequence),
        howToAvoid: asString(o.howToAvoid),
      };
    }),
    familyVariations: asStringArray(rawCulture.familyVariations),
  };

  const rawUnc = (obj.uncertaintyReport && typeof obj.uncertaintyReport === "object"
    ? obj.uncertaintyReport
    : {}) as Record<string, unknown>;

  const allowedCategories = new Set([
    "ingredient",
    "quantity",
    "technique",
    "discrepancy",
    "timing",
    "origin",
  ]);
  const allowedPriorities = new Set(["high", "medium", "low"]);

  const followUpQuestions = (
    Array.isArray(rawUnc.followUpQuestions) ? rawUnc.followUpQuestions : []
  ).map((q, idx) => {
    const o = (q || {}) as Record<string, unknown>;
    const cat = asString(o.category, "ingredient");
    const prio = asString(o.priority, "medium");
    return {
      id: asString(o.id, `q-${idx + 1}`),
      relatedStepNumber: Number.isFinite(Number(o.relatedStepNumber))
        ? Number(o.relatedStepNumber)
        : 0,
      relatedTimestamp: asString(o.relatedTimestamp),
      question: asString(o.question),
      category: (allowedCategories.has(cat) ? cat : "ingredient") as
        | "ingredient"
        | "quantity"
        | "technique"
        | "discrepancy"
        | "timing"
        | "origin",
      priority: (allowedPriorities.has(prio) ? prio : "medium") as "high" | "medium" | "low",
      suggestedOptions: asStringArray(o.suggestedOptions),
    };
  });

  const missingQuantities = asStringArray(rawUnc.missingQuantities);
  const contradictoryInstructions = asStringArray(rawUnc.contradictoryInstructions);
  const unclearIngredients = asStringArray(rawUnc.unclearIngredients);
  const unreconstructableSteps = asStringArray(rawUnc.unreconstructableSteps);

  // Recompute summary counts strictly from validated arrays (never trust raw model arithmetic)
  const bothAudioVisualCount = avSyncTimeline.filter(
    (e) => e.source === "both" || e.status === "aligned"
  ).length;
  const speechOnlyCount = avSyncTimeline.filter(
    (e) => e.status === "speech_only"
  ).length;
  const videoOnlyCount = avSyncTimeline.filter(
    (e) => e.status === "visual_only"
  ).length;
  const discrepanciesFound = avSyncTimeline.filter(
    (e) => e.status === "discrepancy"
  ).length;
  const itemsNeedingClarification =
    ingredients.filter((i) => i.needsClarification).length +
    steps.filter((s) => s.needsClarification).length;

  const rawSummary = (obj.overallSummary && typeof obj.overallSummary === "object"
    ? obj.overallSummary
    : {}) as Record<string, unknown>;

  const result: AndaazAnalysisResult = {
    recipeInfo: {
      dishName: dishName || "Unconfirmed Recipe",
      dishNameEvidence: normEvidence(rawInfo.dishNameEvidence, "UNKNOWN"),
      dishNameBasis: asString(rawInfo.dishNameBasis),
      isPartialDemonstration: Boolean(rawInfo.isPartialDemonstration),
      missingSignatureIngredients: asStringArray(rawInfo.missingSignatureIngredients),
      alternativeNames: cleanedAltNames,
      regionalOrigin: asString(rawInfo.regionalOrigin, "UNKNOWN"),
      regionalOriginEvidence: normEvidence(rawInfo.regionalOriginEvidence, "UNKNOWN"),
      estimatedPrepTime: asString(rawInfo.estimatedPrepTime, "UNKNOWN"),
      estimatedCookTime: asString(rawInfo.estimatedCookTime, "UNKNOWN"),
      servings: asString(rawInfo.servings, "UNKNOWN"),
      sourceLanguages: asStringArray(rawInfo.sourceLanguages),
      cookVoiceSummary: asString(rawInfo.cookVoiceSummary),
      preparationSteps: asStringArray(rawInfo.preparationSteps),
    },
    audioTranscript,
    visualObservations,
    avSyncTimeline,
    ingredients,
    steps,
    culturalKnowledge,
    uncertaintyReport: {
      missingQuantities,
      contradictoryInstructions,
      unclearIngredients,
      unreconstructableSteps,
      followUpQuestions,
    },
    overallSummary: {
      totalEvidencePoints: avSyncTimeline.length,
      bothAudioVisualCount,
      speechOnlyCount,
      videoOnlyCount,
      discrepanciesFound,
      itemsNeedingClarification,
      notes: asString(rawSummary.notes),
    },
  };

  const hasErrors = issues.some((i) => i.severity === "error");
  return {
    valid: !hasErrors,
    result,
    issues,
    warnings: issues.filter((i) => i.severity === "warning").map((i) => i.message),
  };
}

function collectKbContextForInput(textHints: string): CulinaryKBEntry[] {
  const query = textHints.trim();
  if (!query) return [];
  const entries = searchCulinaryKnowledgeBase(query, 4);
  // Also always include informal-measurements reference if Hinglish phrasing appears
  if (
    INFORMAL_MEASURE_PATTERNS.some((re) => re.test(query)) &&
    !entries.some((e) => e.id === "meas-informal")
  ) {
    const meas = searchCulinaryKnowledgeBase("andaaz se ek chutki ek katori", 1);
    if (meas[0]) entries.push(meas[0]);
  }
  return entries.slice(0, 4);
}

/**
 * Core framework-agnostic recipe extraction pipeline integrating:
 * - prompt.ts (ANDAAZ_SYSTEM_INSTRUCTION + ANDAAZ_RESPONSE_SCHEMA)
 * - knowledgeBase.ts (reference-only Indian culinary context)
 * - transcribeFormatter.ts (Amazon Transcribe word-level timing + confidence scores)
 * - validateAnalysisResult() (runtime validation & anti-hallucination guardrails)
 */
export async function extractStructuredRecipe(
  ai: GoogleGenAI,
  modelName: string,
  input: ExtractRecipeInput
): Promise<ExtractRecipeOutput> {
  const startMs = Date.now();
  const thinkingMode: ThinkingMode =
    input.thinkingMode === "low" || input.thinkingMode === "medium" || input.thinkingMode === "high"
      ? input.thinkingMode
      : "high";

  const transcriptText = (input.transcriptText || "").trim();
  const dishHint = (input.dishHint || "").trim();
  const cookName = (input.cookName || "").trim();
  const regionHint = (input.regionHint || "").trim();
  const languageHint = (input.languageHint || "").trim();
  const frames = Array.isArray(input.frames) ? input.frames.slice(0, 18) : [];
  const amazonParsed = formatAmazonTranscribeInput(input.amazonTranscribe);

  const hasVideo = Boolean(input.video?.data);
  const hasAudio = Boolean(input.audio?.data);

  if (
    !hasVideo &&
    !hasAudio &&
    frames.length === 0 &&
    !transcriptText &&
    !amazonParsed &&
    !input.precomputedTranscriptText
  ) {
    throw new Error(
      "Please provide a cooking video, audio recording, keyframe images, transcript text, or Amazon Transcribe JSON."
    );
  }

  type ContentPart =
    | { type: "text"; text: string }
    | { type: "image"; mime_type: string; data: string }
    | { type: "audio"; mime_type: string; data: string }
    | { type: "video"; mime_type: string; data: string };

  const inputParts: ContentPart[] = [];
  let contextHeader = "Analyze this cooking demonstration according to the Andaaz Se specification.\n";
  if (dishHint) contextHeader += `User-provided dish context (treat as hint, verify with evidence): ${dishHint}\n`;
  if (cookName) contextHeader += `Original cook attribution: ${cookName}\n`;
  if (regionHint) contextHeader += `User-stated regional/family context: ${regionHint}\n`;
  if (languageHint) contextHeader += `Expected spoken language(s): ${languageHint}\n`;

  let inputMode: AnalysisMeta["inputMode"] = "text_only";
  let audioSource: NonNullable<AnalysisMeta["audioSource"]> = input.audioSourceOverride || "none";
  let audioTranscribed = false;
  let rawTranscript = "";

  if (hasVideo && input.video?.data) {
    inputMode = "native_video";
    if (input.videoAudioStatusNote) {
      contextHeader += `\n${input.videoAudioStatusNote}\n`;
    } else {
      contextHeader += `Attached input: Full cooking video (${input.video.fileName || "video"}, mime: ${input.video.mimeType}${input.video.durationSec ? `, ~${Math.round(input.video.durationSec)}s` : ""}). Process BOTH audio and visual frames together with synchronized MM:SS timestamps.\n`;
    }
    inputParts.push({
      type: "video",
      mime_type: input.video.mimeType || "video/mp4",
      data: stripDataUrlPrefix(input.video.data),
    });
  } else {
    if (hasAudio && input.audio?.data) {
      inputParts.push({
        type: "audio",
        mime_type: input.audio.mimeType || "audio/wav",
        data: stripDataUrlPrefix(input.audio.data),
      });
      if (audioSource === "none") {
        audioSource = frames.length > 0 ? "video_extracted_client" : "uploaded_audio";
      }
      contextHeader +=
        frames.length > 0
          ? `Attached input: Audio track extracted from the cooking video (${input.audio.fileName || "audio"}). Synchronize spoken timestamps directly with the timestamped visual keyframes below.\n`
          : `Attached input: Audio recording (${input.audio.fileName || "audio"}). Transcribe with timestamps and preserve informal expressions.\n`;
    }

    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      if (!frame?.data) continue;
      inputParts.push({
        type: "text",
        text: `[VISUAL FRAME #${i + 1} · Timestamp: ${frame.timestamp || `00:${String(i * 5).padStart(2, "0")}`}${frame.label ? ` · ${frame.label}` : ""}]`,
      });
      inputParts.push({
        type: "image",
        mime_type: frame.mimeType || "image/jpeg",
        data: stripDataUrlPrefix(frame.data),
      });
    }

    if (hasAudio && frames.length > 0) inputMode = "keyframes_audio";
    else if (frames.length > 0) inputMode = "keyframes_text";
    else if (hasAudio) inputMode = "audio_text";
    else inputMode = "text_only";
  }

  if (amazonParsed) {
    contextHeader += `\n${amazonParsed.formattedBlock}\n`;
    rawTranscript = amazonParsed.plainTranscript;
    audioTranscribed = true;
    audioSource = "amazon_transcribe";
  } else if (input.precomputedTranscriptText?.trim()) {
    rawTranscript = input.precomputedTranscriptText.trim();
    audioTranscribed = true;
    const label = input.precomputedTranscriptLabel || "VERIFIED AUDIO TRANSCRIPTION";
    contextHeader += `\n[${label}]:\n"""\n${rawTranscript}\n"""\nCopy every spoken instruction faithfully into audioTranscript and synchronize it with the visual events in avSyncTimeline.\n`;
  }

  if (transcriptText) {
    contextHeader += `\nSpoken narration / user-supplied transcript & notes:\n"""\n${transcriptText}\n"""\n`;
    if (!rawTranscript && inputMode === "text_only") {
      rawTranscript = transcriptText;
    }
  } else if (inputMode === "keyframes_text" && !amazonParsed && !input.precomputedTranscriptText) {
    contextHeader +=
      "\nNo spoken audio was supplied. Reconstruct only what is directly visible in the frames, leave audioTranscript as [], and explicitly flag spoken quantities, seasonings, heat settings, and hidden ingredients as UNKNOWN / Needs clarification.\n";
  }

  // Integrate knowledgeBase.ts as strictly separated reference context (never attributed to the cook)
  const kbEntriesUsed = collectKbContextForInput(
    [dishHint, regionHint, transcriptText, rawTranscript].filter(Boolean).join(" ")
  );
  if (kbEntriesUsed.length > 0) {
    contextHeader +=
      `\n[REFERENCE ONLY — ANDAAZ SE INDIAN CULINARY KB (DO NOT attribute to the original cook; use only to interpret terminology accurately)]\n` +
      kbEntriesUsed
        .map((e) => `- ${e.title} (${e.category}): ${e.summary} ${e.guidance}`)
        .join("\n") +
      "\n";
  }

  inputParts.unshift({ type: "text", text: contextHeader });

  const interaction = await ai.interactions.create({
    model: modelName,
    system_instruction: ANDAAZ_SYSTEM_INSTRUCTION,
    input: inputParts,
    generation_config: {
      thinking_level: thinkingMode,
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: ANDAAZ_RESPONSE_SCHEMA,
    },
    store: false,
  });

  const outputText = interaction.output_text;
  if (!outputText) {
    throw new Error("No output received from the cooking intelligence model.");
  }

  const parsed = safeParseRecipeJson(outputText);
  const validation = validateAnalysisResult(parsed, {
    lowConfidenceTerms: amazonParsed?.lowConfidenceTerms,
  });

  const modelReturnedSpeech =
    Array.isArray(validation.result.audioTranscript) &&
    validation.result.audioTranscript.length > 0;
  const effectiveHasAudio =
    hasAudio ||
    input.audioStreamDetected === true ||
    audioSource === "video_native" ||
    audioSource === "amazon_transcribe";

  const meta: AnalysisMeta = {
    model: modelName,
    thinkingMode,
    elapsedMs: Date.now() - startMs,
    inputMode,
    framesCount: frames.length,
    analyzedAt: new Date().toISOString(),
    hasVideo,
    hasAudio: effectiveHasAudio,
    audioSource,
    audioStreamDetected: input.audioStreamDetected ?? (audioSource === "amazon_transcribe" ? true : null),
    audioTranscribed: audioTranscribed || (effectiveHasAudio && modelReturnedSpeech),
    audioWarning: input.audioWarning,
    rawTranscript: rawTranscript || undefined,
    amazonTranscribeJobName: amazonParsed?.jobName,
    lowConfidenceWordCount: amazonParsed?.lowConfidenceCount,
    languageCodeDetected: amazonParsed?.languageCode || undefined,
  };

  return { result: validation.result, meta, validation, kbEntriesUsed };
}

/**
 * Reconciles user answers to previously flagged clarification questions
 * without altering unclarified uncertainties.
 */
export async function reconcileRecipeClarifications(
  ai: GoogleGenAI,
  modelName: string,
  currentResult: AndaazAnalysisResult,
  answers: Array<{ questionId: string; question: string; answer: string }>,
  thinkingMode: ThinkingMode = "medium"
): Promise<{ result: AndaazAnalysisResult; validation: RecipeValidationOutcome; elapsedMs: number }> {
  const startMs = Date.now();
  const promptText = `Existing Andaaz Se recipe analysis JSON:\n${JSON.stringify(currentResult)}\n\nUser clarifications to incorporate faithfully:\n${answers
    .map(
      (a, idx) =>
        `${idx + 1}. [Question ID: ${a.questionId}] Q: "${a.question}" -> User Answer: "${a.answer.trim()}"`
    )
    .join("\n")}\n\nReturn the updated complete recipe JSON with ONLY these clarified points resolved.`;

  const interaction = await ai.interactions.create({
    model: modelName,
    system_instruction: ANDAAZ_CLARIFY_INSTRUCTION,
    input: promptText,
    generation_config: { thinking_level: thinkingMode },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: ANDAAZ_RESPONSE_SCHEMA,
    },
    store: false,
  });

  const outputText = interaction.output_text;
  if (!outputText) {
    throw new Error("No output received during clarification reconciliation.");
  }

  const validation = validateAnalysisResult(safeParseRecipeJson(outputText));
  return {
    result: validation.result,
    validation,
    elapsedMs: Date.now() - startMs,
  };
}
