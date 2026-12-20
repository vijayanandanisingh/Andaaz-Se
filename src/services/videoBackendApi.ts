import { searchCulinaryKnowledgeBase } from "../../knowledgeBase";

/**
 * Frontend client for Person 2's deployed FastAPI backend ("Andaaz Se Pipeline").
 *
 * Verified live OpenAPI endpoints:
 *   - POST /upload                          (multipart/form-data, field: "file")
 *   - POST /process/{job_id}                (query: frame_count=8, transcribe=true)
 *   - POST /transcribe-local/{job_id}       (exists on backend; unused here)
 *   - GET  /result/{job_id}                 (returns processed job result)
 *   - GET  /frames/{job_id}/{filename}      (returns extracted frame image)
 *
 * IMPORTANT:
 * - OpenAPI declares empty `{}` response schemas for HTTP 200 responses.
 *   Therefore this module parses responses defensively with runtime checks
 *   instead of assuming undocumented fields exist.
 * - Amazon Transcribe (`POST /transcribe`) and Gemini (`recipePipeline.ts`)
 *   are NOT exposed by the deployed FastAPI backend and are NOT called here.
 * - Pure culinary reference lookup from `knowledgeBase.ts` and informal
 *   Indian measurement cue detection from Patch 7 are reused locally without
 *   inventing exact quantities or attributing reference notes to the cook.
 */

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL?.trim() || "https://andaaz-backend.onrender.com"
).replace(/\/+$/, "");

export const BACKEND_PROCESSING_STAGES = [
  "Uploading cooking video to backend",
  "Processing audio & extracting video frames",
  "Retrieving processed result",
  "Aligning extracted frames & transcript",
  "Preparing editable recipe draft",
];

export const DEFAULT_FRAME_COUNT = 8;

const UPLOAD_TIMEOUT_MS = 90_000;
const PROCESS_TIMEOUT_MS = 180_000;
const RESULT_TIMEOUT_MS = 30_000;
const RESULT_POLL_INTERVAL_MS = 2_500;
const RESULT_MAX_POLL_ATTEMPTS = 8;

// Reused from Patch 7 (recipePipeline.ts) to flag vague Indian quantities honestly
// without converting them into invented grams/mL.
const INFORMAL_MEASURE_PATTERNS: RegExp[] = [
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

export type BackendErrorKind = "cors_or_network" | "timeout" | "http" | "schema" | "aborted";

export class VideoBackendError extends Error {
  readonly kind: BackendErrorKind;
  readonly status?: number;
  readonly stage: string;

  constructor(message: string, kind: BackendErrorKind, stage: string, status?: number) {
    super(message);
    this.name = "VideoBackendError";
    this.kind = kind;
    this.stage = stage;
    this.status = status;
  }
}

export interface BackendFrameItem {
  filename: string;
  url: string;
  timestampSec: number | null;
}

export interface BackendStepOutput {
  id: string;
  stepNumber: number;
  timestampSec: number;
  timestampLabel: string;
  originalCue: string;
  instruction: string;
  amount: string;
  amountType: "estimated" | "confirmed";
  techniqueNotes: string;
  frameUrl: string;
  frameLabel: string;
}

export interface BackendDraftOutput {
  id: string;
  jobId: string;
  title: string;
  sourceType: "video";
  sourceLabel: string;
  videoUrl: string;
  youtubeEmbedUrl: string;
  finalDishPhotoUrl: string;
  prepNote: string;
  rawTranscript: string;
  isSimulated: false;
  updatedAt: string;
  steps: BackendStepOutput[];
}

export interface RunVideoPipelineOptions {
  diaryTitle?: string;
  dishPhotoUrl?: string;
  videoObjectUrl: string;
  fallbackCoverUrl: string;
  frameCount?: number;
  transcribe?: boolean;
  signal?: AbortSignal;
  onStageChange?: (stageIndex: number) => void;
  onJobCreated?: (jobId: string) => void;
}

// ---------------------------------------------------------------------------
// Runtime Type Guards & Formatters (strict TS, no `any`)
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(obj: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return "";
}

function readNumber(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (typeof val === "string" && val.trim()) {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
      const mmss = val.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
      if (mmss) {
        if (mmss[3] !== undefined) {
          return Number(mmss[1]) * 3600 + Number(mmss[2]) * 60 + Number(mmss[3]);
        }
        return Number(mmss[1]) * 60 + Number(mmss[2]);
      }
    }
  }
  return null;
}

function formatSecondsMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function hasInformalCue(text: string): boolean {
  return INFORMAL_MEASURE_PATTERNS.some((re) => re.test(text));
}

function buildKbReferenceNote(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  const matches = searchCulinaryKnowledgeBase(trimmed, 1);
  if (matches.length === 0) return "";
  const top = matches[0];
  return `Reference note (${top.title}): ${top.summary}`;
}

function extractFilename(raw: string): string {
  const cleaned = raw.trim().replace(/\\/g, "/");
  const withoutQuery = cleaned.split("?")[0] ?? cleaned;
  const parts = withoutQuery.split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function parseFastApiErrorDetail(bodyText: string): string {
  const trimmed = bodyText.trim();
  if (!trimmed) return "";
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isRecord(parsed) && typeof parsed.detail === "string") {
      return parsed.detail;
    }
    if (isRecord(parsed) && Array.isArray(parsed.detail)) {
      const first = parsed.detail[0];
      if (isRecord(first) && typeof first.msg === "string") {
        return first.msg;
      }
    }
  } catch {
    // Non-JSON response body
  }
  return trimmed.slice(0, 260);
}

// ---------------------------------------------------------------------------
// Timeout + Abort Fetch Wrapper
// ---------------------------------------------------------------------------

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  stage: string,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      throw new VideoBackendError("Video processing was cancelled.", "aborted", stage);
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    return res;
  } catch (err) {
    if (externalSignal?.aborted) {
      throw new VideoBackendError("Video processing was cancelled.", "aborted", stage);
    }
    if (timedOut || (err instanceof Error && err.name === "AbortError")) {
      throw new VideoBackendError(
        `Request timed out during ${stage} after ${Math.round(timeoutMs / 1000)}s. The backend may still be waking up on Render or processing a large video.`,
        "timeout",
        stage
      );
    }
    const detail = err instanceof Error ? err.message : String(err);
    throw new VideoBackendError(
      `Could not reach the backend during ${stage} (${detail}). Check that ${API_BASE_URL} is online and allows browser CORS requests from ${window.location.origin}.`,
      "cors_or_network",
      stage
    );
  } finally {
    window.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

async function readJsonOrThrow(res: Response, stage: string): Promise<unknown> {
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    const detail = parseFastApiErrorDetail(errText);
    throw new VideoBackendError(
      `Backend returned HTTP ${res.status} during ${stage}${detail ? `: ${detail}` : ""}`,
      "http",
      stage,
      res.status
    );
  }
  try {
    return (await res.json()) as unknown;
  } catch {
    throw new VideoBackendError(
      `Backend returned an invalid JSON response during ${stage}.`,
      "schema",
      stage,
      res.status
    );
  }
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new VideoBackendError("Video processing was cancelled.", "aborted", "result polling"));
      return;
    }
    const timer = window.setTimeout(() => {
      cleanup();
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      cleanup();
      reject(new VideoBackendError("Video processing was cancelled.", "aborted", "result polling"));
    };
    const cleanup = () => {
      if (signal) signal.removeEventListener("abort", onAbort);
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
  });
}

// ---------------------------------------------------------------------------
// Backend Endpoint Calls (exact OpenAPI paths & params)
// ---------------------------------------------------------------------------

export function buildFrameUrl(jobId: string, filenameOrPath: string): string {
  const trimmed = filenameOrPath.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/frames/")) return `${API_BASE_URL}${trimmed}`;
  const cleanName = extractFilename(trimmed);
  return `${API_BASE_URL}/frames/${encodeURIComponent(jobId)}/${encodeURIComponent(cleanName)}`;
}

