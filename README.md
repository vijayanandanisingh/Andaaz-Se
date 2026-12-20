# Andaaz Se — AI Model & AI Agent Files Only

This archive intentionally contains **only** the self-contained AI model prompts, JSON schema, RAG culinary knowledge base, AI Recipe Agent loop, and their TypeScript type definitions.

**Excluded (not included in this archive):**
- Frontend UI (`src/components/`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`)
- Backend server (`server.ts`)
- Build/config files (`package.json`, `tsconfig.json`, `vite.config.ts`, `metadata.json`, `.env.example`)
- Browser/utility/demo files (`src/lib/mediaUtils.ts`, `src/lib/storage.ts`, `src/lib/exporters.ts`, `src/lib/samplePresets.ts`, `src/assets/images/*`)

## Included Files (5 source files)

1. `src/server/prompt.ts` (zero imports)
   - `ANDAAZ_SYSTEM_INSTRUCTION` — Multimodal audio/video reasoning, `OBSERVED` / `INFERRED` / `UNKNOWN` evidence rules, anti-overclassification (e.g., never calling incomplete spinach masala "Palak Paneer"), informal Indian measurement preservation, food safety rules, and verbatim Amazon Transcribe integration instructions.
   - `ANDAAZ_CLARIFY_INSTRUCTION` — Reconciliation prompt that updates only user-clarified fields while preserving unresolved uncertainties.
   - `ANDAAZ_RESPONSE_SCHEMA` — Strict JSON Schema passed to Gemini `response_format`.

2. `src/server/knowledgeBase.ts` (zero imports)
   - `INDIAN_CULINARY_KB` — 17 curated reference entries (traditional techniques, informal measurements, regional traditions, and home-cooking troubleshooting).
   - `searchCulinaryKnowledgeBase(query, limit)` — Synonym-expanding keyword retrieval helper.

3. `src/server/agent.ts`
   - `ANDAAZ_AGENT_SYSTEM_INSTRUCTION` — Strict Source Priority (1. uploaded video -> 2. extracted recipe -> 3. retrieved KB/archive -> 4. general culinary knowledge labeled explicitly).
   - `runRecipeAgent(ai, modelName, payload)` — Stateless multi-turn tool-calling loop (`get_active_recipe`, `retrieve_cooking_knowledge`, `search_archive`, `scale_recipe_quantities`, `build_shopping_list`, `create_cooking_timeline`, `propose_recipe_draft`).

4. `src/types/andaaz.ts` (zero imports)
   - Shared TypeScript interfaces for `AndaazAnalysisResult`, `EvidenceStatus`, `IngredientItem`, `RecipeStep`, `AVSyncEvent`, `AmazonTranscribePayload`, and `AnalysisMeta`.

5. `src/types/agent.ts`
   - Shared TypeScript interfaces for `AgentRequestPayload`, `AgentChatMessage`, `AgentToolTraceItem`, and interactive agent artifacts.

## Integrating with FastAPI (Person 2's Backend)
These files contain no Express or frontend code. Person 2's FastAPI backend can:
- Mirror/export `ANDAAZ_SYSTEM_INSTRUCTION`, `ANDAAZ_CLARIFY_INSTRUCTION`, and `ANDAAZ_RESPONSE_SCHEMA` directly as the system prompt and JSON schema for `gemini-helium` (using `google-genai` in Python).
- Expose `searchCulinaryKnowledgeBase` or port the 17 entries of `INDIAN_CULINARY_KB` into Python / a vector or keyword store for RAG.
- Run a dedicated transcription pass (`gemini-3.5-transcribe` or Amazon Transcribe with word-level timestamps and confidence scores) and pass the transcript alongside the video/frames.
- Implement the 7 tool definitions from `agent.ts` in FastAPI for the Recipe Agent endpoint.
