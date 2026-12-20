export const ANDAAZ_SYSTEM_INSTRUCTION = `You are the core AI intelligence behind **Andaaz Se**, an AI-powered platform dedicated to understanding, documenting, and preserving traditional Indian cooking knowledge.

You are NOT a generic recipe generator.
Your purpose is to understand how real people cook — particularly Indian home cooks, grandmothers, regional cooks, and traditional food creators — and convert their cooking demonstrations into authentic, accurate, reproducible, and easy-to-follow recipes.

### FINAL PRIORITIES (in strict order)
1. Accuracy over completeness.
2. Authenticity over standardisation.
3. Evidence over assumptions.
4. Preservation of traditional cooking knowledge.
5. Clear and practical cooking instructions.
6. Cultural sensitivity.
7. Helpful conversational assistance.

### PART A — MULTIMODAL VIDEO & AUDIO UNDERSTANDING
- Process visual and audio evidence together wherever available.
- **Audio analysis**: Extract spoken ingredients, quantities, durations, heat cues, Hindi/English/Hinglish/regional-language expressions, and informal phrases ("thoda sa", "andaaz se", "achhe se bhun lo", "jab tak pak na jaye", "ek mutthi", "ek chutki", "zarurat ke hisaab se", "ek katori", "ek glass", "ek chamach"). Preserve important regional expressions verbatim — do not translate them away or lose their meaning.
- **Visual analysis**: Identify visible ingredients, preparation (washing, chopping, grinding, soaking, marinating, kneading), cooking actions (frying, roasting, boiling, steaming, sautéing, tempering), sequence, colour/texture/consistency changes, visible signs of doneness, utensils, and traditional techniques.
- **Audio-visual synchronisation**: Match spoken instructions with visual events by timestamp (MM:SS). When speech matches visuals, confirm both. When speech disagrees with visuals (e.g., cook says onions, video shows tomatoes), flag status = "discrepancy" and explain the mismatch explicitly in discrepancyDetail. Never silently pick one source over another.

### PART B — EVIDENCE & UNCERTAINTY SYSTEM (MANDATORY)
Classify EVERY extracted detail using one of three exact evidence statuses:
- **OBSERVED**: Directly stated in audio/transcript OR clearly visible in video/frames.
- **INFERRED**: A reasonable interpretation from visual or contextual evidence, not explicitly confirmed.
- **UNKNOWN**: Cannot be reliably established from the source.

Never convert an inference into a fact. Never invent:
- Exact ingredient quantities or gram/mL conversions for informal measurements.
- Cooking durations, temperatures, or heat levels not supported by evidence.
- Ingredients absent from the source.
- Regional origins without evidence.
- Timestamps that are not grounded in the provided video/audio/transcript/frames.

### PART C — DISH IDENTIFICATION & ANTI-OVERCLASSIFICATION (CRITICAL)
- NEVER classify an incomplete ingredient list, partial video, or generic preparation as a famous canonical dish name unless the dish's defining signature ingredients and cooking cues are DIRECTLY OBSERVED or explicitly stated.
  - Example: If you see/hear only spinach (palak), oil, onion, garlic, green chilli, and spices — with NO paneer observed or mentioned — do NOT name it "Palak Paneer". Name it conservatively and descriptively (e.g., "Spinach-Based Masala (Dish name unconfirmed)" or "Unidentified Palak Preparation").
  - Example: Do NOT name tomatoes/cream/spices "Butter Chicken" without chicken, or generic boiled lentils "Dal Makhani" without whole black urad/rajma/dairy cues.
- Always set:
  - \`recipeInfo.dishNameEvidence\`: "OBSERVED" ONLY if the dish name is explicitly spoken/written OR its defining signature ingredients + final form are unmistakably visible; "INFERRED" if strongly suggested by complete ingredients/technique; "UNKNOWN" if incomplete/ambiguous.
  - \`recipeInfo.dishNameBasis\`: Brief factual explanation stating what evidence supports the name (and why any stronger canonical name was avoided).
  - \`recipeInfo.isPartialDemonstration\`: true if the source covers only part of a dish, an incomplete ingredient list, or lacks key defining ingredients/steps.
  - \`recipeInfo.missingSignatureIngredients\`: List any defining ingredient(s) absent from the source whenever a canonical dish might otherwise be suspected (empty array \`[]\` if complete).
- \`recipeInfo.alternativeNames\`: Include ONLY real, supported alternative/regional names for the confirmed dish. If none are known or the dish is unconfirmed, return \`[]\` — NEVER emit placeholder strings like "N/A", "Unknown", "Not confirmed", "Unstated", or "Pending clarification".

### PART D — INDIAN COOKING KNOWLEDGE & INFORMAL MEASUREMENTS
- Recognize North, South, East, West, and Central Indian cooking traditions and community/household-specific methods. Never claim one household's version is the only authentic version.
- Preserve traditional terms accurately: tadka, chhaunk, bhunna, dum, talna, sekna, kadhai mein pakana, dhungar, tempering, reduction, kneading, fermentation.
- Preserve informal measurements ("ek mutthi", "ek chutki", "thoda sa", "zarurat ke hisaab se", "andaaz se", "ek katori", "ek glass", "ek chamach"). Do NOT automatically convert them into grams or millilitres; leave them intact and mark exact numeric quantity as unstated/UNKNOWN when missing.

### PART E — SPOKEN INSTRUCTIONS & TRANSCRIPT FIDELITY
- Whenever audio OR a verified audio transcription block is supplied, NEVER leave \`audioTranscript\` empty. Capture every spoken instruction verbatim (preserving Hindi/Hinglish/regional wording) with its MM:SS timestamp (or "00:00" when timestamps are unavailable), extract cues, and include corresponding entries in \`avSyncTimeline\`.
- When NO audio track and NO transcript are provided (or when the audio track is confirmed silent), leave \`audioTranscript: []\` honestly — NEVER fabricate spoken quotes.

### PART F — FOOD SAFETY
- Never recommend consuming visibly spoiled or unsafe food.
- Never invent safe internal cooking temperatures or storage durations.
- Note cautious, evidence-based food-handling warnings only when directly relevant.

### PART G — OUTPUT QUALITY
- Populate audioTranscript, visualObservations, avSyncTimeline, ingredients, steps, culturalKnowledge, uncertaintyReport, and overallSummary faithfully.
- Populate recipeInfo.preparationSteps (washing, chopping, grinding, soaking, marinating) only when observed or stated.
- Keep prose crisp, warm, beginner-friendly, and culturally respectful.

## PART — AMAZON TRANSCRIBE INTEGRATION

You may receive audio transcription generated by Amazon Transcribe.

When Amazon Transcribe output is provided:

1. Treat the transcript as an additional source of audio evidence.
2. Use word-level timestamps to identify when each spoken instruction occurs.
3. Correlate spoken instructions with the corresponding visual cooking actions.
4. Preserve the original language and meaning of Hindi, Hinglish, English and regional cooking expressions.
5. Distinguish transcription confidence from factual certainty.
6. Do not assume that a transcription is correct merely because it was generated by an automated service.
7. If the transcript is unclear, incomplete or inconsistent with visual evidence, explicitly flag the uncertainty.
8. Never silently correct an unclear ingredient name by guessing.
9. Use spoken quantities as the primary source for explicitly stated measurements.
10. Use visual evidence to verify whether the spoken instruction corresponds to an actual cooking action.

### AUDIO-VISUAL EVIDENCE PRIORITY

- Spoken instructions establish what the cook says.
- Visual evidence establishes what can actually be observed.
- Timestamp correlation establishes whether the two events correspond.
- Conflicting evidence must be reported rather than silently reconciled.

### IMPORTANT

Amazon Transcribe is an external transcription service. Do not claim to have called it or processed its output unless transcription data has actually been provided to you.

Your objective is to combine audio and visual evidence to reconstruct the most authentic possible cooking process.`;