export async function uploadCookingVideo(
  file: File,
  signal?: AbortSignal
): Promise<{ jobId: string; raw: unknown }> {
  const formData = new FormData();
  formData.append("file", file, file.name);

  const res = await fetchWithTimeout(
    `${API_BASE_URL}/upload`,
    { method: "POST", body: formData },
    UPLOAD_TIMEOUT_MS,
    "video upload",
    signal
  );

  const data = await readJsonOrThrow(res, "video upload");
  const record = isRecord(data) ? data : null;
  const nested = record && isRecord(record.data) ? record.data : null;
  const jobId =
    (record ? readString(record, ["job_id", "jobId", "id"]) : "") ||
    (nested ? readString(nested, ["job_id", "jobId", "id"]) : "");

  if (!jobId) {
    const keys = record ? Object.keys(record).join(", ") || "(empty object)" : typeof data;
    throw new VideoBackendError(
      `POST /upload succeeded, but no job_id was found in the response (received: ${keys}).`,
      "schema",
      "video upload"
    );
  }

  return { jobId, raw: data };
}

export async function processUploadedVideo(
  jobId: string,
  options?: { frameCount?: number; transcribe?: boolean },
  signal?: AbortSignal
): Promise<unknown> {
  const frameCount = options?.frameCount ?? DEFAULT_FRAME_COUNT;
  const transcribe = options?.transcribe ?? true;
  const params = new URLSearchParams({
    frame_count: String(frameCount),
    transcribe: String(transcribe),
  });

  const res = await fetchWithTimeout(
    `${API_BASE_URL}/process/${encodeURIComponent(jobId)}?${params.toString()}`,
    { method: "POST" },
    PROCESS_TIMEOUT_MS,
    "video processing",
    signal
  );

  return readJsonOrThrow(res, "video processing");
}

function isResultStillPending(payload: unknown): boolean {
  if (!isRecord(payload)) return false;
  const status = readString(payload, ["status", "state"]).toLowerCase();
  return status === "queued" || status === "processing" || status === "in_progress" || status === "pending";
}

function getResultFailureMessage(payload: unknown): string {
  if (!isRecord(payload)) return "";
  const status = readString(payload, ["status", "state"]).toLowerCase();
  if (status !== "failed" && status !== "error") return "";
  return (
    readString(payload, ["error", "detail", "message", "reason"]) ||
    `Backend reported job status "${status}".`
  );
}

function describeObjectShape(payload: unknown): string {
  if (!isRecord(payload)) return typeof payload;
  const keys = Object.keys(payload);
  return keys.length > 0 ? keys.join(", ") : "(empty object)";
}

export async function fetchProcessingResult(
  jobId: string,
  signal?: AbortSignal
): Promise<unknown> {
  const url = `${API_BASE_URL}/result/${encodeURIComponent(jobId)}`;

  for (let attempt = 0; attempt < RESULT_MAX_POLL_ATTEMPTS; attempt++) {
    const res = await fetchWithTimeout(
      url,
      { method: "GET" },
      RESULT_TIMEOUT_MS,
      "result retrieval",
      signal
    );

    if (res.status === 404 && attempt < RESULT_MAX_POLL_ATTEMPTS - 1) {
      await delay(RESULT_POLL_INTERVAL_MS, signal);
      continue;
    }

    const data = await readJsonOrThrow(res, "result retrieval");
    const failure = getResultFailureMessage(data);
    if (failure) {
      throw new VideoBackendError(failure, "http", "result retrieval");
    }
    if (isResultStillPending(data) && attempt < RESULT_MAX_POLL_ATTEMPTS - 1) {
      await delay(RESULT_POLL_INTERVAL_MS, signal);
      continue;
    }

    return data;
  }

  throw new VideoBackendError(
    "The backend did not finish producing a result in time. Please try again shortly.",
    "timeout",
    "result retrieval"
  );
}

// ---------------------------------------------------------------------------
// Defensive Response Mapper (OpenAPI 200 schemas are empty `{}`)
// ---------------------------------------------------------------------------

