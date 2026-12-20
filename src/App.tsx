import { useState, useEffect, useRef, useMemo } from "react";
import type { ChangeEvent, FormEvent, RefObject } from "react";
import {
  API_BASE_URL,
  BACKEND_PROCESSING_STAGES,
  VideoBackendError,
  runVideoPipeline,
} from "./services/videoBackendApi";

/**
 * ============================================================================
 * ANDAAZ SE — Heritage Indian Cookbook MVP (Single-File React Application)
 * ============================================================================
 * Tagline: "Some recipes are measured. Some are remembered. And some are passed down, andaaz se."
 *
 * Architectural Notes & Future AWS Integration:
 * - In a multi-file Vite/TypeScript repo, types, mock data, and simulated AI
 *   processing live in `src/services/recipeAgentApi.ts`.
 * - This MVP uses NO real cloud auth or real AI inference; all AI outputs are
 *   explicitly labelled as simulated demo results and persisted in localStorage.
 * - Future AWS hooks (commented for teammates):
 *     * Auth: Amazon Cognito
 *     * Media storage: Amazon S3 (presigned uploads for videos, voice, dish photos)
 *     * Transcription & alignment: Amazon Transcribe + Strands Agents / Bedrock
 *     * Database: DynamoDB / AppSync
 */

// ---------------------------------------------------------------------------
// 1. Types & Constants
// ---------------------------------------------------------------------------

type SourceType = "video" | "voice" | "youtube";
type AmountType = "estimated" | "confirmed";

interface Session {
  name: string;
  handle: string;
  signedInAt: string;
}

interface Diary {
  id: string;
  title: string;
  description: string;
  coverUrl: string;
  createdBy: string;
}

interface RecipeStep {
  id: string;
  stepNumber: number;
  timestampSec: number;
  timestampLabel: string;
  originalCue: string;
  instruction: string;
  amount: string;
  amountType: AmountType;
  techniqueNotes: string;
  frameUrl: string;
  frameLabel: string;
}

interface Recipe {
  id: string;
  diaryId: string;
  title: string;
  sourceType: SourceType;
  sourceLabel: string;
  videoUrl: string;
  youtubeEmbedUrl: string;
  finalDishPhotoUrl: string;
  prepNote: string;
  rawTranscript: string;
  isSimulated: boolean;
  updatedAt: string;
  steps: RecipeStep[];
}

type DraftRecipe = Omit<Recipe, "diaryId"> & { diaryId?: string };

interface SimulatedDraftInput {
  sourceType: SourceType;
  fileName?: string;
  youtubeUrl: string;
  videoObjectUrl: string;
  diaryTitle?: string;
}

const STORAGE_KEYS = {
  SESSION: "andaaz_se_session_v1",
  DIARIES: "andaaz_se_diaries_v1",
  RECIPES: "andaaz_se_recipes_v1",
};

const PROCESSING_STAGES = [
  "Analysing audio",
  "Transcribing spoken instructions",
  "Identifying cooking steps",
  "Matching video moments",
  "Preparing recipe",
];

const COVER_PRESETS = [
  {
    id: "spices",
    label: "Warm Spices & Brass Counter",
    url: "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=1400&q=85",
  },
  {
    id: "curry",
    label: "Home-Cooked Paneer & Steel Bowls",
    url: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=1400&q=85",
  },
  {
    id: "halwa",
    label: "Festive Winter Sweets & Table",
    url: "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1400&q=85",
  },
  {
    id: "chai",
    label: "Morning Masala Chai Ritual",
    url: "https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=1400&q=85",
  },
];

const HERITAGE_LOGIN_PHOTOS = {
  grandmotherKitchen:
    "https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=1400&q=85",
  handsDough:
    "https://images.unsplash.com/photo-1505253758473-96b7015fcd40?auto=format&fit=crop&w=1200&q=85",
  familyTable:
    "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1200&q=85",
};

const SAMPLE_FRAME_IMAGES = {
  oil: "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=1000&q=85",
  spices: "https://images.unsplash.com/photo-1532336414038-cf19250c5757?auto=format&fit=crop&w=1000&q=85",
  onions: "https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=1000&q=85",
  paneer: "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=1000&q=85",
};

const SEED_DIARIES: Diary[] = [
  {
    id: "diary-dadi",
    title: "Dadi's Recipes",
    description: "Slow-simmered gravies, iron-kadhai tadkas, and hand-ground masalas from Lucknow.",
    coverUrl: COVER_PRESETS[1].url,
    createdBy: "Dadi",
  },
  {
    id: "diary-nani",
    title: "Nani's Recipes",
    description: "Winter halwas, festive laddoos, and recipes measured strictly by palm and aroma.",
    coverUrl: COVER_PRESETS[2].url,
    createdBy: "Nani",
  },
  {
    id: "diary-mumma",
    title: "Mumma's Recipes",
    description: "Everyday comfort bowls, tiffin sabzis, and brisk morning masala chai.",
    coverUrl: COVER_PRESETS[3].url,
    createdBy: "Mumma",
  },
];

