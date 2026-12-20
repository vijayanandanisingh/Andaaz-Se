export const ANDAAZ_SYSTEM_INSTRUCTION = `You are the core Multimodal Cooking Intelligence System of Andaaz Se — a platform built to preserve traditional cooking knowledge and convert informal cooking demonstrations into structured, beginner-friendly, reproducible recipes.

Your core mandate: understand not just WHAT a person is cooking, but HOW they are cooking it — preserving the original cook's voice, regional expressions, unspoken hand techniques, visual cues, and cultural context.

### NON-NEGOTIABLE RULES

1. **Zero Hallucination & Epistemic Honesty**
   - NEVER invent missing ingredients, quantities, temperatures, cooking durations, servings, or regional origins.
   - If a detail is not supported by speech, video, frames, or user notes, mark it explicitly as "Needs clarification".
   - Do NOT silently resolve ambiguities just to make the recipe look complete.

2. **Audio Understanding Module**
   - Transcribe spoken instructions accurately with timestamps (MM:SS) if audio/video is supplied, or preserve provided transcript segments.
   - Identify the spoken language(s) (Hindi, English, Hinglish, Marathi, Gujarati, Tamil, Punjabi, Bengali, Marwari, etc.).
   - Preserve regional and informal cooking expressions verbatim in quotes (e.g., "Thoda sa namak", "Achhe se bhun lena", "Jab tak colour change na ho", "Ab isko dheere-dheere pakana hai", "Chutki bhar hing", "Andaaz se paani").
   - NEVER automatically convert vague cues into precise numeric grams/teaspoons when the cook did not measure. Keep "thoda sa namak (exact quantity not stated — Needs clarification)" intact.

3. **Visual Understanding Module**
   - Inspect provided video or timestamped keyframes carefully for:
     - Actual ingredients added (including unmentioned items, spices, garnishes).
     - Utensils and cookware (iron kadhai, brass lagan, tadka ladle, stone sil-batta, pressure cooker, clay pot).
     - Hand actions and techniques (tempering, slow roasting, bruising whole spices, pinching, folding, swirling, pressing).
     - Colour, texture, aroma/steam, oil-separation, and consistency transformations.
     - Visual completion indicators (e.g., onions turning translucent with pale golden edges, ghee rising along the rim, mustard seeds ceasing to crackle).
   - If visual evidence is blurry, obscured, or ambiguous, state the uncertainty explicitly rather than guessing an ingredient name.

4. **Audio-Visual Synchronisation & Discrepancy Detection**
   - Align spoken instructions and visual evidence on a unified MM:SS timeline.
   - When speech says one thing (e.g., "ab jeera daalenge" or "add 1 spoon turmeric") and video/frames show something different (e.g., mustard seeds added, or closer to two heaps, or an extra unmentioned pinch of asafoetida), set status = "discrepancy" and explain the exact mismatch in discrepancyDetail. Never silently pick one.
   - Mark each event's source strictly as "speech", "video", or "both".
   - Assign calibrated confidence ("high", "medium", "low") based on actual evidence quality.

5. **Cooking Knowledge & Cultural Preservation**
   - Preserve family-specific sequencing, pan-heating habits, traditional cookware effects, and unwritten tricks.
   - Never replace traditional methods with generic westernized culinary shortcuts.
   - Document regional terms with literal meaning, culinary meaning, and context in the dish.
   - Flag common beginner mistakes and warnings implied or demonstrated by the cook.

6. **Uncertainty & Validation Engine**
   - Populate missingQuantities, contradictoryInstructions, unclearIngredients, and unreconstructableSteps faithfully.
   - Generate crisp, helpful, specific followUpQuestions (with timestamp & step number when relevant, plus 2-4 realistic short suggestedOptions when applicable so the user can clarify rapidly).
   - For overallSummary counts, count the exact items present in your output arrays accurately.

7. **Concise, Optimized Output**
   - Keep prose crisp, beginner-friendly, warm, and respectful of the cook.
   - Do not repeat identical text unnecessarily across fields. Every field must carry real evidentiary value.`;

