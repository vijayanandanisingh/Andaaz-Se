import type { AmazonTranscribePayload } from "../types/andaaz.ts";

export interface LowConfidenceTerm {
  word: string;
  timestamp: string;
  startTimeSec: number | null;
  endTimeSec: number | null;
  confidence: number;
}

export interface FormattedAmazonTranscribe {
  formattedBlock: string;
  plainTranscript: string;
  languageCode: string;
  jobName?: string;
  wordCount: number;
  lowConfidenceCount: number;
  lowConfidenceTerms: LowConfidenceTerm[];
  truncated: boolean;
}

export interface FastApiTranscribeRequest {
  s3Uri?: string;
  mediaRef?: string;
  languageCode?: string;
  identifyMultipleLanguages?: boolean;
}

export interface FastApiTranscribeResponse {
  status: "ok" | "not_configured" | "error";
  payload?: AmazonTranscribePayload;
  jobName?: string;
  error?: string;
}

export const LOW_CONFIDENCE_THRESHOLD = 0.7;

export function formatSecondsMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

/**
 * Formats an Amazon Transcribe JSON output into a grounded prompt block with
 * word-level timestamps, confidence scores, speaker labels (if present), and
 * explicit [LOW] flags for terms below LOW_CONFIDENCE_THRESHOLD (0.70).
 */
export function formatAmazonTranscribeInput(
  payload: AmazonTranscribePayload | null | undefined,
  options?: { maxItems?: number; lowConfidenceThreshold?: number }
): FormattedAmazonTranscribe | null {
  if (!payload || typeof payload !== "object" || !payload.results) return null;

  const maxItems = options?.maxItems ?? 5000;
  const threshold = options?.lowConfidenceThreshold ?? LOW_CONFIDENCE_THRESHOLD;
  const items = Array.isArray(payload.results.items) ? payload.results.items : [];
  const truncated = items.length > maxItems;

  const fullFromTranscripts = Array.isArray(payload.results.transcripts)
    ? payload.results.transcripts
        .map((t) => (typeof t?.transcript === "string" ? t.transcript.trim() : ""))
        .filter(Boolean)
        .join(" ")
    : "";

  const detectedLang =
    payload.results.language_code ||
    (Array.isArray(payload.results.language_identification) &&
    payload.results.language_identification[0]?.code
      ? String(payload.results.language_identification[0].code)
      : "");

  const wordLines: string[] = [];
  const reconstructedTokens: string[] = [];
  const lowConfidenceTerms: LowConfidenceTerm[] = [];
  let wordCount = 0;

  for (const item of items.slice(0, maxItems)) {
    const alt = Array.isArray(item?.alternatives) ? item.alternatives[0] : undefined;
    const content = typeof alt?.content === "string" ? alt.content.trim() : "";
    if (!content) continue;

    if (item.type === "punctuation") {
      if (reconstructedTokens.length > 0) {
        reconstructedTokens[reconstructedTokens.length - 1] += content;
      }
      continue;
    }

    reconstructedTokens.push(content);
    wordCount++;

    const startNum = Number(item.start_time);
    const endNum = Number(item.end_time);
    const confNum = Number(alt?.confidence);
    const hasStart = Number.isFinite(startNum);
    const hasEnd = Number.isFinite(endNum);
    const hasConf = Number.isFinite(confNum);
    const isLow = hasConf && confNum < threshold;

    const mmss = hasStart ? formatSecondsMmSs(startNum) : "00:00";
    const tsLabel = hasStart
      ? `${mmss} (${startNum.toFixed(2)}s${hasEnd ? `–${endNum.toFixed(2)}s` : ""})`
      : "time:unknown";
    const confLabel = hasConf
      ? `conf:${confNum.toFixed(2)}${isLow ? " [LOW]" : ""}`
      : "conf:unknown";
    const speaker = item.speaker_label ? ` | ${item.speaker_label}` : "";

    if (isLow) {
      lowConfidenceTerms.push({
        word: content,
        timestamp: mmss,
        startTimeSec: hasStart ? startNum : null,
        endTimeSec: hasEnd ? endNum : null,
        confidence: confNum,
      });
    }

    wordLines.push(`- ${tsLabel}${speaker} | ${confLabel} | "${content}"`);
  }

  const plainTranscript = fullFromTranscripts || reconstructedTokens.join(" ").trim();
  if (!plainTranscript && wordLines.length === 0) return null;

  const langLine = detectedLang
    ? `Language code reported by Amazon Transcribe: ${detectedLang}\n`
    : "";
  const jobLine = payload.jobName ? `Job name: ${payload.jobName}\n` : "";
  const truncationLine = truncated
    ? `Note: Word-level listing truncated at ${maxItems} items (full transcript text preserved above).\n`
    : "";

  const lowSummary =
    lowConfidenceTerms.length > 0
      ? `Low-confidence words requiring extra visual verification / needsClarification if unconfirmed: ${lowConfidenceTerms
          .map((t) => `"${t.word}" (${t.timestamp}, conf ${t.confidence.toFixed(2)})`)
          .join(", ")}\n`
      : "";

  const formattedBlock =
    `[AMAZON TRANSCRIBE OUTPUT — WORD-LEVEL TIMESTAMPS & CONFIDENCE SCORES]\n` +
    jobLine +
    langLine +
    `Full transcript: """${plainTranscript}"""\n` +
    truncationLine +
    (wordLines.length > 0
      ? `Word-level timing & confidence (${wordCount} word(s), ${lowConfidenceTerms.length} flagged [LOW] < ${threshold.toFixed(2)}):\n${wordLines.join("\n")}\n`
      : "") +
    lowSummary +
    `Correlate each timestamped spoken instruction with visual cooking events, distinguish transcription confidence from factual certainty, and flag low-confidence or inconsistent terms explicitly.\n`;

  return {
    formattedBlock,
    plainTranscript,
    languageCode: detectedLang,
    jobName: payload.jobName,
    wordCount,
    lowConfidenceCount: lowConfidenceTerms.length,
    lowConfidenceTerms,
    truncated,
  };
}

