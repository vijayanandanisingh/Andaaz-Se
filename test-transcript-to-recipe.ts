import "dotenv/config";
import assert from "node:assert/strict";
import { GoogleGenAI } from "@google/genai";
import { runRecipeAgent } from "../src/server/agent.ts";
import {
  formatAmazonTranscribeInput,
  requestFastApiTranscription,
} from "../src/server/transcribeFormatter.ts";
import { validateAnalysisResult } from "../src/server/recipePipeline.ts";
import type { AmazonTranscribePayload } from "../src/types/andaaz.ts";

const SAMPLE_TRANSCRIBE: AmazonTranscribePayload = {
  jobName: "andaaz-test-spinach-masala-001",
  status: "COMPLETED",
  results: {
    language_code: "hi-IN",
    transcripts: [
      {
        transcript:
          "Kadhai mein thoda sa tel garam karo. Ek chamach jeera daal do. Ab barik kata pyaaz daalke achhe se bhun lo. Thodi si dalchini aur ek katori palak puree daal do. Namak andaaz se aur dhak ke pakao.",
      },
    ],
    items: [
      { start_time: "0.50", end_time: "0.90", type: "pronunciation", alternatives: [{ confidence: "0.98", content: "Kadhai" }] },
      { start_time: "0.95", end_time: "1.15", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "mein" }] },
      { start_time: "1.20", end_time: "1.55", type: "pronunciation", alternatives: [{ confidence: "0.95", content: "thoda" }] },
      { start_time: "1.60", end_time: "1.75", type: "pronunciation", alternatives: [{ confidence: "0.94", content: "sa" }] },
      { start_time: "1.80", end_time: "2.10", type: "pronunciation", alternatives: [{ confidence: "0.99", content: "tel" }] },
      { start_time: "2.15", end_time: "2.50", type: "pronunciation", alternatives: [{ confidence: "0.98", content: "garam" }] },
      { start_time: "2.55", end_time: "2.85", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "karo" }] },
      { type: "punctuation", alternatives: [{ content: "." }] },
      { start_time: "5.10", end_time: "5.35", type: "pronunciation", alternatives: [{ confidence: "0.96", content: "Ek" }] },
      { start_time: "5.40", end_time: "5.80", type: "pronunciation", alternatives: [{ confidence: "0.95", content: "chamach" }] },
      { start_time: "5.85", end_time: "6.20", type: "pronunciation", alternatives: [{ confidence: "0.99", content: "jeera" }] },
      { start_time: "6.25", end_time: "6.50", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "daal" }] },
      { start_time: "6.55", end_time: "6.75", type: "pronunciation", alternatives: [{ confidence: "0.98", content: "do" }] },
      { type: "punctuation", alternatives: [{ content: "." }] },
      { start_time: "12.00", end_time: "12.40", type: "pronunciation", alternatives: [{ confidence: "0.94", content: "Thodi" }] },
      { start_time: "12.45", end_time: "12.60", type: "pronunciation", alternatives: [{ confidence: "0.93", content: "si" }] },
      { start_time: "12.65", end_time: "13.20", type: "pronunciation", alternatives: [{ confidence: "0.42", content: "dalchini" }] },
      { start_time: "13.25", end_time: "13.50", type: "pronunciation", alternatives: [{ confidence: "0.96", content: "aur" }] },
      { start_time: "13.55", end_time: "13.75", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "ek" }] },
      { start_time: "13.80", end_time: "14.20", type: "pronunciation", alternatives: [{ confidence: "0.96", content: "katori" }] },
      { start_time: "14.25", end_time: "14.65", type: "pronunciation", alternatives: [{ confidence: "0.99", content: "palak" }] },
      { start_time: "14.70", end_time: "15.10", type: "pronunciation", alternatives: [{ confidence: "0.91", content: "puree" }] },
      { start_time: "18.00", end_time: "18.40", type: "pronunciation", alternatives: [{ confidence: "0.95", content: "Namak" }] },
      { start_time: "18.45", end_time: "18.90", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "andaaz" }] },
      { start_time: "18.95", end_time: "19.15", type: "pronunciation", alternatives: [{ confidence: "0.97", content: "se" }] },
    ],
  },
};