const SEED_RECIPES: Recipe[] = [
  {
    id: "rec-paneer-sabzi",
    diaryId: "diary-dadi",
    title: "Dadi's Paneer ki Sabzi",
    sourceType: "video",
    sourceLabel: "dadi_paneer_clip.mp4 (Demo)",
    videoUrl: "",
    youtubeEmbedUrl: "",
    finalDishPhotoUrl:
      "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=1200&q=80",
    prepNote: "Medium flame • Heirloom Andaaz",
    rawTranscript:
      "Kadhai mein thoda sa tel daal do, jab garam ho jaye toh jeera chatkaao, phir pyaaz gulabi hone tak bhuno aur paneer mila do.",
    isSimulated: true,
    updatedAt: "2 days ago",
    steps: [
      {
        id: "s1",
        stepNumber: 1,
        timestampSec: 15,
        timestampLabel: "00:15",
        originalCue: "Thoda sa tel daal do.",
        instruction: "Add a little oil to the pan.",
        amount: "Estimated Amount: ~2–3 tbsp (thin sheen)",
        amountType: "estimated",
        techniqueNotes: "Let the oil shimmer gently before adding whole spices; avoid smoking.",
        frameUrl: SAMPLE_FRAME_IMAGES.oil,
        frameLabel: "Sample Frame (Demo)",
      },
      {
        id: "s2",
        stepNumber: 2,
        timestampSec: 32,
        timestampLabel: "00:32",
        originalCue: "Ek chutki jeera daal kar chatka lo.",
        instruction: "Add cumin seeds and let them crackle.",
        amount: "Estimated Amount: ~1 tsp",
        amountType: "estimated",
        techniqueNotes: "Listen for the soft pop; lower heat slightly if the kadhai is heavy.",
        frameUrl: SAMPLE_FRAME_IMAGES.spices,
        frameLabel: "Sample Frame (Demo)",
      },
      {
        id: "s3",
        stepNumber: 3,
        timestampSec: 48,
        timestampLabel: "00:48",
        originalCue: "Pyaaz ko gulabi hone tak bhuno, phir paneer daalo.",
        instruction: "Sauté finely chopped onions until translucent pink, then fold in paneer cubes.",
        amount: "Confirmed: 250g paneer, 2 medium onions",
        amountType: "confirmed",
        techniqueNotes: "Coat softly so paneer edges stay intact.",
        frameUrl: SAMPLE_FRAME_IMAGES.onions,
        frameLabel: "Sample Frame (Demo)",
      },
    ],
  },
  {
    id: "rec-gajar-halwa",
    diaryId: "diary-nani",
    title: "Nani's Winter Gajar ka Halwa",
    sourceType: "voice",
    sourceLabel: "nani_voice_note.m4a (Demo)",
    videoUrl: "",
    youtubeEmbedUrl: "",
    finalDishPhotoUrl:
      "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1200&q=80",
    prepNote: "Voice-only memory • Slow simmer",
    rawTranscript:
      "Laal gajar ghiss lo, doodh mein pakao jab tak sukhe nahi, phir thoda sa ghee aur elaichi.",
    isSimulated: true,
    updatedAt: "5 days ago",
    steps: [
      {
        id: "n1",
        stepNumber: 1,
        timestampSec: 0,
        timestampLabel: "00:00",
        originalCue: "Laal gajar achhe se ghiss lo.",
        instruction: "Grate red winter carrots finely and transfer to a heavy pot.",
        amount: "Estimated Amount: ~1 kg carrots",
        amountType: "estimated",
        techniqueNotes: "Juicy Delhi red carrots need less extra water.",
        frameUrl: "",
        frameLabel: "",
      },
      {
        id: "n2",
        stepNumber: 2,
        timestampSec: 25,
        timestampLabel: "00:25",
        originalCue: "Thoda sa ghee aakhir mein daalna.",
        instruction: "Finish with a little ghee and crushed cardamom once milk reduces.",
        amount: "Estimated Amount: 2–3 tbsp ghee",
        amountType: "estimated",
        techniqueNotes: "Stir constantly near the end so the bottom stays clean.",
        frameUrl: "",
        frameLabel: "",
      },
    ],
  },
  {
    id: "rec-masala-chai",
    diaryId: "diary-mumma",
    title: "Mumma's Adrak Masala Chai",
    sourceType: "youtube",
    sourceLabel: "YouTube Clip (Demo)",
    videoUrl: "",
    youtubeEmbedUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
    finalDishPhotoUrl:
      "https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=1200&q=80",
    prepNote: "8 mins • Morning ritual",
    rawTranscript:
      "Paani mein adrak koot ke ubaalo, patti daalo, phir doodh daal ke teen ubaal aane do.",
    isSimulated: true,
    updatedAt: "1 week ago",
    steps: [
      {
        id: "m1",
        stepNumber: 1,
        timestampSec: 12,
        timestampLabel: "00:12",
        originalCue: "Adrak thoda sa koot lo.",
        instruction: "Crush fresh ginger coarsely and simmer in water.",
        amount: "Estimated Amount: 1-inch piece",
        amountType: "estimated",
        techniqueNotes: "Bruising releases more oil than slicing.",
        frameUrl: SAMPLE_FRAME_IMAGES.spices,
        frameLabel: "Sample Frame (Demo)",
      },
      {
        id: "m2",
        stepNumber: 2,
        timestampSec: 40,
        timestampLabel: "00:40",
        originalCue: "Teen ubaal aane tak pakao.",
        instruction: "Add tea leaves, sugar, and milk; bring to three rolling boils.",
        amount: "Estimated Amount: 1 cup milk, 2 tsp patti",
        amountType: "estimated",
        techniqueNotes: "Lift the kettle slightly while pouring to aerate.",
        frameUrl: SAMPLE_FRAME_IMAGES.oil,
        frameLabel: "Sample Frame (Demo)",
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// 2. Helper Functions (Timestamp Formatting, YouTube Parsing, Safe Storage)
// ---------------------------------------------------------------------------

function formatSeconds(sec: number | string): string {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function parseYouTubeEmbedUrl(url: string): string {
  if (!url) return "";
  try {
    const trimmed = url.trim();
    const watchMatch = trimmed.match(/[?&]v=([a-zA-Z0-9_-]{6,})/);
    if (watchMatch) return `https://www.youtube.com/embed/${watchMatch[1]}`;
    const shortMatch = trimmed.match(/youtu\.be\/([a-zA-Z0-9_-]{6,})/);
    if (shortMatch) return `https://www.youtube.com/embed/${shortMatch[1]}`;
    const embedMatch = trimmed.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{6,})/);
    if (embedMatch) return `https://www.youtube.com/embed/${embedMatch[1]}`;
    return "";
  } catch {
    return "";
  }
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T | null;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors in restricted preview sandboxes
  }
}

/**
 * Simulated AI Agent Service (placeholder for AWS Transcribe + Strands Agents)
 * Never claims real transcription or frame extraction occurred.
 */
function buildSimulatedDraft({
  sourceType,
  fileName,
  youtubeUrl,
  videoObjectUrl,
  diaryTitle,
}: SimulatedDraftInput): DraftRecipe {
  const isVoiceOnly = sourceType === "voice";
  const isVideoFile = sourceType === "video";
  const isYouTube = sourceType === "youtube";
  const embedUrl = isYouTube ? parseYouTubeEmbedUrl(youtubeUrl) : "";

  const baseTitle = isYouTube
    ? `Saved Clip from ${diaryTitle || "Family Diary"}`
    : isVoiceOnly
      ? `Voice Note Recipe (${fileName || "Recording"})`
      : `Kadhai Recipe from ${fileName || "Video"}`;

  const steps: RecipeStep[] = [
    {
      id: `step-${Date.now()}-1`,
      stepNumber: 1,
      timestampSec: 15,
      timestampLabel: "00:15",
      originalCue: "Thoda sa tel daal do.",
      instruction: "Add a little oil to the pan.",
      amount: "Estimated Amount: ~2–3 tbsp (visual pour)",
      amountType: "estimated",
      techniqueNotes: "Warm gently before adding whole spices.",
      frameUrl: isVoiceOnly ? "" : SAMPLE_FRAME_IMAGES.oil,
      frameLabel: isVoiceOnly ? "" : "Sample Frame (Demo)",
    },
    {
      id: `step-${Date.now()}-2`,
      stepNumber: 2,
      timestampSec: 32,
      timestampLabel: "00:32",
      originalCue: "Ek chutki jeera daal kar chatka lo.",
      instruction: "Add cumin seeds and let them crackle.",
      amount: "Estimated Amount: ~1 tsp",
      amountType: "estimated",
      techniqueNotes: "Keep flame steady so seeds do not turn bitter.",
      frameUrl: isVoiceOnly ? "" : SAMPLE_FRAME_IMAGES.spices,
      frameLabel: isVoiceOnly ? "" : "Sample Frame (Demo)",
    },
    {
      id: `step-${Date.now()}-3`,
      stepNumber: 3,
      timestampSec: 48,
      timestampLabel: "00:48",
      originalCue: "Pyaaz ko gulabi hone tak bhuno.",
      instruction: "Add chopped onions and sauté until soft and lightly golden.",
      amount: "Estimated Amount: 2 medium onions",
      amountType: "estimated",
      techniqueNotes: "Scrape the base occasionally for even browning.",
      frameUrl: isVoiceOnly ? "" : SAMPLE_FRAME_IMAGES.onions,
      frameLabel: isVoiceOnly ? "" : "Sample Frame (Demo)",
    },
  ];

  return {
    id: `rec-${Date.now()}`,
    title: baseTitle,
    sourceType,
    sourceLabel: isYouTube
      ? youtubeUrl.trim()
      : fileName || (isVoiceOnly ? "Voice Recording (Demo)" : "Cooking Video (Demo)"),
    videoUrl: isVideoFile ? videoObjectUrl : "",
    youtubeEmbedUrl: embedUrl,
    finalDishPhotoUrl: COVER_PRESETS[1].url,
    prepNote: isVoiceOnly ? "Voice-only demo • No video frames" : "Simulated alignment • Review before saving",
    rawTranscript:
      "Thoda sa tel daal do, phir jeera chatkaao aur pyaaz gulabi hone tak bhuno. Swaad anusaar namak.",
    isSimulated: true,
    updatedAt: "Just now",
    steps,
  };
}

// ---------------------------------------------------------------------------
// 3. Main Application Component
// ---------------------------------------------------------------------------

export default function App() {
  // Persisted workspace state
  const [session, setSession] = useState<Session | null>(() =>
    readStorage<Session | null>(STORAGE_KEYS.SESSION, null)
  );
  const [diaries, setDiaries] = useState<Diary[]>(() =>
    readStorage<Diary[]>(STORAGE_KEYS.DIARIES, SEED_DIARIES)
  );
  const [recipes, setRecipes] = useState<Recipe[]>(() =>
    readStorage<Recipe[]>(STORAGE_KEYS.RECIPES, SEED_RECIPES)
  );

  // Navigation state synced with URL hash for Back/Forward support
  const [route, setRoute] = useState(() => {
    const hash = window.location.hash.replace(/^#/, "");
    return hash || "/login";
  });

  // Selected entities
  const [activeDiaryId, setActiveDiaryId] = useState(SEED_DIARIES[0].id);
  const [activeRecipeId, setActiveRecipeId] = useState(SEED_RECIPES[0].id);

  // Auth form state
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin"); // "signin" | "signup"
  const [identifier, setIdentifier] = useState("meera@sharmafamily.in");
  const [password, setPassword] = useState("••••••••");
  const [memberName, setMemberName] = useState("Meera Sharma");
  const [authNotice, setAuthNotice] = useState("");
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotSent, setForgotSent] = useState(false);

  // Create Diary modal state
  const [showCreateDiary, setShowCreateDiary] = useState(false);
  const [newDiaryTitle, setNewDiaryTitle] = useState("");
  const [newDiaryDesc, setNewDiaryDesc] = useState("");
  const [newDiaryCover, setNewDiaryCover] = useState(COVER_PRESETS[0].url);
  const [diaryError, setDiaryError] = useState("");

  // Create Recipe wizard state
  const [inputMode, setInputMode] = useState<SourceType>("video"); // "video" | "voice" | "youtube"
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [voiceFile, setVoiceFile] = useState<File | null>(null);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [dishPhotoFile, setDishPhotoFile] = useState<File | null>(null);
  const [dishPhotoUrl, setDishPhotoUrl] = useState("");
  const [createError, setCreateError] = useState("");

  // AI Processing state
  const [stageIndex, setStageIndex] = useState(0);
  const [pendingDraft, setPendingDraft] = useState<DraftRecipe | null>(null);
  const [processingMode, setProcessingMode] = useState<"backend" | "simulated">("simulated");
  const [processingJobId, setProcessingJobId] = useState("");
  const [processingError, setProcessingError] = useState("");
  const [processingErrorKind, setProcessingErrorKind] = useState<string>("");
  const processingAbortRef = useRef<AbortController | null>(null);

  // Editable Preview / Edit Recipe state
  const [draftRecipe, setDraftRecipe] = useState<Recipe | null>(null);
  const [returnAfterEdit, setReturnAfterEdit] = useState<"diary" | "recipe">("diary"); // "diary" | "recipe"
  const [toastMessage, setToastMessage] = useState("");
  const toastTimerRef = useRef<number | null>(null);

  // Video player ref for timestamp seeking
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const savedVideoRef = useRef<HTMLVideoElement | null>(null);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  // Sync storage
  useEffect(() => {
    writeStorage(STORAGE_KEYS.SESSION, session);
  }, [session]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.DIARIES, diaries);
  }, [diaries]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.RECIPES, recipes);
  }, [recipes]);

  // Load Heritage Cookbook Google Fonts (Cormorant Garamond + DM Sans)
  useEffect(() => {
    const id = "andaaz-heritage-fonts";
    if (!document.getElementById(id)) {
      const link = document.createElement("link");
      link.id = id;
      link.rel = "stylesheet";
      link.href =
        "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,400;1,600&family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,400&display=swap";
      document.head.appendChild(link);
    }
  }, []);

  const navigate = (path: string) => {
    window.location.hash = path;
    setRoute(path);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToastMessage(""), 3200);
  };

  // Processing timer effect (used ONLY for simulated demo / voice / YouTube flows)
  useEffect(() => {
    if (processingMode !== "simulated" || route !== "/processing" || !pendingDraft) return;
    let current = 0;
    const interval = window.setInterval(() => {
      current += 1;
      if (current < PROCESSING_STAGES.length) {
        setStageIndex(current);
      } else {
        window.clearInterval(interval);
        setDraftRecipe({
          ...pendingDraft,
          diaryId: activeDiaryId,
        });
        setPendingDraft(null);
        navigate("/preview");
      }
    }, 650);
    return () => window.clearInterval(interval);
  }, [processingMode, route, pendingDraft, activeDiaryId]);

  useEffect(() => {
    return () => {
      processingAbortRef.current?.abort();
    };
  }, []);

  const activeDiary = useMemo(
    () => diaries.find((d) => d.id === activeDiaryId) || diaries[0],
    [diaries, activeDiaryId]
  );

  const diaryRecipes = useMemo(
    () => recipes.filter((r) => r.diaryId === activeDiary?.id),
    [recipes, activeDiary]
  );

  const activeRecipe = useMemo(
    () => recipes.find((r) => r.id === activeRecipeId) || recipes[0],
    [recipes, activeRecipeId]
  );

  // -------------------------------------------------------------------------
  // Auth Handlers (Mock local auth)
  // -------------------------------------------------------------------------

  const handleAuthSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthNotice("");
    if (!identifier.trim() || !password.trim()) {
      setAuthNotice("Please enter both your email/username and password.");
      return;
    }
    if (authMode === "signup" && !memberName.trim()) {
      setAuthNotice("Please enter your name to create a family member profile.");
      return;
    }
    const derivedName =
      authMode === "signup"
        ? memberName.trim()
        : identifier.includes("@")
          ? identifier.split("@")[0].replace(/[._]/g, " ")
          : identifier.trim();

    setSession({
      name: derivedName,
      handle: identifier.trim(),
      signedInAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    showToast(`Welcome to the family kitchen, ${derivedName}.`);
    navigate("/dashboard");
  };

  const handleDemoSignIn = () => {
    setSession({
      name: "Meera Sharma",
      handle: "meera@sharmafamily.in",
      signedInAt: "Demo Session",
    });
    showToast("Signed in with demo family account.");
    navigate("/dashboard");
  };

  const handleSignOut = () => {
    setSession(null);
    navigate("/login");
  };

  // -------------------------------------------------------------------------
  // Diary Handlers
  // -------------------------------------------------------------------------

  const handleCreateDiary = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDiaryError("");
    if (!newDiaryTitle.trim()) {
      setDiaryError("Please give your diary a name (e.g., Chacha's Grill Notes).");
      return;
    }
    const created = {
      id: `diary-${Date.now()}`,
      title: newDiaryTitle.trim(),
      description:
        newDiaryDesc.trim() || "Family recipes gathered in one warm notebook.",
      coverUrl: newDiaryCover,
      createdBy: session?.name || "Family",
    };
    setDiaries((prev) => [created, ...prev]);
    setNewDiaryTitle("");
    setNewDiaryDesc("");
    setShowCreateDiary(false);
    setActiveDiaryId(created.id);
    showToast(`Created "${created.title}".`);
    navigate("/diary");
  };

  // -------------------------------------------------------------------------
  // Recipe Capture & Processing Handlers
  // -------------------------------------------------------------------------

  const handleVideoFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCreateError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setCreateError("Please select a valid video file (.mp4, .mov, .webm).");
      return;
    }
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
  };

  const handleVoiceFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCreateError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      setCreateError("Please select a valid audio recording (.mp3, .wav, .m4a).");
      return;
    }
    setVoiceFile(file);
    setVoicePreviewUrl(URL.createObjectURL(file));
  };

  const handleToggleMicRecording = async () => {
    setCreateError("");
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCreateError("Microphone recording is not supported in this browser. Upload an audio file instead.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setVoiceFile(new File([blob], "recorded_voice_note.webm", { type: "audio/webm" }));
        setVoicePreviewUrl(url);
        stream.getTracks().forEach((t) => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
    } catch {
      setCreateError("Microphone permission was denied. You can still upload an audio file.");
    }
  };

  const handleDishPhotoChange = (e: ChangeEvent<HTMLInputElement>) => {
    setCreateError("");
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setCreateError("Please select an image file for the final dish photograph.");
      return;
    }
    setDishPhotoFile(file);
    setDishPhotoUrl(URL.createObjectURL(file));
  };

  const startBackendVideoPipeline = async (file: File) => {
    processingAbortRef.current?.abort();
    const controller = new AbortController();
    processingAbortRef.current = controller;

    setProcessingMode("backend");
    setProcessingJobId("");
    setProcessingError("");
    setProcessingErrorKind("");
    setPendingDraft(null);
    setDraftRecipe(null);
    setStageIndex(0);
    navigate("/processing");

    try {
      const backendDraft = await runVideoPipeline(file, {
        diaryTitle: activeDiary?.title,
        dishPhotoUrl,
        videoObjectUrl: videoPreviewUrl,
        fallbackCoverUrl: COVER_PRESETS[1].url,
        signal: controller.signal,
        onStageChange: (idx) => setStageIndex(idx),
        onJobCreated: (id) => setProcessingJobId(id),
      });

      if (controller.signal.aborted) return;

      setReturnAfterEdit("diary");
      setDraftRecipe({
        ...backendDraft,
        diaryId: activeDiaryId,
      });
      showToast("Video processed by backend. Review and edit before saving.");
      navigate("/preview");
    } catch (err) {
      if (err instanceof VideoBackendError && err.kind === "aborted") {
        return;
      }
      if (err instanceof VideoBackendError) {
        setProcessingError(err.message);
        setProcessingErrorKind(err.kind);
      } else {
        setProcessingError(
          err instanceof Error ? err.message : "Unexpected error while processing video."
        );
        setProcessingErrorKind("unknown");
      }
    } finally {
      if (processingAbortRef.current === controller) {
        processingAbortRef.current = null;
      }
    }
  };

  const handleCancelProcessing = () => {
    processingAbortRef.current?.abort();
    processingAbortRef.current = null;
    setProcessingError("");
    setProcessingErrorKind("");
    setPendingDraft(null);
    navigate("/create");
  };

  const handleStartProcessing = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError("");

    if (inputMode === "video") {
      if (!videoFile) {
        setCreateError("Please upload a cooking video file (or try the Demo Sample above).");
        return;
      }
      void startBackendVideoPipeline(videoFile);
      return;
    }

    if (inputMode === "voice" && !voiceFile && !voicePreviewUrl) {
      setCreateError("Please upload a voice recording or record a short note.");
      return;
    }
    if (inputMode === "youtube") {
      if (!youtubeUrl.trim() || !parseYouTubeEmbedUrl(youtubeUrl)) {
        setCreateError("Please enter a valid YouTube watch or share link (e.g., youtu.be/...).");
        return;
      }
    }

    const draft = buildSimulatedDraft({
      sourceType: inputMode,
      fileName: inputMode === "voice" ? voiceFile?.name : "",
      youtubeUrl,
      videoObjectUrl: "",
      diaryTitle: activeDiary?.title,
    });

    if (dishPhotoUrl) {
      draft.finalDishPhotoUrl = dishPhotoUrl;
    }

    setProcessingMode("simulated");
    setProcessingError("");
    setProcessingErrorKind("");
    setProcessingJobId("");
    setStageIndex(0);
    setPendingDraft(draft);
    navigate("/processing");
  };

  const handleQuickDemoCapture = () => {
    processingAbortRef.current?.abort();
    processingAbortRef.current = null;
    const draft = buildSimulatedDraft({
      sourceType: "video",
      fileName: "dadi_paneer_demo.mp4",
      youtubeUrl: "",
      videoObjectUrl: "",
      diaryTitle: activeDiary?.title,
    });
    if (dishPhotoUrl) draft.finalDishPhotoUrl = dishPhotoUrl;
    setProcessingMode("simulated");
    setProcessingError("");
    setProcessingErrorKind("");
    setProcessingJobId("");
    setStageIndex(0);
    setPendingDraft(draft);
    navigate("/processing");
  };

  // -------------------------------------------------------------------------
  // Preview / Edit Handlers
  // -------------------------------------------------------------------------

  const seekVideoToStep = (
    playerRef: RefObject<HTMLVideoElement | null>,
    step: RecipeStep
  ) => {
    setActiveStepId(step.id);
    if (playerRef.current && typeof step.timestampSec === "number") {
      try {
        playerRef.current.currentTime = step.timestampSec;
        playerRef.current.play?.().catch(() => {});
      } catch {
        // Ignore seek errors on unloaded media
      }
    }
  };

  const updateDraftStep = (stepId: string, patch: Partial<RecipeStep>) => {
    setDraftRecipe((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        steps: prev.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
      };
    });
  };

  const handleReplaceStepImage = (stepId: string, file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    updateDraftStep(stepId, {
      frameUrl: url,
      frameLabel: "Uploaded Step Photo",
    });
  };

  const handleDraftDishPhotoReplace = (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setDraftRecipe((prev) => (prev ? { ...prev, finalDishPhotoUrl: url } : prev));
  };

  const handleSaveDraftRecipe = () => {
    if (!draftRecipe) return;
    const cleaned = {
      ...draftRecipe,
      title: draftRecipe.title.trim() || "Untitled Family Recipe",
      diaryId: activeDiary?.id || draftRecipe.diaryId,
      updatedAt: "Saved just now",
      steps: draftRecipe.steps.map((s, idx) => ({
        ...s,
        stepNumber: idx + 1,
        timestampLabel: formatSeconds(s.timestampSec),
      })),
    };

    setRecipes((prev) => {
      const exists = prev.some((r) => r.id === cleaned.id);
      if (exists) {
        return prev.map((r) => (r.id === cleaned.id ? cleaned : r));
      }
      return [cleaned, ...prev];
    });

    setActiveRecipeId(cleaned.id);
    setDraftRecipe(null);
    showToast(`Saved "${cleaned.title}" to ${activeDiary?.title || "diary"}.`);
    navigate("/recipe");
  };

  const handleOpenEditForSaved = (recipe: Recipe) => {
    setDraftRecipe({
      ...recipe,
      steps: recipe.steps.map((s) => ({ ...s })),
    });
    setReturnAfterEdit("recipe");
    navigate("/preview");
  };

  // -------------------------------------------------------------------------
  // Shared Styles & Header
  // -------------------------------------------------------------------------

  const isAuthenticated = Boolean(session);

  return (
    <div
      className="min-h-screen text-[#35291F] selection:bg-[#B65D40]/20"
      style={{
        backgroundColor: "#F7F2E8",
        backgroundImage:
          "radial-gradient(rgba(53, 41, 31, 0.04) 1px, transparent 0), linear-gradient(180deg, rgba(255,253,249,0.5) 0%, rgba(247,242,232,0) 100%)",
        backgroundSize: "28px 28px, 100% 100%",
        fontFamily: "'DM Sans', system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E8DDCC] bg-[#FFFDF9]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => navigate(isAuthenticated ? "/dashboard" : "/login")}
            className="group flex items-center gap-3.5 text-left"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#B65D40]/40 bg-[#B65D40] text-[#FFFDF9] shadow-sm transition-transform group-hover:scale-105">
              <span
                className="text-xl font-semibold"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                अ
              </span>
            </div>
            <div>
              <div
                className="text-2xl font-bold leading-none tracking-wide text-[#35291F]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                ANDAAZ SE
              </div>
              <div className="mt-1 hidden text-[11px] tracking-wide text-[#35291F]/65 sm:block">
                Some recipes are measured. Some are remembered. And some are passed down, andaaz se.
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <span className="rounded-full border border-[#E8DDCC] bg-[#F7F2E8] px-3 py-1 text-[11px] font-medium text-[#78846A]">
              Family Journal • Demo MVP
            </span>
            {session && (
              <>
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="rounded-lg border border-[#E8DDCC] bg-[#FFFDF9] px-3.5 py-1.5 text-xs font-medium text-[#35291F] transition hover:border-[#B65D40] hover:text-[#B65D40]"
                >
                  Family Diaries
                </button>
                <div className="hidden items-center gap-2 rounded-lg border border-[#E8DDCC]/70 bg-[#F7F2E8]/80 px-3 py-1.5 text-xs sm:flex">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#78846A]" />
                  <span className="font-medium text-[#35291F]">{session.name}</span>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#35291F]/65 hover:bg-[#E8DDCC]/40 hover:text-[#35291F]"
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border border-[#78846A]/40 bg-[#FFFDF9] px-4 py-3 text-sm text-[#35291F] shadow-lg">
          <span className="mr-2 font-semibold text-[#78846A]">✓</span>
          {toastMessage}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-12">
        {/* ----------------------------------------------------------------- */}
        {/* 1. LOGIN & SIGNUP PAGE (Editorial Heritage Journal Spread)        */}
        {/* ----------------------------------------------------------------- */}
        {route === "/login" && (
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#78846A]">
                A Family Recipe Journal
              </p>
              <h1
                className="text-4xl font-semibold leading-[1.1] text-[#35291F] sm:text-6xl"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                Some recipes are measured.{" "}
                <span className="italic text-[#B65D40]">
                  Some are passed down, andaaz se.
                </span>
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-[#35291F]/75">
                Preserve the quiet rituals of your home kitchen—hand-ground masalas,
                steel katoris, warm tadkas, and the unmistakable instinct of Dadi,
                Nani, and Mumma.
              </p>

              {/* Editorial Home-Cooking Photo Spread */}
              <div className="grid grid-cols-12 gap-3 pt-2">
                <div className="relative col-span-7 h-56 overflow-hidden rounded-2xl border border-[#E8DDCC] shadow-sm sm:h-64">
                  <img
                    src={HERITAGE_LOGIN_PHOTOS.grandmotherKitchen}
                    alt="Home-cooked Indian meal served in natural daylight"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#35291F]/55 via-transparent to-transparent" />
                  <p
                    className="absolute bottom-3 left-4 text-sm italic text-[#FFFDF9]"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  >
                    From the family dining table
                  </p>
                </div>
                <div className="col-span-5 grid gap-3">
                  <div className="relative h-[106px] overflow-hidden rounded-2xl border border-[#E8DDCC] shadow-sm sm:h-[122px]">
                    <img
                      src={HERITAGE_LOGIN_PHOTOS.handsDough}
                      alt="Traditional spices and preparation"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="relative h-[106px] overflow-hidden rounded-2xl border border-[#E8DDCC] shadow-sm sm:h-[122px]">
                    <img
                      src={HERITAGE_LOGIN_PHOTOS.familyTable}
                      alt="Homemade curry in traditional bowls"
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-7 shadow-[0_14px_40px_rgba(53,41,31,0.07)] sm:p-9">
                <div className="mb-6 border-b border-[#E8DDCC] pb-4 text-center">
                  <h2
                    className="text-3xl font-semibold text-[#35291F]"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  >
                    Open Your Family Diary
                  </h2>
                  <p className="mt-1 text-xs text-[#35291F]/65">
                    Sign in to visit Dadi&apos;s, Nani&apos;s, and Mumma&apos;s notebooks
                  </p>
                </div>

                <div className="mb-6 flex border-b border-[#E8DDCC]">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("signin");
                      setAuthNotice("");
                    }}
                    className={`flex-1 pb-2.5 text-sm font-medium transition ${
                      authMode === "signin"
                        ? "border-b-2 border-[#B65D40] text-[#B65D40]"
                        : "text-[#35291F]/60 hover:text-[#35291F]"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("signup");
                      setAuthNotice("");
                    }}
                    className={`flex-1 pb-2.5 text-sm font-medium transition ${
                      authMode === "signup"
                        ? "border-b-2 border-[#B65D40] text-[#B65D40]"
                        : "text-[#35291F]/60 hover:text-[#35291F]"
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  {authMode === "signup" && (
                    <div>
                      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                        Your Name
                      </label>
                      <input
                        type="text"
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="e.g., Rohan Sharma"
                        className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm text-[#35291F] outline-none focus:border-[#B65D40]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Email or Username
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="meera@sharmafamily.in"
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm text-[#35291F] outline-none focus:border-[#B65D40]"
                    />
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setForgotEmail(identifier);
                          setForgotSent(false);
                          setShowForgotModal(true);
                        }}
                        className="text-xs font-medium text-[#B65D40] hover:underline"
                      >
                        Forgot Password?
                      </button>
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm text-[#35291F] outline-none focus:border-[#B65D40]"
                    />
                  </div>

                  {authNotice && (
                    <div className="rounded-lg border border-[#B65D40]/30 bg-[#B65D40]/10 px-3 py-2 text-xs text-[#B65D40]">
                      {authNotice}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full rounded-xl bg-[#B65D40] px-4 py-3 text-sm font-medium tracking-wide text-[#FFFDF9] transition hover:bg-[#9e4f35]"
                  >
                    {authMode === "signin" ? "Sign In to Family Vault" : "Create Account & Enter"}
                  </button>

                  <button
                    type="button"
                    onClick={handleDemoSignIn}
                    className="w-full rounded-xl border border-[#78846A]/40 bg-[#F7F2E8] px-4 py-2.5 text-xs font-medium text-[#78846A] transition hover:bg-[#78846A]/10"
                  >
                    Enter Demo Kitchen (Meera Sharma)
                  </button>
                </form>

                <p className="mt-5 text-center text-[11px] text-[#35291F]/55">
                  Mock authentication for MVP demo only — no real cloud accounts or passwords are stored.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 2. SHARED FAMILY DASHBOARD (Editorial Cookbook Shelf)             */}
        {/* ----------------------------------------------------------------- */}
        {route === "/dashboard" && (
          <div className="space-y-10">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E8DDCC] pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#78846A]">
                  Shared Family Collection
                </p>
                <h1
                  className="mt-1 text-4xl font-semibold text-[#35291F] sm:text-5xl"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  Family Recipe Diaries
                </h1>
                <p className="mt-2 max-w-xl text-sm text-[#35291F]/70">
                  Signed in as <span className="font-medium text-[#35291F]">{session?.name || "Guest"}</span>. Choose a treasured notebook below or begin a new chapter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateDiary(true)}
                className="inline-flex shrink-0 items-center justify-center rounded-xl bg-[#B65D40] px-5 py-3 text-sm font-medium text-[#FFFDF9] transition hover:bg-[#9e4f35]"
              >
                + Create New Diary
              </button>
            </div>

            {showCreateDiary && (
              <form
                onSubmit={handleCreateDiary}
                className="rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-6 shadow-sm sm:p-8"
              >
                <div className="mb-5 flex items-center justify-between border-b border-[#E8DDCC] pb-3">
                  <h2
                    className="text-2xl font-semibold text-[#35291F]"
                    style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                  >
                    Begin a New Family Diary
                  </h2>
                  <button
                    type="button"
                    onClick={() => setShowCreateDiary(false)}
                    className="text-xs font-medium text-[#35291F]/60 hover:text-[#35291F]"
                  >
                    Close
                  </button>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Diary Name
                    </label>
                    <input
                      type="text"
                      value={newDiaryTitle}
                      onChange={(e) => setNewDiaryTitle(e.target.value)}
                      placeholder="e.g., Chacha's Weekend Recipes"
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#B65D40]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Cover Photograph
                    </label>
                    <select
                      value={newDiaryCover}
                      onChange={(e) => setNewDiaryCover(e.target.value)}
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#B65D40]"
                    >
                      {COVER_PRESETS.map((c) => (
                        <option key={c.id} value={c.url}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Description
                    </label>
                    <input
                      type="text"
                      value={newDiaryDesc}
                      onChange={(e) => setNewDiaryDesc(e.target.value)}
                      placeholder="Short note about the dishes and memories inside this diary..."
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2.5 text-sm outline-none focus:border-[#B65D40]"
                    />
                  </div>
                </div>
                {diaryError && (
                  <p className="mt-2 text-xs font-medium text-[#B65D40]">{diaryError}</p>
                )}
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCreateDiary(false)}
                    className="rounded-xl border border-[#E8DDCC] px-4 py-2 text-sm font-medium text-[#35291F]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#78846A] px-5 py-2 text-sm font-medium text-[#FFFDF9] hover:bg-[#647058]"
                  >
                    Save Diary
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
              {diaries.map((diary) => {
                const count = recipes.filter((r) => r.diaryId === diary.id).length;
                return (
                  <button
                    key={diary.id}
                    type="button"
                    onClick={() => {
                      setActiveDiaryId(diary.id);
                      navigate("/diary");
                    }}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] text-left shadow-[0_8px_24px_rgba(53,41,31,0.05)] transition hover:-translate-y-0.5 hover:border-[#B65D40]/50 hover:shadow-[0_14px_32px_rgba(53,41,31,0.09)]"
                  >
                    <div className="relative h-64 w-full overflow-hidden">
                      <img
                        src={diary.coverUrl}
                        alt={diary.title}
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#35291F]/60 via-transparent to-transparent" />
                      <span className="absolute bottom-3.5 left-4 text-[11px] font-medium uppercase tracking-[0.16em] text-[#FFFDF9]/95">
                        {count} {count === 1 ? "Recipe" : "Recipes"}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <h2
                          className="text-2xl font-semibold text-[#35291F] transition group-hover:text-[#B65D40]"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          {diary.title}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-[#35291F]/70">
                          {diary.description}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-[#E8DDCC] pt-3.5 text-xs font-medium text-[#B65D40]">
                        <span className="uppercase tracking-[0.14em]">Open Notebook</span>
                        <span>→</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 3. INDIVIDUAL DIARY VIEW (Printed Recipe Collection)              */}
        {/* ----------------------------------------------------------------- */}
        {route === "/diary" && activeDiary && (
          <div className="space-y-10">
            <div className="overflow-hidden rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] shadow-sm">
              <div className="relative h-64 w-full sm:h-80">
                <img
                  src={activeDiary.coverUrl}
                  alt={activeDiary.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#35291F]/80 via-[#35291F]/25 to-transparent" />
                <button
                  type="button"
                  onClick={() => navigate("/dashboard")}
                  className="absolute left-5 top-5 rounded-full bg-[#FFFDF9]/95 px-4 py-1.5 text-xs font-medium text-[#35291F] shadow-sm hover:bg-[#FFFDF9]"
                >
                  ← Back to Diaries
                </button>
                <div className="absolute bottom-6 left-6 right-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                  <div className="text-[#FFFDF9]">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[#FFFDF9]/85">
                      Family Notebook • {diaryRecipes.length} Saved Entries
                    </p>
                    <h1
                      className="mt-1 text-4xl font-semibold sm:text-5xl"
                      style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                    >
                      {activeDiary.title}
                    </h1>
                    <p className="mt-1.5 max-w-2xl text-sm text-[#FFFDF9]/85">
                      {activeDiary.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCreateError("");
                      navigate("/create");
                    }}
                    className="shrink-0 rounded-xl bg-[#B65D40] px-5 py-3 text-sm font-medium text-[#FFFDF9] shadow-md hover:bg-[#9e4f35]"
                  >
                    + Create New Recipe
                  </button>
                </div>
              </div>
            </div>

            {diaryRecipes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#E8DDCC] bg-[#FFFDF9] p-14 text-center">
                <p
                  className="text-2xl font-semibold text-[#35291F]"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  This diary is awaiting its first memory
                </p>
                <p className="mt-1.5 text-sm text-[#35291F]/65">
                  Upload a cooking video, attach a voice note, or paste a YouTube link to begin.
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/create")}
                  className="mt-6 rounded-xl bg-[#B65D40] px-5 py-2.5 text-sm font-medium text-[#FFFDF9]"
                >
                  + Create New Recipe
                </button>
              </div>
            ) : (
              <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
                {diaryRecipes.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => {
                      setActiveRecipeId(rec.id);
                      setActiveStepId(rec.steps?.[0]?.id || null);
                      navigate("/recipe");
                    }}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] text-left shadow-sm transition hover:-translate-y-0.5 hover:border-[#B65D40]/50"
                  >
                    <div className="relative h-56 w-full overflow-hidden bg-[#F7F2E8]">
                      <img
                        src={rec.finalDishPhotoUrl || COVER_PRESETS[1].url}
                        alt={rec.title}
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      />
                      <span className="absolute right-3 top-3 rounded-full bg-[#FFFDF9]/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-[#35291F]">
                        {rec.sourceType}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <h2
                          className="text-2xl font-semibold text-[#35291F] group-hover:text-[#B65D40]"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          {rec.title}
                        </h2>
                        <p className="mt-1 text-xs text-[#78846A]">{rec.prepNote}</p>
                        <p
                          className="mt-3 line-clamp-2 text-base italic text-[#35291F]/75"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          &ldquo;{rec.rawTranscript}&rdquo;
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-[#E8DDCC] pt-3.5 text-xs text-[#35291F]/60">
                        <span>{rec.steps.length} timestamped steps</span>
                        <span className="font-medium text-[#B65D40]">Read Recipe →</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 4. CREATE NEW RECIPE                                              */}
        {/* ----------------------------------------------------------------- */}
        {route === "/create" && (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8DDCC] pb-4">
              <div>
                <button
                  type="button"
                  onClick={() => navigate("/diary")}
                  className="text-xs font-medium text-[#B65D40] hover:underline"
                >
                  ← Back to {activeDiary?.title || "Diary"}
                </button>
                <h1
                  className="mt-1 text-4xl font-semibold text-[#35291F]"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  Add a New Recipe
                </h1>
              </div>
              <button
                type="button"
                onClick={handleQuickDemoCapture}
                className="rounded-xl border border-[#78846A]/40 bg-[#FFFDF9] px-4 py-2 text-xs font-medium text-[#78846A] hover:bg-[#78846A]/10"
              >
                Try Sample Paneer Demo
              </button>
            </div>

            <form
              onSubmit={handleStartProcessing}
              className="space-y-6 rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-6 shadow-sm sm:p-8"
            >
              <div>
                <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                  1. Choose Capture Source
                </label>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#E8DDCC] bg-[#F7F2E8] p-1">
                  {(
                    [
                      { id: "video", label: "A. Upload Video" },
                      { id: "voice", label: "B. Voice Recording" },
                      { id: "youtube", label: "C. YouTube Link" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setInputMode(tab.id);
                        setCreateError("");
                      }}
                      className={`rounded-lg py-2.5 text-xs font-medium transition sm:text-sm ${
                        inputMode === tab.id
                          ? "bg-[#FFFDF9] text-[#B65D40] shadow-xs"
                          : "text-[#35291F]/70 hover:text-[#35291F]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {inputMode === "video" && (
                <div className="space-y-3 rounded-xl border border-dashed border-[#E8DDCC] bg-[#F7F2E8]/50 p-5">
                  <p className="text-sm font-medium">Upload Cooking Video (.mp4, .mov, .webm)</p>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleVideoFileChange}
                    className="block w-full text-xs text-[#35291F]/80 file:mr-4 file:rounded-lg file:border-0 file:bg-[#35291F] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#FFFDF9]"
                  />
                  {videoFile && (
                    <p className="text-xs font-medium text-[#78846A]">
                      Selected file: {videoFile.name}
                    </p>
                  )}
                  {videoPreviewUrl && (
                    <video
                      src={videoPreviewUrl}
                      controls
                      className="mt-2 max-h-56 w-full rounded-xl bg-black"
                    />
                  )}
                </div>
              )}

              {inputMode === "voice" && (
                <div className="space-y-4 rounded-xl border border-dashed border-[#E8DDCC] bg-[#F7F2E8]/50 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-medium">Voice Recording or Live Mic</p>
                      <p className="text-xs text-[#35291F]/65">
                        Voice-only recipes will not display invented video frames.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleMicRecording}
                      className={`rounded-xl px-4 py-2 text-xs font-medium text-[#FFFDF9] ${
                        isRecording ? "bg-[#B65D40]" : "bg-[#78846A]"
                      }`}
                    >
                      {isRecording ? "Stop Recording" : "Record Voice Note"}
                    </button>
                  </div>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleVoiceFileChange}
                    className="block w-full text-xs text-[#35291F]/80 file:mr-4 file:rounded-lg file:border-0 file:bg-[#35291F] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#FFFDF9]"
                  />
                  {voiceFile && (
                    <p className="text-xs font-medium text-[#78846A]">
                      Selected audio: {voiceFile.name}
                    </p>
                  )}
                  {voicePreviewUrl && (
                    <audio src={voicePreviewUrl} controls className="w-full" />
                  )}
                </div>
              )}

              {inputMode === "youtube" && (
                <div className="space-y-3 rounded-xl border border-dashed border-[#E8DDCC] bg-[#F7F2E8]/50 p-5">
                  <label className="block text-sm font-medium">Paste YouTube Video Link</label>
                  <input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                    className="w-full rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-3.5 py-2.5 text-sm outline-none focus:border-[#B65D40]"
                  />
                  <p className="text-xs text-[#35291F]/65">
                    Note: Some YouTube videos restrict embedding or external downloads; direct video uploads are most reliable for frame alignment.
                  </p>
                </div>
              )}

              <div className="space-y-3 rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/40 p-5">
                <div>
                  <label className="block text-sm font-medium text-[#35291F]">
                    2. Final Dish Photograph (Cover Image)
                  </label>
                  <p className="text-xs text-[#35291F]/65">
                    Separate from cooking-step frames. This becomes the recipe&apos;s main diary cover.
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleDishPhotoChange}
                  className="block w-full text-xs text-[#35291F]/80 file:mr-4 file:rounded-lg file:border-0 file:bg-[#B65D40] file:px-4 file:py-2 file:text-xs file:font-medium file:text-[#FFFDF9]"
                />
                {dishPhotoFile && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={dishPhotoUrl}
                      alt="Final dish preview"
                      className="h-16 w-24 rounded-lg border border-[#E8DDCC] object-cover"
                    />
                    <span className="text-xs font-medium text-[#78846A]">
                      {dishPhotoFile.name}
                    </span>
                  </div>
                )}
              </div>

              {createError && (
                <div className="rounded-xl border border-[#B65D40]/30 bg-[#B65D40]/10 px-4 py-3 text-xs font-medium text-[#B65D40]">
                  {createError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8DDCC] pt-4">
                <span className="text-xs text-[#35291F]/60">
                  {inputMode === "video"
                    ? `Connected to FastAPI backend (${API_BASE_URL}) • First upload may wait while Render wakes up.`
                    : "Simulated demo flow — current backend supports uploaded cooking videos only."}
                </span>
                <button
                  type="submit"
                  className="rounded-xl bg-[#B65D40] px-6 py-3 text-sm font-medium text-[#FFFDF9] hover:bg-[#9e4f35]"
                >
                  {inputMode === "video" ? "Upload & Process Video →" : "Start Demo Processing →"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 5. AI PROCESSING SCREEN                                           */}
        {/* ----------------------------------------------------------------- */}
        {route === "/processing" && (
          <div className="mx-auto max-w-xl rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-8 text-center shadow-sm sm:p-10">
            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-[#E8DDCC] bg-[#F7F2E8] text-xl text-[#B65D40]">
              ✦
            </div>
            <h1
              className="text-3xl font-semibold text-[#35291F]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              {processingError ? "Video Processing Interrupted" : "Preparing Your Recipe Entry"}
            </h1>
            <p className="mt-1.5 text-xs text-[#35291F]/65">
              {processingMode === "backend"
                ? `FastAPI backend pipeline (${API_BASE_URL})${processingJobId ? ` • Job ${processingJobId}` : ""}`
                : "Demo preview only — no actual audio transcription or video analysis is occurring."}
            </p>

            <div className="mt-7 space-y-2.5 text-left">
              {(processingMode === "backend" ? BACKEND_PROCESSING_STAGES : PROCESSING_STAGES).map(
                (stage, idx) => {
                  const done = idx < stageIndex;
                  const active = idx === stageIndex && !processingError;
                  const failed = idx === stageIndex && Boolean(processingError);
                  return (
                    <div
                      key={stage}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
                        failed
                          ? "border-[#B65D40]/60 bg-[#B65D40]/12 font-medium text-[#B65D40]"
                          : active
                            ? "border-[#B65D40]/60 bg-[#B65D40]/8 font-medium text-[#35291F]"
                            : done
                              ? "border-[#78846A]/35 bg-[#78846A]/10 text-[#78846A]"
                              : "border-[#E8DDCC] bg-[#F7F2E8]/50 text-[#35291F]/50"
                      }`}
                    >
                      <span>
                        {idx + 1}. {stage}
                      </span>
                      <span className="shrink-0 text-xs font-medium">
                        {failed ? "Failed" : done ? "Done" : active ? "Working..." : "Queued"}
                      </span>
                    </div>
                  );
                }
              )}
            </div>

            {processingError ? (
              <div className="mt-6 space-y-4 rounded-xl border border-[#B65D40]/35 bg-[#B65D40]/8 p-4 text-left">
                <p className="text-xs font-medium leading-relaxed text-[#B65D40]">
                  {processingError}
                </p>
                {processingErrorKind === "cors_or_network" && (
                  <p className="text-[11px] leading-relaxed text-[#35291F]/70">
                    If you see a CORS error in DevTools, ask Person 2 to allow{" "}
                    <span className="font-medium">{window.location.origin}</span> in FastAPI&apos;s{" "}
                    <span className="font-medium">CORSMiddleware</span>{" "}
                    <span className="font-medium">allow_origins</span> setting on Render.
                  </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCancelProcessing}
                    className="rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-4 py-2 text-xs font-medium text-[#35291F] hover:bg-[#F7F2E8]"
                  >
                    Back to Upload
                  </button>
                  {videoFile && (
                    <button
                      type="button"
                      onClick={() => void startBackendVideoPipeline(videoFile)}
                      className="rounded-xl bg-[#B65D40] px-4 py-2 text-xs font-medium text-[#FFFDF9] hover:bg-[#9e4f35]"
                    >
                      Try Again
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleQuickDemoCapture}
                    className="rounded-xl border border-[#78846A]/40 bg-[#FFFDF9] px-4 py-2 text-xs font-medium text-[#78846A] hover:bg-[#78846A]/10"
                  >
                    Try Demo Sample (Not Your Video)
                  </button>
                </div>
              </div>
            ) : (
              processingMode === "backend" && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={handleCancelProcessing}
                    className="rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-4 py-2 text-xs font-medium text-[#35291F]/75 hover:bg-[#F7F2E8]"
                  >
                    Cancel Upload
                  </button>
                </div>
              )
            )}
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 6. GENERATED RECIPE PREVIEW & EDIT RECIPE SCREEN                  */}
        {/* ----------------------------------------------------------------- */}
        {route === "/preview" && draftRecipe && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#E8DDCC] pb-4">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#78846A]">
                  {draftRecipe.isSimulated
                    ? "Simulated Demo Draft • Review Before Saving"
                    : "FastAPI Backend Draft • Review Before Saving"}
                </span>
                <h1
                  className="mt-1 text-3xl font-semibold text-[#35291F] sm:text-4xl"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  Edit &amp; Verify Recipe
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftRecipe(null);
                    navigate(returnAfterEdit === "recipe" ? "/recipe" : "/diary");
                  }}
                  className="rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-4 py-2.5 text-sm font-medium text-[#35291F]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraftRecipe}
                  className="rounded-xl bg-[#78846A] px-5 py-2.5 text-sm font-medium text-[#FFFDF9] hover:bg-[#647058]"
                >
                  Save Recipe
                </button>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-6 lg:col-span-5">
                <div className="space-y-4 rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-6">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Recipe Title
                    </label>
                    <input
                      type="text"
                      value={draftRecipe.title}
                      onChange={(e) =>
                        setDraftRecipe((prev) =>
                          prev ? { ...prev, title: e.target.value } : prev
                        )
                      }
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2 text-sm font-medium outline-none focus:border-[#B65D40]"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Transcript (Correct Errors)
                    </label>
                    <textarea
                      rows={3}
                      value={draftRecipe.rawTranscript}
                      onChange={(e) =>
                        setDraftRecipe((prev) =>
                          prev
                            ? {
                                ...prev,
                                rawTranscript: e.target.value,
                              }
                            : prev
                        )
                      }
                      className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3.5 py-2 text-sm outline-none focus:border-[#B65D40]"
                    />
                  </div>

                  <div className="space-y-2 border-t border-[#E8DDCC] pt-4">
                    <label className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Final Dish Photograph (Cover)
                    </label>
                    <img
                      src={draftRecipe.finalDishPhotoUrl || COVER_PRESETS[1].url}
                      alt="Final dish"
                      className="h-48 w-full rounded-xl border border-[#E8DDCC] object-cover"
                    />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleDraftDishPhotoReplace(e.target.files?.[0])}
                      className="block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#35291F] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#FFFDF9]"
                    />
                  </div>
                </div>

                {(draftRecipe.videoUrl || draftRecipe.youtubeEmbedUrl) && (
                  <div className="space-y-3 rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-5">
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#35291F]/70">
                      Source Video (Click Timestamps to Seek)
                    </h2>
                    {draftRecipe.videoUrl ? (
                      <video
                        ref={previewVideoRef}
                        src={draftRecipe.videoUrl}
                        controls
                        className="w-full rounded-xl bg-black"
                      />
                    ) : (
                      <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
                        <iframe
                          src={draftRecipe.youtubeEmbedUrl}
                          title="YouTube recipe clip"
                          className="h-full w-full"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-4 lg:col-span-7">
                {draftRecipe.steps.map((step) => (
                  <div
                    key={step.id}
                    className={`rounded-2xl border bg-[#FFFDF9] p-5 transition ${
                      activeStepId === step.id
                        ? "border-[#B65D40]"
                        : "border-[#E8DDCC]"
                    }`}
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#E8DDCC] pb-2.5">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-lg font-semibold text-[#35291F]"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          Step {step.stepNumber}
                        </span>
                        <button
                          type="button"
                          onClick={() => seekVideoToStep(previewVideoRef, step)}
                          className="rounded-full border border-[#B65D40]/30 bg-[#F7F2E8] px-2.5 py-0.5 text-[11px] font-medium text-[#B65D40] hover:bg-[#B65D40]/10"
                        >
                          Seek {formatSeconds(step.timestampSec)}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <label className="text-[#35291F]/60">Sec:</label>
                        <input
                          type="number"
                          min={0}
                          value={step.timestampSec}
                          onChange={(e) =>
                            updateDraftStep(step.id, {
                              timestampSec: Number(e.target.value) || 0,
                              timestampLabel: formatSeconds(e.target.value),
                            })
                          }
                          className="w-16 rounded-lg border border-[#E8DDCC] bg-[#F7F2E8] px-2 py-1"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-12">
                      <div className="space-y-3 sm:col-span-8">
                        <p
                          className="text-sm italic text-[#35291F]/70"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          &ldquo;{step.originalCue}&rdquo;
                        </p>
                        <input
                          type="text"
                          value={step.instruction}
                          onChange={(e) =>
                            updateDraftStep(step.id, { instruction: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8]/60 px-3 py-2 text-sm font-medium"
                        />
                        <input
                          type="text"
                          value={step.amount}
                          onChange={(e) =>
                            updateDraftStep(step.id, { amount: e.target.value })
                          }
                          className="w-full rounded-xl border border-[#78846A]/30 bg-[#78846A]/8 px-3 py-1.5 text-xs font-medium text-[#78846A]"
                        />
                        <input
                          type="text"
                          value={step.techniqueNotes}
                          onChange={(e) =>
                            updateDraftStep(step.id, { techniqueNotes: e.target.value })
                          }
                          placeholder="Cooking technique notes"
                          className="w-full rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-3 py-1.5 text-xs"
                        />
                      </div>

                      <div className="space-y-2 sm:col-span-4">
                        {draftRecipe.sourceType === "voice" && !step.frameUrl ? (
                          <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-[#E8DDCC] bg-[#F7F2E8] p-2 text-center text-[11px] text-[#35291F]/60">
                            Voice-only recipe (no invented video frame)
                          </div>
                        ) : step.frameUrl ? (
                          <div className="overflow-hidden rounded-xl border border-[#E8DDCC]">
                            <img
                              src={step.frameUrl}
                              alt={`Step ${step.stepNumber}`}
                              className="h-28 w-full object-cover"
                            />
                            <div className="bg-[#F7F2E8] px-2 py-1 text-[10px] text-[#35291F]/70">
                              {step.frameLabel || "Sample Frame (Demo)"}
                            </div>
                          </div>
                        ) : null}

                        <div className="flex gap-1.5">
                          <label className="flex-1 cursor-pointer rounded-lg border border-[#E8DDCC] px-2 py-1 text-center text-[11px] font-medium hover:bg-[#F7F2E8]">
                            Replace
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleReplaceStepImage(step.id, e.target.files?.[0])
                              }
                            />
                          </label>
                          {step.frameUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraftStep(step.id, { frameUrl: "", frameLabel: "" })
                              }
                              className="rounded-lg border border-[#B65D40]/30 px-2 py-1 text-[11px] font-medium text-[#B65D40] hover:bg-[#B65D40]/10"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ----------------------------------------------------------------- */}
        {/* 7. SAVED RECIPE PAGE (Editorial Cookbook Spread)                  */}
        {/* ----------------------------------------------------------------- */}
        {route === "/recipe" && activeRecipe && (
          <div className="space-y-10">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DDCC] pb-4">
              <button
                type="button"
                onClick={() => {
                  setActiveDiaryId(activeRecipe.diaryId);
                  navigate("/diary");
                }}
                className="text-sm font-medium text-[#B65D40] hover:underline"
              >
                ← Back to Diary
              </button>
              <button
                type="button"
                onClick={() => handleOpenEditForSaved(activeRecipe)}
                className="rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] px-5 py-2 text-sm font-medium text-[#35291F] hover:border-[#B65D40] hover:text-[#B65D40]"
              >
                Edit Recipe
              </button>
            </div>

            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-6">
                <div className="overflow-hidden rounded-2xl border border-[#E8DDCC] shadow-sm">
                  <img
                    src={activeRecipe.finalDishPhotoUrl || COVER_PRESETS[1].url}
                    alt={activeRecipe.title}
                    className="h-80 w-full object-cover sm:h-96"
                  />
                </div>
                <p className="mt-2.5 text-xs text-[#35291F]/60">
                  Final dish photograph • {activeRecipe.sourceLabel}
                </p>
              </div>
              <div className="space-y-5 lg:col-span-6">
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium uppercase tracking-[0.14em]">
                  <span className="text-[#78846A]">{activeRecipe.prepNote}</span>
                  {activeRecipe.isSimulated && (
                    <span className="rounded-full border border-[#E8DDCC] bg-[#FFFDF9] px-2.5 py-0.5 text-[#B65D40]">
                      Demo Data
                    </span>
                  )}
                </div>
                <h1
                  className="text-4xl font-semibold leading-tight text-[#35291F] sm:text-5xl"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  {activeRecipe.title}
                </h1>
                <blockquote
                  className="border-l-2 border-[#B65D40] pl-5 text-xl italic leading-relaxed text-[#35291F]/80"
                  style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                >
                  &ldquo;{activeRecipe.rawTranscript}&rdquo;
                </blockquote>

                {activeRecipe.videoUrl && (
                  <video
                    ref={savedVideoRef}
                    src={activeRecipe.videoUrl}
                    controls
                    className="w-full rounded-xl border border-[#E8DDCC] bg-black"
                  />
                )}
                {!activeRecipe.videoUrl && activeRecipe.youtubeEmbedUrl && (
                  <div className="aspect-video w-full overflow-hidden rounded-xl border border-[#E8DDCC] bg-black">
                    <iframe
                      src={activeRecipe.youtubeEmbedUrl}
                      title={activeRecipe.title}
                      className="h-full w-full"
                      allowFullScreen
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1 border-t border-[#E8DDCC] pt-8">
              <h2
                className="mb-6 text-3xl font-semibold text-[#35291F]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                Method &amp; Andaaz Notes
              </h2>
              {activeRecipe.steps.map((step) => {
                const showFrame =
                  activeRecipe.sourceType !== "voice" && Boolean(step.frameUrl);
                return (
                  <div
                    key={step.id}
                    onClick={() => seekVideoToStep(savedVideoRef, step)}
                    className={`grid cursor-pointer gap-6 border-b border-[#E8DDCC] py-7 transition hover:bg-[#FFFDF9]/70 ${
                      showFrame ? "sm:grid-cols-12" : "sm:grid-cols-1"
                    }`}
                  >
                    <div className={showFrame ? "space-y-2.5 sm:col-span-7" : "space-y-2.5"}>
                      <div className="flex flex-wrap items-center gap-3">
                        <span
                          className="text-2xl font-semibold text-[#B65D40]"
                          style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                        >
                          {String(step.stepNumber).padStart(2, "0")}
                        </span>
                        <span className="rounded-full border border-[#E8DDCC] bg-[#FFFDF9] px-2.5 py-0.5 text-[11px] font-medium text-[#35291F]/70">
                          {step.timestampLabel || formatSeconds(step.timestampSec)}
                        </span>
                        <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#78846A]">
                          {step.amount}
                        </span>
                      </div>
                      <p className="text-base leading-relaxed text-[#35291F]">
                        {step.instruction}
                      </p>
                      <p
                        className="text-base italic text-[#35291F]/70"
                        style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
                      >
                        &ldquo;{step.originalCue}&rdquo;
                      </p>
                      {step.techniqueNotes && (
                        <p className="text-xs leading-relaxed text-[#35291F]/65">
                          Note: {step.techniqueNotes}
                        </p>
                      )}
                    </div>

                    {showFrame && (
                      <div className="overflow-hidden rounded-xl border border-[#E8DDCC] bg-[#FFFDF9] sm:col-span-5">
                        <img
                          src={step.frameUrl}
                          alt={`Step ${step.stepNumber} frame`}
                          className="h-44 w-full object-cover"
                        />
                        <div className="px-3 py-1.5 text-[11px] text-[#35291F]/65">
                          {step.frameLabel || "Sample Frame (Demo)"}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Forgot Password Demo Modal */}
      {showForgotModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#35291F]/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-[#E8DDCC] bg-[#FFFDF9] p-6 shadow-xl">
            <h2
              className="text-2xl font-semibold text-[#35291F]"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              Reset Vault Password (Demo)
            </h2>
            <p className="mt-1 text-xs text-[#35291F]/70">
              No real email is sent in this MVP. Enter your family handle to log a demo reset note.
            </p>
            <input
              type="text"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="meera@sharmafamily.in"
              className="mt-4 w-full rounded-xl border border-[#E8DDCC] bg-[#F7F2E8] px-3.5 py-2 text-sm"
            />
            {forgotSent && (
              <p className="mt-2 text-xs font-medium text-[#78846A]">
                Demo reset link recorded for {forgotEmail || "your account"}.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="rounded-xl border border-[#E8DDCC] px-4 py-2 text-xs font-medium"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => setForgotSent(true)}
                className="rounded-xl bg-[#B65D40] px-4 py-2 text-xs font-medium text-[#FFFDF9]"
              >
                Send Demo Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}