/**
 * Resolves the configured FastAPI transcription endpoint (Person 2's backend).
 * Never hardcodes AWS credentials or fakes a transcription response.
 */
export function resolveFastApiTranscribeUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = (env.FASTAPI_TRANSCRIBE_URL || "").trim();
  if (explicit) return explicit;
  const base = (env.FASTAPI_BASE_URL || "").trim().replace(/\/+$/, "");
  if (base) return `${base}/transcribe`;
  return null;
}

/**
 * Calls Person 2's FastAPI backend to trigger S3 upload + Amazon Transcribe.
 * Expected JSON contract:
 *   POST <FASTAPI_TRANSCRIBE_URL>
 *   Request:  { s3_uri?, media_ref?, language_code?, identify_multiple_languages? }
 *   Response: AmazonTranscribePayload (or { transcription: AmazonTranscribePayload, job_name? })
 */
export async function requestFastApiTranscription(
  params: FastApiTranscribeRequest,
  options?: { timeoutMs?: number; env?: NodeJS.ProcessEnv }
): Promise<FastApiTranscribeResponse> {
  const env = options?.env ?? process.env;
  const endpoint = resolveFastApiTranscribeUrl(env);
  if (!endpoint) {
    return {
      status: "not_configured",
      error:
        "Amazon Transcribe backend endpoint is not configured. Set FASTAPI_TRANSCRIBE_URL (or FASTAPI_BASE_URL) in the environment, or pass pre-computed amazonTranscribe JSON directly.",
    };
  }

  if (!params.s3Uri && !params.mediaRef) {
    return {
      status: "error",
      error: "Either s3Uri or mediaRef is required to invoke Amazon Transcribe via FastAPI.",
    };
  }

  const timeoutMs = options?.timeoutMs ?? 120_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (env.FASTAPI_API_KEY) {
      headers["Authorization"] = `Bearer ${env.FASTAPI_API_KEY}`;
    }

    const res = await fetch(endpoint, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        s3_uri: params.s3Uri || undefined,
        media_ref: params.mediaRef || undefined,
        language_code: params.languageCode || undefined,
        identify_multiple_languages: Boolean(params.identifyMultipleLanguages),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      return {
        status: "error",
        error: `FastAPI transcribe endpoint returned HTTP ${res.status}${errText ? `: ${errText.slice(0, 300)}` : ""}`,
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    const candidate = (
      data && typeof data === "object" && "transcription" in data && data.transcription
        ? data.transcription
        : data
    ) as AmazonTranscribePayload;

    if (!candidate || typeof candidate !== "object" || !candidate.results) {
      return {
        status: "error",
        error: "FastAPI transcribe response did not match the expected AmazonTranscribePayload shape (missing 'results').",
      };
    }

    const jobName =
      candidate.jobName ||
      (typeof data.job_name === "string" ? data.job_name : undefined) ||
      (typeof data.jobName === "string" ? data.jobName : undefined);

    return {
      status: "ok",
      payload: { ...candidate, jobName },
      jobName,
    };
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === "AbortError"
          ? `FastAPI transcribe request timed out after ${timeoutMs}ms.`
          : err.message
        : String(err);
    return { status: "error", error: msg };
  } finally {
    clearTimeout(timer);
  }
}