async function runUnitChecks() {
  console.log("=== 1. Unit checks (formatter, validator, unconfigured FastAPI hook) ===");

  const formatted = formatAmazonTranscribeInput(SAMPLE_TRANSCRIBE);
  assert.ok(formatted, "formatAmazonTranscribeInput should return formatted output");
  assert.equal(formatted.languageCode, "hi-IN");
  assert.equal(formatted.lowConfidenceCount, 1);
  assert.equal(formatted.lowConfidenceTerms[0]?.word, "dalchini");
  console.log("  [PASS] formatAmazonTranscribeInput flagged 'dalchini' (conf 0.42) as [LOW].");

  const unconf = await requestFastApiTranscription(
    { s3Uri: "s3://example-bucket/clip.mp4" },
    { env: {} }
  );
  assert.equal(unconf.status, "not_configured");
  console.log("  [PASS] requestFastApiTranscription returns honest 'not_configured' when unset.");

  const badRoot = validateAnalysisResult("not-an-object");
  assert.equal(badRoot.valid, false);
  console.log("  [PASS] validateAnalysisResult rejects invalid root objects.");

  const guarded = validateAnalysisResult(
    {
      recipeInfo: {
        dishName: "Palak Masala",
        alternativeNames: ["N/A", "Unknown", "Saag"],
        regionalOrigin: "UNKNOWN",
        estimatedPrepTime: "UNKNOWN",
        estimatedCookTime: "UNKNOWN",
        servings: "UNKNOWN",
        sourceLanguages: ["Hinglish"],
        cookVoiceSummary: "",
      },
      audioTranscript: [],
      visualObservations: [],
      avSyncTimeline: [],
      ingredients: [
        {
          name: "Salt",
          spokenQuantity: "andaaz se",
          visualEstimate: "",
          finalQuantity: "5 g",
          preparation: "",
          source: "speech",
          confidence: "high",
          evidenceStatus: "OBSERVED",
          needsClarification: false,
          clarificationNote: "",
        },
        {
          name: "Dalchini",
          spokenQuantity: "thodi si",
          visualEstimate: "",
          finalQuantity: "thodi si",
          preparation: "",
          source: "speech",
          confidence: "high",
          evidenceStatus: "OBSERVED",
          needsClarification: false,
          clarificationNote: "",
        },
      ],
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
      overallSummary: {},
    },
    { lowConfidenceTerms: formatted.lowConfidenceTerms }
  );

  assert.deepEqual(guarded.result.recipeInfo.alternativeNames, ["Saag"]);
  assert.equal(guarded.result.ingredients[0].finalQuantity, "andaaz se");
  assert.equal(guarded.result.ingredients[0].needsClarification, true);
  assert.equal(guarded.result.ingredients[1].evidenceStatus, "INFERRED");
  assert.equal(guarded.result.ingredients[1].confidence, "low");
  assert.equal(guarded.result.ingredients[1].needsClarification, true);
  console.log("  [PASS] validateAnalysisResult stripped placeholders, reverted invented grams, and downgraded low-confidence 'Dalchini'.");
}

async function runLiveAgentTest() {
  if (!process.env.GEMINI_API_KEY) {
    console.log("\n=== 2. Live agent test SKIPPED (GEMINI_API_KEY not set) ===");
    return;
  }

  console.log("\n=== 2. Live AI Agent test (Amazon Transcribe JSON -> Structured Recipe) ===");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  const out = await runRecipeAgent(ai, "gemini-helium", {
    message:
      "Convert this attached Amazon Transcribe cooking transcript into a validated Andaaz Se structured recipe. Do not invent paneer or exact grams for informal cues, and flag the low-confidence spice.",
    history: [],
    activeRecord: null,
    archive: [],
    thinkingMode: "medium",
    amazonTranscribe: SAMPLE_TRANSCRIBE,
    languageHint: "Hinglish (Hindi + English)",
  } as Parameters<typeof runRecipeAgent>[2]);

  console.log("\nTool trace:", JSON.stringify(out.toolTrace, null, 2));
  const draft = out.artifacts.find((a) => a.type === "recipe_draft");
  assert.ok(draft && draft.type === "recipe_draft", "Expected agent to attach a recipe_draft artifact");

  console.log("\nDish name:", draft.result.recipeInfo.dishName);
  console.log("Dish name evidence:", draft.result.recipeInfo.dishNameEvidence);
  console.log("Partial demo:", draft.result.recipeInfo.isPartialDemonstration);
  console.log("Audio source:", draft.meta?.audioSource);
  console.log("Validation warnings:", draft.validationWarnings);
  console.log(
    "Ingredients:",
    JSON.stringify(
      draft.result.ingredients.map((i) => ({
        name: i.name,
        finalQuantity: i.finalQuantity,
        evidenceStatus: i.evidenceStatus,
        confidence: i.confidence,
        needsClarification: i.needsClarification,
      })),
      null,
      2
    )
  );
  console.log("Overall summary:", JSON.stringify(draft.result.overallSummary, null, 2));
  console.log("\nAgent reply:\n" + out.reply);
}

async function main() {
  await runUnitChecks();
  await runLiveAgentTest();
  console.log("\nAll executed checks passed.");
}

main().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
