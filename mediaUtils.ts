import type { MediaFramePayload } from "../types/andaaz";

export function formatTimestamp(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function fileToRawBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx !== -1 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

function computeFrameSignature(ctx: CanvasRenderingContext2D, w: number, h: number): number[] {
  const data = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Array<number>(16).fill(0);
  const step = Math.max(1, Math.floor(data.length / (4 * 400)));
  let count = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const bucket = Math.min(15, Math.floor(lum / 16));
    buckets[bucket]++;
    count++;
  }
  return buckets.map((v) => v / Math.max(1, count));
}

function signatureDiff(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum;
}

export async function extractAdaptiveKeyframes(
  videoFile: File,
  targetFrames = 8,
  onProgress?: (pct: number) => void
): Promise<{ frames: MediaFramePayload[]; durationSec: number }> {
  const url = URL.createObjectURL(videoFile);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error("Could not decode video metadata in this browser."));
      };
      const cleanup = () => {
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onErr);
      };
      video.addEventListener("loadedmetadata", onLoaded);
      video.addEventListener("error", onErr);
    });

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
    // Oversample slightly so we can prioritize visually distinct cooking transitions
    const candidateCount = Math.min(24, Math.max(targetFrames, Math.ceil(targetFrames * 1.6)));
    const maxWidth = 896;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(160, Math.round((video.videoWidth || 640) * scale));
    canvas.height = Math.max(120, Math.round((video.videoHeight || 360) * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Canvas context unavailable for frame extraction.");

    const candidates: Array<{ time: number; data: string; score: number }> = [];
    let prevSig: number[] | null = null;

    for (let i = 0; i < candidateCount; i++) {
      const ratio = candidateCount === 1 ? 0.5 : i / (candidateCount - 1);
      const t = Math.min(Math.max(0.1, ratio * durationSec), Math.max(0.1, durationSec - 0.1));

      await new Promise<void>((resolve) => {
        const handleSeeked = () => {
          video.removeEventListener("seeked", handleSeeked);
          resolve();
        };
        video.addEventListener("seeked", handleSeeked);
        video.currentTime = t;
      });

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const sig = computeFrameSignature(ctx, canvas.width, canvas.height);
      const diff = prevSig ? signatureDiff(prevSig, sig) : 1.0;
      prevSig = sig;

      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      const rawBase64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
      candidates.push({ time: t, data: rawBase64, score: diff });
      onProgress?.(Math.round(((i + 1) / candidateCount) * 100));
    }

    // Always keep first and last frame, pick highest visual-change frames in between
    let selected = candidates;
    if (candidates.length > targetFrames) {
      const first = candidates[0];
      const last = candidates[candidates.length - 1];
      const middle = candidates
        .slice(1, -1)
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(0, targetFrames - 2));
      selected = [first, ...middle, last].sort((a, b) => a.time - b.time);
    }

    return {
      durationSec,
      frames: selected.map((c, idx) => ({
        timestamp: formatTimestamp(c.time),
        mimeType: "image/jpeg",
        data: c.data,
        label: `Extracted frame ${idx + 1}`,
      })),
    };
  } finally {
    URL.revokeObjectURL(url);
    video.src = "";
  }
}