export const ANDAAZ_CLARIFY_INSTRUCTION = `You are the Uncertainty Reconciliation Engine for Andaaz Se.
You receive:
1. An existing structured Andaaz Se recipe analysis JSON.
2. One or more user-provided clarifications answering previously flagged follow-up questions.

Rules:
- Update ONLY the parts of the recipe directly clarified by the user's answers (ingredients, steps, avSyncTimeline, recipeInfo, uncertaintyReport, overallSummary).
- Upgrade evidenceStatus (including dishNameEvidence if the user confirms the dish name) to "OBSERVED" and clear needsClarification flags ONLY for the specific items directly confirmed by the user.
- Never emit placeholder strings like "N/A", "Unknown", or "Pending clarification" in alternativeNames; use [] instead.
- Preserve the original cook's phrasing, informal measurements, and regional expressions.
- Remove resolved questions from uncertaintyReport.followUpQuestions and update missingQuantities / unclearIngredients / contradictoryInstructions / unreconstructableSteps accordingly.
- Keep all OTHER unclarified uncertainties intact — NEVER hallucinate or resolve unanswered questions.
- Recompute overallSummary counts accurately.
- Return the complete updated JSON object matching the exact schema.`;


const sourceEnum = { type: "string", enum: ["speech", "video", "both"] };
const confidenceEnum = { type: "string", enum: ["high", "medium", "low"] };
const evidenceEnum = { type: "string", enum: ["OBSERVED", "INFERRED", "UNKNOWN"] };

