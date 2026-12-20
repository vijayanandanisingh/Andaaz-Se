# Andaaz Se — AI Core & Shared Package (Updated, No Frontend UI / No Express Server)

This archive contains the latest updated Andaaz Se AI intelligence, prompts, schemas, RAG culinary knowledge base, Recipe Agent tool loop, shared TypeScript types, media preprocessing helpers, exporters, sample presets, editorial image assets, and project configuration files for updating your Git repository.

Intentionally excluded:
- Frontend UI: `src/App.tsx`, `src/main.tsx`, `src/index.css`, `index.html`, `src/components/*`
- Express backend server: `server.ts`

## Included Files (Updated)

### AI Intelligence, RAG & Agent
- `src/server/prompt.ts` — Updated `ANDAAZ_SYSTEM_INSTRUCTION`, `ANDAAZ_CLARIFY_INSTRUCTION`, and `ANDAAZ_RESPONSE_SCHEMA` with:
  - `OBSERVED` / `INFERRED` / `UNKNOWN` evidence statuses
  - Part C anti-overclassification rules (prevents labeling incomplete ingredient lists as canonical dishes like *Palak Paneer* without paneer)
  - New required `recipeInfo` fields: `dishNameEvidence`, `dishNameBasis`, `isPartialDemonstration`, `missingSignatureIngredients`
  - Part E spoken transcript fidelity rules (never drop speech when audio/transcript exists; return `[]` when silent; ban placeholder strings in `alternativeNames`)
- `src/server/knowledgeBase.ts` — Curated `INDIAN_CULINARY_KB` (techniques, informal measurements, regional traditions, home-cooking troubleshooting) with synonym-expanding `searchCulinaryKnowledgeBase(query, limit)`
- `src/server/agent.ts` — Stateless multi-turn Recipe Agent (`runRecipeAgent`) with strict Source Priority (1–4) and `retrieve_cooking_knowledge` RAG tool

### Shared Types & Helpers
- `src/types/andaaz.ts` — Updated with `dishNameEvidence`, `dishNameBasis`, `isPartialDemonstration`, `missingSignatureIngredients`, and honest `AnalysisMeta` audio fields (`hasVideo`, `hasAudio`, `audioSource`, `audioStreamDetected`, `audioTranscribed`, `audioWarning`, `rawTranscript`)
- `src/types/agent.ts` — Recipe Agent request, message, tool trace, and artifact interfaces
- `src/lib/mediaUtils.ts` — Updated with `extractAudioFromVideoDetailed()` (honest `ready` / `no_audio` / `decode_failed` reporting instead of silently returning `null`) and `extractAudioFromVideoViaServer()` (fallback calling `POST /api/extract-audio`)
- `src/lib/exporters.ts` — Markdown export + canonical Part F JSON export (`formatRecipeAsCanonicalJson`)
- `src/lib/samplePresets.ts` — Sample cooking demonstrations
- `src/lib/storage.ts` — Local archive persistence helpers

### Assets & Config
- `src/assets/images/*` — Bundled editorial cooking photography
- `.env.example`, `metadata.json`, `package.json`, `tsconfig.json`, `vite.config.ts`

## Backend Developer Integration Note (since `server.ts` is excluded)
To match the updated `src/lib/mediaUtils.ts`, `src/types/andaaz.ts`, and `src/server/prompt.ts` contracts in your separate backend:
1. Normalize `video/quicktime` (`.mov`) to `video/mov` before sending inline video to `ai.interactions.create`.
2. Probe and extract video audio server-side with `ffprobe` / `ffmpeg` (16 kHz mono WAV), run a verbatim transcription pass with `gemini-3.5-transcribe` (`apiVersion: "v1beta"`), and inject the verified transcript into `gemini-helium`.
3. Expose `POST /api/extract-audio` accepting raw binary video (`video/*`) for large videos where browser `AudioContext.decodeAudioData()` fails.
4. Return the new `AnalysisMeta` audio verification fields (`hasVideo`, `hasAudio`, `audioSource`, `audioStreamDetected`, `audioTranscribed`, `audioWarning`, `rawTranscript`).