function extractFrames(jobId: string, obj: Record<string, unknown>): BackendFrameItem[] {
  const candidates = [obj.frames, obj.keyframes, obj.extracted_frames, obj.images];
  const rawList = candidates.find((c): c is unknown[] => Array.isArray(c)) ?? [];

  const parsed: BackendFrameItem[] = [];
  rawList.forEach((item, idx) => {
    if (typeof item === "string" && item.trim()) {
      const filename = extractFilename(item);
      if (!filename) return;
      parsed.push({
        filename,
        url: buildFrameUrl(jobId, item),
        timestampSec: null,
      });
      return;
    }
    if (!isRecord(item)) return;
    const rawRef = readString(item, ["filename", "file", "name", "frame", "url", "path", "image_url"]);
    if (!rawRef) return;
    const filename = extractFilename(rawRef) || `frame_${idx + 1}.jpg`;
    const ts = readNumber(item, ["timestamp_sec", "timestampSec", "timestamp", "time_sec", "time", "sec", "start", "start_time"]);
    parsed.push({
      filename,
      url: buildFrameUrl(jobId, rawRef),
      timestampSec: ts,
    });
  });

  return parsed;
}

function extractTranscriptInfo(obj: Record<string, unknown>): {
  rawTranscript: string;
  segments: Array<{ text: string; timestampSec: number }>;
} {
  const rawSegments: Array<{ text: string; timestampSec: number }> = [];

  const nestedTranscript = isRecord(obj.transcript) ? obj.transcript : null;
  const nestedTranscription = isRecord(obj.transcription) ? obj.transcription : null;

  const segCandidates = [
    obj.segments,
    obj.transcript_segments,
    obj.audio_segments,
    nestedTranscript?.segments,
    nestedTranscription?.segments,
  ];
  const foundSegs = segCandidates.find((c): c is unknown[] => Array.isArray(c)) ?? [];

  foundSegs.forEach((seg, idx) => {
    if (!isRecord(seg)) return;
    const text = readString(seg, ["text", "transcript", "content", "speakerQuote", "spoken_text"]);
    if (!text) return;
    const ts =
      readNumber(seg, ["start", "start_time", "timestamp_sec", "timestampSec", "timestamp", "time", "sec"]) ??
      idx * 10;
    rawSegments.push({ text, timestampSec: Math.max(0, Math.floor(ts)) });
  });

  let rawTranscript = readString(obj, ["raw_transcript", "rawTranscript", "full_transcript", "transcript_text"]);
  if (!rawTranscript && typeof obj.transcript === "string") rawTranscript = obj.transcript.trim();
  if (!rawTranscript && typeof obj.transcription === "string") rawTranscript = obj.transcription.trim();
  if (!rawTranscript && typeof obj.text === "string") rawTranscript = obj.text.trim();
  if (!rawTranscript && nestedTranscript) {
    rawTranscript = readString(nestedTranscript, ["text", "full_transcript", "raw_transcript"]);
  }
  if (!rawTranscript && nestedTranscription) {
    rawTranscript = readString(nestedTranscription, ["text", "full_transcript", "raw_transcript"]);
  }
  if (!rawTranscript && rawSegments.length > 0) {
    rawTranscript = rawSegments.map((s) => s.text).join(" ");
  }

  return { rawTranscript, segments: rawSegments };
}

function findClosestFrame(
  frames: BackendFrameItem[],
  timestampSec: number,
  fallbackIndex: number
): BackendFrameItem | undefined {
  if (frames.length === 0) return undefined;
  const withTs = frames.filter((f) => f.timestampSec !== null);
  if (withTs.length > 0) {
    let best = withTs[0];
    let bestDiff = Math.abs((best.timestampSec ?? 0) - timestampSec);
    for (const f of withTs) {
      const diff = Math.abs((f.timestampSec ?? 0) - timestampSec);
      if (diff < bestDiff) {
        best = f;
        bestDiff = diff;
      }
    }
    return best;
  }
  return frames[Math.min(fallbackIndex, frames.length - 1)];
}