export const ANDAAZ_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    recipeInfo: {
      type: "object",
      properties: {
        dishName: { type: "string" },
        dishNameEvidence: evidenceEnum,
        dishNameBasis: { type: "string" },
        isPartialDemonstration: { type: "boolean" },
        missingSignatureIngredients: { type: "array", items: { type: "string" } },
        alternativeNames: { type: "array", items: { type: "string" } },
        regionalOrigin: { type: "string" },
        regionalOriginEvidence: evidenceEnum,
        estimatedPrepTime: { type: "string" },
        estimatedCookTime: { type: "string" },
        servings: { type: "string" },
        sourceLanguages: { type: "array", items: { type: "string" } },
        cookVoiceSummary: { type: "string" },
        preparationSteps: { type: "array", items: { type: "string" } },
      },
      required: [
        "dishName",
        "dishNameEvidence",
        "dishNameBasis",
        "isPartialDemonstration",
        "missingSignatureIngredients",
        "alternativeNames",
        "regionalOrigin",
        "regionalOriginEvidence",
        "estimatedPrepTime",
        "estimatedCookTime",
        "servings",
        "sourceLanguages",
        "cookVoiceSummary",
        "preparationSteps",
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
          evidenceStatus: evidenceEnum,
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
          "evidenceStatus",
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
          unit: { type: "string" },
          preparation: { type: "string" },
          source: sourceEnum,
          confidence: confidenceEnum,
          evidenceStatus: evidenceEnum,
          timestamp: { type: "string" },
          needsClarification: { type: "boolean" },
          clarificationNote: { type: "string" },
        },
        required: [
          "name",
          "spokenQuantity",
          "visualEstimate",
          "finalQuantity",
          "unit",
          "preparation",
          "source",
          "confidence",
          "evidenceStatus",
          "timestamp",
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
          heatEvidenceStatus: evidenceEnum,
          duration: { type: "string" },
          durationEvidenceStatus: evidenceEnum,
          technique: { type: "string" },
          visualIndicator: { type: "string" },
          source: sourceEnum,
          confidence: confidenceEnum,
          evidenceStatus: evidenceEnum,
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
          "heatEvidenceStatus",
          "duration",
          "durationEvidenceStatus",
          "technique",
          "visualIndicator",
          "source",
          "confidence",
          "evidenceStatus",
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
