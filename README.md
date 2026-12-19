# Andaaz Se — AI Core, Types, Utilities & Assets Bundle

This archive contains every project file **except** the frontend UI (`index.html`, `src/main.tsx`, `src/index.css`, `src/App.tsx`, `src/components/*`) and the backend server (`server.ts`).

## Included Files

### 1. AI Model, Prompts, Schema & Agent Logic
- `src/server/prompt.ts` — Core Andaaz Se system instruction, clarification reconciliation prompt, and strict JSON response schema (`ANDAAZ_RESPONSE_SCHEMA`).
- `src/server/agent.ts` — AI Recipe Agent system prompt, 6 tool definitions (active recipe, archive search, scaling, shopping list, timeline, recipe draft), and the multi-turn tool-calling runner (`runRecipeAgent`).

### 2. Shared TypeScript Contracts
- `src/types/andaaz.ts` — Types for multimodal analysis input/output, audio/visual sync timeline, ingredients, steps, cultural preservation, uncertainty report, and saved records.
- `src/types/agent.ts` — Types for Recipe Agent chat messages, tool traces, and structured artifact cards.

### 3. Media Processing & Helper Utilities
- `src/lib/mediaUtils.ts` — Browser-side adaptive scene-change video keyframe extractor and 16 kHz mono WAV audio extractor from video files.
- `src/lib/samplePresets.ts` — 3 sample Hinglish/regional cooking demonstrations for testing.
- `src/lib/exporters.ts` — Markdown recipe monograph exporter and download helper.
- `src/lib/storage.ts` — `localStorage` persistence helper for the heirloom archive.

### 4. Editorial Image Assets
- `src/assets/images/hero_kitchen_hands_1797651501670.jpg`
- `src/assets/images/sample_tadka_dal_1797651502290.jpg`
- `src/assets/images/sample_poha_kadhai_1797651501931.jpg`
- `src/assets/images/sample_pickle_spices_1797651502768.jpg`

### 5. Config & Environment Template
- `.env.example`
- `metadata.json`
- `package.json`
- `tsconfig.json`
- `vite.config.ts`

## Note
Set `GEMINI_API_KEY` server-side before calling `ai.interactions.create` with model `gemini-helium`.
