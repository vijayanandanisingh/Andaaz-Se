# Andaaz Se — AI Core & Agent Module

This bundle contains **only** the isolated AI intelligence, schema, RAG knowledge base, Amazon Transcribe adapter, runtime validator, and executable AI agent. It intentionally excludes the frontend (`App.tsx`, UI components) and any Express server so it integrates cleanly with Person 2's **FastAPI backend**.

> **Note on `agent.ts`:** Two files share the filename `agent.ts`:
> - `src/server/agent.ts` — **executable AI Recipe Agent** (`runRecipeAgent`, `AGENT_TOOLS`, async `executeAgentTool`, `buildDraftResult`).
> - `src/types/agent.ts` — **TypeScript interfaces only** (`AgentRequestPayload`, `AgentArtifact`, `AgentToolTraceItem`, etc.).

---

## Included Files

| File | Purpose |
|---|---|
| `src/server/prompt.ts` | `ANDAAZ_SYSTEM_INSTRUCTION` (including verbatim Amazon Transcribe instructions), `ANDAAZ_CLARIFY_INSTRUCTION`, and `ANDAAZ_RESPONSE_SCHEMA`. |
| `src/server/knowledgeBase.ts` | `INDIAN_CULINARY_KB` (17 verified entries) + `searchCulinaryKnowledgeBase()` RAG retrieval. |
| `src/server/transcribeFormatter.ts` | `formatAmazonTranscribeInput()` (word-level timestamps, confidence scores, `[LOW]` flags `< 0.70`, no 600-item truncation) + `requestFastApiTranscription()` FastAPI client adapter. |
| `src/server/recipePipeline.ts` | `extractStructuredRecipe()`, `reconcileRecipeClarifications()`, and `validateAnalysisResult()` (runtime schema validator + anti-hallucination guardrails for informal Indian cues & low-confidence words). |
| `src/server/agent.ts` | Executable multi-turn async AI agent integrating `prompt.ts`, `knowledgeBase.ts`, `transcribeFormatter.ts`, `recipePipeline.ts`, and `src/types/andaaz.ts`. |
| `src/types/andaaz.ts` | Shared recipe, evidence (`OBSERVED`/`INFERRED`/`UNKNOWN`), A/V sync, and `AmazonTranscribePayload` interfaces. |
| `src/types/agent.ts` | Agent request, response, artifact, and tool-trace interfaces. |
| `tests/test-transcript-to-recipe.ts` | Runnable unit + live end-to-end verification script (`AmazonTransribe` JSON → validated structured recipe). |

---

## Dependencies & Environment Variables

- **Runtime package:** `@google/genai` (used with `ai.interactions.create`, model `gemini-helium`).
- **Node version:** Node 20+ (uses built-in `fetch` and `node:assert`).
- **Dev runner for test:** `tsx` (or compile via `tsc`).

| Env Var | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | **Yes** | Gemini API key for multimodal recipe extraction & agent reasoning. |
| `FASTAPI_TRANSCRIBE_URL` | Optional | Full URL of Person 2's FastAPI transcription endpoint (e.g. `https://api.example.com/transcribe`). |
| `FASTAPI_BASE_URL` | Optional | Base URL fallback; appends `/transcribe` if `FASTAPI_TRANSCRIBE_URL` is unset. |
| `FASTAPI_API_KEY` | Optional | Sent as `Authorization: Bearer <token>` when calling FastAPI. |

AWS credentials are **never** hardcoded or required inside this AI module — S3 upload and Amazon Transcribe execution stay in Person 2's FastAPI backend.

---

## FastAPI ↔ AI Core API Contract

### 1. Transcription Endpoint (hosted by Person 2's FastAPI backend)
`POST <FASTAPI_TRANSCRIBE_URL>`

Request JSON:
```json
{
  "s3_uri": "s3://your-bucket/videos/demo.mp4",
  "media_ref": "optional-backend-media-token",
  "language_code": "hi-IN",
  "identify_multiple_languages": true
}
```

Response JSON (raw Amazon Transcribe output, or wrapped as `{ "transcription": { ... }, "job_name": "..." }`):
```json
{
  "jobName": "andaaz-job-001",
  "status": "COMPLETED",
  "results": {
    "language_code": "hi-IN",
    "transcripts": [{ "transcript": "..." }],
    "items": [
      {
        "start_time": "12.65",
        "end_time": "13.20",
        "type": "pronunciation",
        "alternatives": [{ "confidence": "0.42", "content": "dalchini" }]
      }
    ]
  }
}
```

If `FASTAPI_TRANSCRIBE_URL` / `FASTAPI_BASE_URL` is not set, `transcribe_with_fastapi_amazon` returns `{ "status": "not_configured" }` honestly — it never fakes a transcript.

### 2. Running the Agent Programmatically (no Express required)
```ts
import { GoogleGenAI } from "@google/genai";
import { runRecipeAgent } from "./src/server/agent.ts";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const response = await runRecipeAgent(ai, "gemini-helium", {
  message: "Convert this cooking transcript into a validated Andaaz Se recipe.",
  history: [],
  activeRecord: null,
  archive: [],
  thinkingMode: "medium",
  amazonTranscribe: transcribeJsonFromFastApi, // optional if s3Uri/mediaRef is passed
  frames: timestampedKeyframes,                // optional [{ timestamp: "00:12", mimeType: "image/jpeg", data: "..." }]
  audioLanguageHint: "Hinglish (Hindi + English)",
});
```

---

## Validation Guardrails (`validateAnalysisResult`)

1. Verifies all 9 required top-level recipe sections and non-empty `recipeInfo.dishName`.
2. Strips placeholder strings (`"N/A"`, `"Unknown"`, `"Pending clarification"`, etc.) from `alternativeNames`.
3. **Informal measurement protection:** If `spokenQuantity` uses informal Indian phrases (`"andaaz se"`, `"thoda sa"`, `"ek chutki"`, `"ek mutthi"`, `"zarurat ke hisaab se"`) and `finalQuantity` inserts unstated exact grams/mL, it reverts `finalQuantity` to the spoken phrase, sets `evidenceStatus: "UNKNOWN"`, and sets `needsClarification: true`.
4. **Low-confidence transcription protection:** Any ingredient matching an Amazon Transcribe word with `confidence < 0.70` has `transcriptionConfidence` recorded, `evidenceStatus` downgraded from `"OBSERVED"` to `"INFERRED"`, `confidence: "low"`, and `needsClarification: true`.
5. **Visual dispute sync:** Any ingredient referenced in an `avSyncTimeline` `"discrepancy"` entry is flagged `disputedWithVisual: true` and `needsClarification: true`.
6. **Accurate arithmetic:** Recomputes all `overallSummary` counts directly from the validated arrays.

---

## Running the Test Script

```bash
export GEMINI_API_KEY="your-key"
npx tsx tests/test-transcript-to-recipe.ts
```