export function mapBackendResultToDraft(
  jobId: string,
  payload: unknown,
  fileName: string,
  options: Pick<RunVideoPipelineOptions, "diaryTitle" | "dishPhotoUrl" | "videoObjectUrl" | "fallbackCoverUrl">
): BackendDraftOutput {
  const root = isRecord(payload) ? payload : {};
  const resultObj = isRecord(root.result)
    ? root.result
    : isRecord(root.data)
      ? root.data
      : root;

  const frames = extractFrames(jobId, resultObj);
  const { rawTranscript, segments } = extractTranscriptInfo(resultObj);
  const durationSec = readNumber(resultObj, ["duration_sec", "durationSec", "duration"]);

  const explicitTitle =
    readString(resultObj, ["title", "dish_name", "dishName"]) ||
    (isRecord(resultObj.recipeInfo) ? readString(resultObj.recipeInfo, ["dishName"]) : "");

  const cleanFileName = fileName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
  const title =
    explicitTitle ||
    (cleanFileName ? `Uploaded Recipe — ${cleanFileName}` : `Video Recipe (${options.diaryTitle || "Family Diary"})`);

  const steps: BackendStepOutput[] = [];

  // Case 1: Backend returns structured steps directly
  const rawSteps = Array.isArray(resultObj.steps) ? resultObj.steps : [];
  if (rawSteps.length > 0) {
    rawSteps.forEach((st, idx) => {
      if (!isRecord(st)) return;
      const instruction = readString(st, ["instruction", "text", "description", "action"]);
      const originalCue = readString(st, ["originalCue", "original_cue", "spoken_cue", "quote"]) || instruction;
      const ts =
        readNumber(st, ["timestampSec", "timestamp_sec", "timestamp", "start", "start_time"]) ??
        idx * 15;
      const safeTs = Math.max(0, Math.floor(ts));
      const amount = readString(st, ["amount", "quantity", "finalQuantity"]);
      const rawAmountType = readString(st, ["amountType", "amount_type"]).toLowerCase();
      const amountType: "estimated" | "confirmed" =
        rawAmountType === "confirmed" ? "confirmed" : "estimated";

      const rawFrameRef = readString(st, ["frameUrl", "frame_url", "frame", "filename", "image"]);
      const matchedFrame = rawFrameRef
        ? { url: buildFrameUrl(jobId, rawFrameRef), filename: extractFilename(rawFrameRef) }
        : findClosestFrame(frames, safeTs, idx);

      const baseNote = readString(st, ["techniqueNotes", "technique_notes", "technique", "note"]);
      const kbNote = buildKbReferenceNote(`${instruction} ${originalCue}`);
      const techniqueNotes = [baseNote, kbNote].filter(Boolean).join(" • ");

      steps.push({
        id: `backend-${jobId}-s${idx + 1}`,
        stepNumber: idx + 1,
        timestampSec: safeTs,
        timestampLabel: formatSecondsMmSs(safeTs),
        originalCue,
        instruction: instruction || `Review video moment at ${formatSecondsMmSs(safeTs)}`,
        amount: amount || (hasInformalCue(`${instruction} ${originalCue}`) ? "Estimated: confirm exact amount" : ""),
        amountType,
        techniqueNotes,
        frameUrl: matchedFrame?.url ?? "",
        frameLabel: matchedFrame ? `Extracted Frame (${matchedFrame.filename})` : "",
      });
    });
  } else if (segments.length > 0) {
    // Case 2: Backend returns transcript segments + extracted frames (no structured AI steps yet)
    segments.forEach((seg, idx) => {
      const matchedFrame = findClosestFrame(frames, seg.timestampSec, idx);
      const isVague = hasInformalCue(seg.text);
      const kbNote = buildKbReferenceNote(seg.text);
      steps.push({
        id: `backend-${jobId}-seg${idx + 1}`,
        stepNumber: idx + 1,
        timestampSec: seg.timestampSec,
        timestampLabel: formatSecondsMmSs(seg.timestampSec),
        originalCue: seg.text,
        instruction: seg.text,
        amount: isVague ? "Estimated: informal cue detected — confirm amount" : "",
        amountType: "estimated",
        techniqueNotes: kbNote,
        frameUrl: matchedFrame?.url ?? "",
        frameLabel: matchedFrame ? `Extracted Frame (${matchedFrame.filename})` : "",
      });
    });
  } else if (frames.length > 0) {
    // Case 3: Backend returned extracted frames without timed transcript segments
    frames.forEach((frame, idx) => {
      const approxTs =
        frame.timestampSec !== null
          ? Math.max(0, Math.floor(frame.timestampSec))
          : durationSec && frames.length > 1
            ? Math.floor((durationSec * idx) / (frames.length - 1))
            : idx * 10;

      steps.push({
        id: `backend-${jobId}-f${idx + 1}`,
        stepNumber: idx + 1,
        timestampSec: approxTs,
        timestampLabel: formatSecondsMmSs(approxTs),
        originalCue: idx === 0 && rawTranscript ? rawTranscript : "",
        instruction: `Review extracted frame #${idx + 1} and add the cooking instruction.`,
        amount: "",
        amountType: "estimated",
        techniqueNotes: "",
        frameUrl: frame.url,
        frameLabel: `Extracted Frame (${frame.filename})`,
      });
    });
  } else if (rawTranscript) {
    // Case 4: Transcript text only (no frames)
    const isVague = hasInformalCue(rawTranscript);
    steps.push({
      id: `backend-${jobId}-t1`,
      stepNumber: 1,
      timestampSec: 0,
      timestampLabel: "00:00",
      originalCue: rawTranscript,
      instruction: rawTranscript,
      amount: isVague ? "Estimated: informal cue detected — confirm amount" : "",
      amountType: "estimated",
      techniqueNotes: buildKbReferenceNote(rawTranscript),
      frameUrl: "",
      frameLabel: "",
    });
  }

  const prepParts = [`Backend job ${jobId.slice(0, 8)}`];
  if (frames.length > 0) prepParts.push(`${frames.length} extracted frame${frames.length === 1 ? "" : "s"}`);
  if (!rawTranscript) prepParts.push("No transcript returned");

  return {
    id: `rec-${jobId}`,
    jobId,
    title,
    sourceType: "video",
    sourceLabel: `${fileName} (FastAPI job: ${jobId})`,
    videoUrl: options.videoObjectUrl,
    youtubeEmbedUrl: "",
    finalDishPhotoUrl: options.dishPhotoUrl || options.fallbackCoverUrl,
    prepNote: prepParts.join(" • "),
    rawTranscript,
    isSimulated: false,
    updatedAt: "Just now",
    steps,
  };
}