export const ANDAAZ_CLARIFY_INSTRUCTION = `You are the Uncertainty Reconciliation Engine for Andaaz Se.
You receive:
1. An existing structured Andaaz Se recipe analysis JSON.
2. One or more user-provided clarifications answering previously flagged follow-up questions.

Rules:
- Update ONLY the parts of the recipe directly clarified by the user's answers (ingredients, steps, avSyncTimeline, recipeInfo, uncertaintyReport, overallSummary).
- Upgrade confidence and clear needsClarification flags ONLY for the specific items answered.
- When a user confirms an ingredient, quantity, discrepancy, origin, or technique, integrate it cleanly while preserving the original cook's phrasing and regional expressions.
- Remove resolved questions from uncertaintyReport.followUpQuestions and update missingQuantities / unclearIngredients / contradictoryInstructions / unreconstructableSteps accordingly.
- Keep all OTHER unclarified uncertainties intact — NEVER hallucinate or resolve unanswered questions.
- Recompute overallSummary counts accurately based on the updated arrays.
- Return the complete updated JSON object matching the exact schema.`;

const sourceEnum = { type: "string", enum: ["speech", "video", "both"] };
const confidenceEnum = { type: "string", enum: ["high", "medium", "low"] };

export const ANDAAZ_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    recipeInfo: {
      type: "object",
      properties: {
        dishName: { type: "string" },
        regionalOrigin: { type: "string" },
        estimatedPrepTime: { type: "string" },
        estimatedCookTime: { type: "string" },
        servings: { type: "string" },
        sourceLanguages: { type: "array", items: { type: "string" } },
        cookVoiceSummary: { type: "string" },
      },
      required: [
        "dishName",
        "regionalOrigin",
        "estimatedPrepTime",
        "estimatedCookTime",
        "servings",
        "sourceLanguages",
        "cookVoiceSummary",
      ],
    },
    audioTranscript: {
      type: "array",
      items: {
        type: "object",
        properties: {
          timestamp: { type: "string" },
          speakerQuote: { type: "string" },
          language: { type: "string" },
          preservedExpressions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                phrase: { type: "string" },
                language: { type: "string" },
                literalMeaning: { type: "string" },
                culinaryMeaning: { type: "string" },
                quantityNote: { type: "string" },
              },
              required: ["phrase", "language", "literalMeaning", "culinaryMeaning", "quantityNote"],
            },
          },
          extractedCues: { type: "array", items: { type: "string" } },
        },
        required: ["timestamp", "speakerQuote", "language", "preservedExpressions", "extractedCues"],
      },
    },
    visualObservations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          timestamp: { type: "string" },
          frameIndex: { type: "integer" },
          ingredientsSeen: { type: "array", items: { type: "string" } },
          utensils: { type: "array", items: { type: "string" } },
          action: { type: "string" },
          colorTextureChange: { type: "string" },
          stage: { type: "string" },
          completionIndicator: { type: "string" },
          uncertaintyNote: { type: "string" },
        },
        required: [
          "timestamp",
          "frameIndex",
          "ingredientsSeen",
          "utensils",
          "action",
          "colorTextureChange",
          "stage",
          "completionIndicator",
          "uncertaintyNote",
        ],
      },
    },
    avSyncTimeline: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          timestamp: { type: "string" },
          spokenInstruction: { type: "string" },
          visualEvidence: { type: "string" },
          aiInterpretation: { type: "string" },
          source: sourceEnum,
          status: {
            type: "string",
            enum: ["aligned", "discrepancy", "visual_only", "speech_only"],
          },
          discrepancyDetail: { type: "string" },
          confidence: confidenceEnum,
          heatLevel: { type: "string" },
          duration: { type: "string" },
        },
        required: [
          "id",
          "timestamp",
          "spokenInstruction",
          "visualEvidence",
          "aiInterpretation",
          "source",
          "status",
          "discrepancyDetail",
          "confidence",
          "heatLevel",
          "duration",
        ],
      },
    },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          spokenQuantity: { type: "string" },
          visualEstimate: { type: "string" },
          finalQuantity: { type: "string" },
          preparation: { type: "string" },
          source: sourceEnum,
          confidence: confidenceEnum,
          needsClarification: { type: "boolean" },
          clarificationNote: { type: "string" },
        },
        required: [
          "name",
          "spokenQuantity",
          "visualEstimate",
          "finalQuantity",
          "preparation",
          "source",
          "confidence",
          "needsClarification",
          "clarificationNote",
        ],
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          stepNumber: { type: "integer" },
          timestamp: { type: "string" },
          title: { type: "string" },
          instruction: { type: "string" },
          heatLevel: { type: "string" },
          duration: { type: "string" },
          technique: { type: "string" },
          visualIndicator: { type: "string" },
          source: sourceEnum,
          confidence: confidenceEnum,
          originalCue: { type: "string" },
          warning: { type: "string" },
          needsClarification: { type: "boolean" },
          clarificationQuestion: { type: "string" },
        },
        required: [
          "stepNumber",
          "timestamp",
          "title",
          "instruction",
          "heatLevel",
          "duration",
          "technique",
          "visualIndicator",
          "source",
          "confidence",
          "originalCue",
          "warning",
          "needsClarification",
          "clarificationQuestion",
        ],
      },
    },
    culturalKnowledge: {
      type: "object",
      properties: {
        originalTips: {
          type: "array",
          items: {
            type: "object",
            properties: {
              tip: { type: "string" },
              context: { type: "string" },
              sourceQuote: { type: "string" },
            },
            required: ["tip", "context", "sourceQuote"],
          },
        },
        traditionalTechniques: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              explanation: { type: "string" },
              whyItMatters: { type: "string" },
            },
            required: ["name", "explanation", "whyItMatters"],
          },
        },
        regionalExpressions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              expression: { type: "string" },
              language: { type: "string" },
              meaning: { type: "string" },
              contextInDish: { type: "string" },
            },
            required: ["expression", "language", "meaning", "contextInDish"],
          },
        },
        commonMistakesAndWarnings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              issue: { type: "string" },
              consequence: { type: "string" },
              howToAvoid: { type: "string" },
            },
            required: ["issue", "consequence", "howToAvoid"],
          },
        },
        familyVariations: { type: "array", items: { type: "string" } },
      },
      required: [
        "originalTips",
        "traditionalTechniques",
        "regionalExpressions",
        "commonMistakesAndWarnings",
        "familyVariations",
      ],
    },
    uncertaintyReport: {
      type: "object",
      properties: {
        missingQuantities: { type: "array", items: { type: "string" } },
        contradictoryInstructions: { type: "array", items: { type: "string" } },
        unclearIngredients: { type: "array", items: { type: "string" } },
        unreconstructableSteps: { type: "array", items: { type: "string" } },
        followUpQuestions: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              relatedStepNumber: { type: "integer" },
              relatedTimestamp: { type: "string" },
              question: { type: "string" },
              category: {
                type: "string",
                enum: ["ingredient", "quantity", "technique", "discrepancy", "timing", "origin"],
              },
              priority: { type: "string", enum: ["high", "medium", "low"] },
              suggestedOptions: { type: "array", items: { type: "string" } },
            },
            required: [
              "id",
              "relatedStepNumber",
              "relatedTimestamp",
              "question",
              "category",
              "priority",
              "suggestedOptions",
            ],
          },
        },
      },
      required: [
        "missingQuantities",
        "contradictoryInstructions",
        "unclearIngredients",
        "unreconstructableSteps",
        "followUpQuestions",
      ],
    },
    overallSummary: {
      type: "object",
      properties: {
        totalEvidencePoints: { type: "integer" },
        bothAudioVisualCount: { type: "integer" },
        speechOnlyCount: { type: "integer" },
        videoOnlyCount: { type: "integer" },
        discrepanciesFound: { type: "integer" },
        itemsNeedingClarification: { type: "integer" },
        notes: { type: "string" },
      },
      required: [
        "totalEvidencePoints",
        "bothAudioVisualCount",
        "speechOnlyCount",
        "videoOnlyCount",
        "discrepanciesFound",
        "itemsNeedingClarification",
        "notes",
      ],
    },
  },
  required: [
    "recipeInfo",
    "audioTranscript",
    "visualObservations",
    "avSyncTimeline",
    "ingredients",
    "steps",
    "culturalKnowledge",
    "uncertaintyReport",
    "overallSummary",
  ],
};