export async function compressImageFileToFrame(
  file: File,
  timestamp: string,
  label?: string
): Promise<MediaFramePayload> {
  const bitmap = await createImageBitmap(file);
  const maxWidth = 1024;
  const scale = bitmap.width > maxWidth ? maxWidth / bitmap.width : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(100, Math.round(bitmap.width * scale));
  canvas.height = Math.max(100, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    const raw = await fileToRawBase64(file);
    return { timestamp, mimeType: file.type || "image/jpeg", data: raw, label };
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", 0.78);
  return {
    timestamp,
    mimeType: "image/jpeg",
    data: dataUrl.slice(dataUrl.indexOf(",") + 1),
    label: label || file.name,
  };
}

function writeAscii(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + numSamples * 2, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Linear PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export interface ExtractedVideoAudio {
  file: File;
  durationSec: number;
  truncated: boolean;
}

export interface ExtractedVideoAudioResult {
  status: "ready" | "no_audio" | "decode_failed";
  file?: File;
  durationSec?: number;
  truncated?: boolean;
  source?: "browser" | "server_ffmpeg";
  error?: string;
}

/**
 * Extracts the embedded audio track directly from a video file in-browser,
 * downmixes to mono 16kHz PCM WAV (optimal for speech recognition & compact upload).
 * Reports decode errors honestly instead of silently returning null.
 */
export async function extractAudioFromVideoDetailed(
  videoFile: File,
  maxDurationSec = 240
): Promise<ExtractedVideoAudioResult> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return {
      status: "decode_failed",
      error: "Web Audio API is unavailable in this browser.",
    };
  }

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await videoFile.arrayBuffer();
    let decoded: AudioBuffer;
    try {
      decoded = await ctx.decodeAudioData(arrayBuffer);
    } catch (err) {
      return {
        status: "decode_failed",
        error:
          err instanceof Error
            ? `Browser could not decode this video's audio codec (${err.message}).`
            : "Browser could not decode this video's audio codec.",
      };
    }

    if (!decoded || decoded.numberOfChannels === 0 || decoded.duration <= 0.05) {
      return { status: "no_audio" };
    }

    const truncated = decoded.duration > maxDurationSec;
    const targetDuration = Math.min(decoded.duration, maxDurationSec);
    const targetSampleRate = 16000;
    const targetLength = Math.max(1, Math.floor(targetDuration * targetSampleRate));

    const offline = new OfflineAudioContext(1, targetLength, targetSampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0, 0, targetDuration);
    const rendered = await offline.startRendering();
    const monoSamples = rendered.getChannelData(0);

    const wavBlob = encodeMonoWav(monoSamples, targetSampleRate);
    const baseName = videoFile.name.replace(/\.[^.]+$/, "") || "video";
    const wavFile = new File([wavBlob], `${baseName}-audio.wav`, { type: "audio/wav" });

    return {
      status: "ready",
      file: wavFile,
      durationSec: targetDuration,
      truncated,
      source: "browser",
    };
  } catch (err) {
    return {
      status: "decode_failed",
      error: err instanceof Error ? err.message : "Audio extraction failed in browser.",
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Fallback: extracts the video's embedded audio track via server-side ffmpeg
 * when browser AudioContext.decodeAudioData cannot decode the container/codec.
 */
export async function extractAudioFromVideoViaServer(
  videoFile: File
): Promise<ExtractedVideoAudioResult> {
  try {
    const response = await fetch("/api/extract-audio", {
      method: "POST",
      headers: {
        "Content-Type": videoFile.type || "video/mp4",
        "X-File-Name": encodeURIComponent(videoFile.name || "video.mp4"),
      },
      body: videoFile,
    });
    const data = (await response.json()) as {
      hasAudio?: boolean;
      data?: string;
      mimeType?: string;
      durationSec?: number;
      error?: string;
    };

    if (!response.ok) {
      return {
        status: "decode_failed",
        error: data?.error || "Server ffmpeg audio extraction failed.",
      };
    }

    if (!data.hasAudio || !data.data) {
      return { status: "no_audio" };
    }

    const binary = atob(data.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const baseName = videoFile.name.replace(/\.[^.]+$/, "") || "video";
    const wavBlob = new Blob([bytes], { type: data.mimeType || "audio/wav" });
    const wavFile = new File([wavBlob], `${baseName}-audio.wav`, {
      type: data.mimeType || "audio/wav",
    });

    return {
      status: "ready",
      file: wavFile,
      durationSec: data.durationSec || 0,
      truncated: (data.durationSec || 0) >= 240,
      source: "server_ffmpeg",
    };
  } catch (err) {
    return {
      status: "decode_failed",
      error: err instanceof Error ? err.message : "Could not reach server audio extractor.",
    };
  }
}

export async function extractAudioFromVideo(
  videoFile: File,
  maxDurationSec = 240
): Promise<ExtractedVideoAudio | null> {
  const res = await extractAudioFromVideoDetailed(videoFile, maxDurationSec);
  if (res.status !== "ready" || !res.file) return null;
  return {
    file: res.file,
    durationSec: res.durationSec || 0,
    truncated: Boolean(res.truncated),
  };
}