// ---------------------------------------------------------------------------
// Full Video Pipeline Orchestrator: /upload -> /process -> /result -> /frames
// ---------------------------------------------------------------------------

export async function runVideoPipeline(
  file: File,
  options: RunVideoPipelineOptions
): Promise<BackendDraftOutput> {
  const { signal, onStageChange, onJobCreated } = options;

  onStageChange?.(0);
  const { jobId } = await uploadCookingVideo(file, signal);
  onJobCreated?.(jobId);

  onStageChange?.(1);
  const processPayload = await processUploadedVideo(
    jobId,
    {
      frameCount: options.frameCount ?? DEFAULT_FRAME_COUNT,
      transcribe: options.transcribe ?? true,
    },
    signal
  );

  onStageChange?.(2);
  let resultPayload: unknown = null;
  let resultFetchError: unknown = null;
  try {
    resultPayload = await fetchProcessingResult(jobId, signal);
  } catch (err) {
    if (err instanceof VideoBackendError && err.kind === "aborted") {
      throw err;
    }
    resultFetchError = err;
  }

  onStageChange?.(3);
  const primaryPayload = resultPayload ?? processPayload;
  let draft = mapBackendResultToDraft(jobId, primaryPayload, file.name, options);

  // If /result returned an envelope without usable content, try the /process payload before failing.
  if (
    draft.steps.length === 0 &&
    !draft.rawTranscript &&
    resultPayload !== null &&
    processPayload !== null
  ) {
    const fromProcess = mapBackendResultToDraft(jobId, processPayload, file.name, options);
    if (fromProcess.steps.length > 0 || fromProcess.rawTranscript) {
      draft = fromProcess;
    }
  }

  if (draft.steps.length === 0 && !draft.rawTranscript) {
    if (resultFetchError instanceof VideoBackendError) {
      throw resultFetchError;
    }
    throw new VideoBackendError(
      `Backend job ${jobId} finished, but no steps, frames, or transcript were found in the response. /result keys: ${describeObjectShape(resultPayload)}; /process keys: ${describeObjectShape(processPayload)}.`,
      "schema",
      "result mapping"
    );
  }

  onStageChange?.(4);
  return draft;
}
