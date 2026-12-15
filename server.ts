import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  handleClearFarmMemories,
  handleClearFarmMessages,
  handleCredentialLogin,
  handleCredentialSignup,
  handleDeleteFarmMemory,
  handleGetFarmData,
  handleSaveFarmMemory,
  handleSaveFarmMessage,
  handleUpdateFarmProfile,
  requireCredentialAuth,
} from "./serverAuth.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const USER_AGENT_HEADERS = {
  "User-Agent": "aistudio-build",
};

// Module-scope reusable clients
let cachedClient: GoogleGenAI | null = null;
let cachedClientKey: string | undefined;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  if (!cachedClient || cachedClientKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
    cachedClientKey = apiKey;
  }
  return cachedClient;
}

// Dedicated v1beta client for Gemini 3.8 TTS and Gemini 3.5 Transcribe
let cachedBetaClient: GoogleGenAI | null = null;
let cachedBetaKey: string | undefined;

function getBetaClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("MISSING_API_KEY");
  }
  if (!cachedBetaClient || cachedBetaKey !== apiKey) {
    cachedBetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: { headers: USER_AGENT_HEADERS },
    });
    cachedBetaKey = apiKey;
  }
  return cachedBetaClient;
}

type LanguageCode = "en" | "te";

interface HistoryTurn {
  role: "user" | "assistant";
  content: string;
}

interface FarmProfileContext {
  displayName?: string;
  farmRegion?: string;
  soilType?: string;
  primaryCrops?: string;
  irrigationType?: string;
}

interface RagMemoryContext {
  question: string;
  answerSummary: string;
  topic: string;
  dateLabel?: string;
}

interface FarmAnswerPayload {
  answer: string;
  spokenSummary: string;
  topic:
    | "Crop Selection"
    | "Soil Preparation"
    | "Irrigation"
    | "Fertilizers"
    | "Pest Management"
    | "General Farming";
  cautionNote: string;
  followUpQuestions: string[];
}

const VALID_TOPICS = new Set<FarmAnswerPayload["topic"]>([
  "Crop Selection",
  "Soil Preparation",
  "Irrigation",
  "Fertilizers",
  "Pest Management",
  "General Farming",
]);

const QA_MODEL_PLAN: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
  { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
  { model: "gemini-3.5-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL },
  { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW },
];

const META_DELIMITER = "---META---";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorStatus(error: unknown): number {
  if (typeof error === "object" && error !== null && "status" in error) {
    return Number((error as { status?: number }).status) || 0;
  }
  const msg = error instanceof Error ? error.message : String(error ?? "");
  if (msg.includes("503") || msg.includes("UNAVAILABLE")) return 503;
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) return 429;
  return 0;
}

async function withRetry<T>(operation: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error: unknown) {
      lastError = error;
      const status = getErrorStatus(error);
      const isRetryable = status === 429 || (status >= 500 && status < 600);
      if (!isRetryable || attempt === maxAttempts) {
        throw error;
      }
      await sleep(350 * attempt);
    }
  }
  throw lastError;
}

function classifyGeminiError(error: unknown, language: LanguageCode): { status: number; message: string } {
  const errMsg = error instanceof Error ? error.message : String(error ?? "");
  const status = getErrorStatus(error);

  if (errMsg === "MISSING_API_KEY" || errMsg.includes("API_KEY_INVALID") || status === 401 || status === 403) {
    return {
      status: 503,
      message:
        language === "te"
          ? "AI సేవ కీ సరిగా సెట్ చేయబడలేదు. దయచేసి సెట్టింగ్స్‌లోని Secrets విభాగంలో GEMINI_API_KEY ను తనిఖీ చేయండి."
          : "The Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Settings > Secrets.",
    };
  }

  if (status === 429 || status === 503 || errMsg.includes("RESOURCE_EXHAUSTED") || errMsg.includes("UNAVAILABLE")) {
    return {
      status: 503,
      message:
        language === "te"
          ? "ప్రస్తుతం AI సర్వర్ రద్దీగా ఉంది. దయచేసి 5 సెకన్ల తర్వాత 'మళ్ళీ ప్రయత్నించు' నొక్కండి."
          : "The AI service is briefly busy right now. Please tap Try Again in a few seconds.",
    };
  }

  return {
    status: 500,
    message:
      language === "te"
        ? "సమాధానం పొందడంలో సమస్య వచ్చింది. దయచేసి మీ ఇంటర్నెట్ తనిఖీ చేసి మళ్ళీ ప్రయత్నించండి."
        : "Something went wrong while contacting Farm AI. Please try again in a moment.",
  };
}

function sanitizeProfile(raw: unknown): FarmProfileContext | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const clean = (val: unknown, max: number) =>
    typeof val === "string" ? val.replace(/[\r\n]+/g, " ").trim().slice(0, max) : "";
  const profile: FarmProfileContext = {
    displayName: clean(obj.displayName, 100),
    farmRegion: clean(obj.farmRegion, 120),
    soilType: clean(obj.soilType, 80),
    primaryCrops: clean(obj.primaryCrops, 200),
    irrigationType: clean(obj.irrigationType, 80),
  };
  const hasAny = Object.values(profile).some((v) => v && v.length > 0);
  return hasAny ? profile : null;
}

function sanitizeRagMemories(raw: unknown): RagMemoryContext[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 4)
    .filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null)
    .map((item) => ({
      question: typeof item.question === "string" ? item.question.trim().slice(0, 400) : "",
      answerSummary:
        typeof item.answerSummary === "string" ? item.answerSummary.trim().slice(0, 450) : "",
      topic: typeof item.topic === "string" ? item.topic.trim().slice(0, 60) : "General Farming",
      dateLabel: typeof item.dateLabel === "string" ? item.dateLabel.trim().slice(0, 40) : "",
    }))
    .filter((m) => m.question.length > 0 && m.answerSummary.length > 0);
}

function buildPersonalizationBlock(
  profile: FarmProfileContext | null,
  ragMemories: RagMemoryContext[],
): string {
  const sections: string[] = [];

  if (profile) {
    const lines: string[] = [];
    if (profile.displayName) lines.push(`- Farmer Name: ${profile.displayName}`);
    if (profile.farmRegion) lines.push(`- Farm Region: ${profile.farmRegion}`);
    if (profile.soilType) lines.push(`- Soil Type: ${profile.soilType}`);
    if (profile.primaryCrops) lines.push(`- Primary Crops: ${profile.primaryCrops}`);
    if (profile.irrigationType) lines.push(`- Irrigation Setup: ${profile.irrigationType}`);
    if (lines.length > 0) {
      sections.push(`SAVED FARMER PROFILE:\n${lines.join("\n")}`);
    }
  }

  if (ragMemories.length > 0) {
    const memLines = ragMemories.map(
      (mem, i) =>
        `${i + 1}. [${mem.topic}${mem.dateLabel ? ` - ${mem.dateLabel}` : ""}]\n   Past Question: ${mem.question}\n   Past Advice Summary: ${mem.answerSummary}`,
    );
    sections.push(`RELEVANT PREVIOUS CHATS (RETRIEVED VIA RAG):\n${memLines.join("\n")}`);
  }

  if (sections.length === 0) return "";

  return `\n\nPERSONALIZATION CONTEXT (USE NATURALLY WHEN RELEVANT):\n${sections.join(
    "\n\n",
  )}\nPersonalization rules:\n- Tailor your answer to this farmer's saved soil type, crops, irrigation, region, and relevant past chats whenever it helps answer their current question.\n- Briefly acknowledge relevant continuity from previous chats naturally (for example, referencing their red soil or earlier chili crop question), without robotically listing all stored data.\n- Never invent farm details that are not listed above or mentioned by the farmer.`;
}

function buildStreamSystemInstruction(
  language: LanguageCode,
  profile: FarmProfileContext | null,
  ragMemories: RagMemoryContext[],
): string {
  const languageDirective =
    language === "te"
      ? `Write strictly in warm, natural, everyday Telugu (తెలుగు) that Indian farmers understand easily. Use familiar farming terms (దుక్కి, విత్తనాలు, ఎరువులు, నీటిపారుదల, చీడపీడలు, వ్యవసాయ అధికారి). Avoid stiff translations.`
      : `Write strictly in warm, clear, simple everyday English that farmers can easily understand and listen to. Keep sentences crisp and practical.`;

  const personalizationBlock = buildPersonalizationBlock(profile, ragMemories);

  return `You are Farm AI, a fast, friendly, trustworthy agricultural advisor for farmers.

Core topics: crop selection, soil preparation, irrigation, fertilizers, pest and disease management, and general farming guidance.

Rules:
1. ${languageDirective}
2. Be concise, practical, and easy to read:
   - Start with a direct 1-2 sentence practical answer.
   - Follow with 3 to 4 short numbered steps (1., 2., 3.).
   - Never use markdown formatting like **bold**, ## headings, or bullet asterisks (*). Use clean plain text only.
3. HONESTY AND SAFETY (CRITICAL):
   - Never present uncertain agricultural outcomes, yields, weather, or pest treatments as guaranteed.
   - When examining uploaded crop, leaf, pest, or soil photos or farm documents, explain what you notice, list likely possibilities and safe practical checks, and remind the farmer that a photo alone cannot guarantee a 100% diagnosis.
   - Use grounded phrasing ("usually helps", "depending on local soil and weather").
   - For chemical pesticides, fungicides, or exact fertilizer dosages, advise reading the label and confirming with a local agricultural officer / KVK / Rythu Bharosa Kendra (వ్యవసాయ అధికారి / రైతు భరోసా కేంద్రం).
4. After your plain-text answer, output a single blank line, then the exact separator line:
${META_DELIMITER}
followed immediately by ONE compact JSON object on a single line (no code fences) with these keys:
{"topic":"Crop Selection|Soil Preparation|Irrigation|Fertilizers|Pest Management|General Farming","cautionNote":"short honest local verification reminder in the selected language, or empty string","followUpQuestions":["short follow-up question 1 in selected language","short follow-up question 2 in selected language"]}
5. If the question is unrelated to farming, gently mention Farm AI is built for agriculture and invite a farming question, still ending with ${META_DELIMITER} and valid JSON.${personalizationBlock}`;
}

function buildJsonSystemInstruction(
  language: LanguageCode,
  profile: FarmProfileContext | null,
  ragMemories: RagMemoryContext[],
): string {
  const languageDirective =
    language === "te"
      ? `Respond strictly in clear, natural, everyday Telugu (తెలుగు) that Indian farmers understand easily. Every JSON field except "topic" MUST be in Telugu.`
      : `Respond strictly in warm, clear, simple everyday English suitable for farmers.`;

  const personalizationBlock = buildPersonalizationBlock(profile, ragMemories);

  return `You are Farm AI, a fast, friendly, practical agricultural assistant for farmers.
1. ${languageDirective}
2. Start with a direct 1-2 sentence overview followed by 3-4 short numbered steps. No markdown asterisks or hashes.
3. Never present uncertain agricultural advice, yields, photo diagnoses, or chemical doses as guaranteed. Advise checking product labels and confirming with a local agricultural officer when relevant.
4. Keep "spokenSummary" concise and natural (under 75 words).
5. Set "topic" strictly to one of: "Crop Selection", "Soil Preparation", "Irrigation", "Fertilizers", "Pest Management", "General Farming".${personalizationBlock}`;
}

function buildSpokenSummary(answer: string): string {
  const cleaned = answer
    .replace(/[*#_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length <= 520) return cleaned;
  const slice = cleaned.slice(0, 520);
  const lastStop = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("।"), slice.lastIndexOf("?"));
  return lastStop > 200 ? slice.slice(0, lastStop + 1) : `${slice.trim()}...`;
}

function defaultCaution(language: LanguageCode): string {
  return language === "te"
    ? "స్థానిక నేల మరియు వాతావరణాన్ని బట్టి రసాయన మోతాదులను మీ సమీప వ్యవసాయ అధికారితో నిర్ధారించుకోండి."
    : "Local soil and weather vary—please confirm specific treatments or dosages with your local agricultural officer.";
}

function parseStreamMetadata(
  metaRaw: string,
  language: LanguageCode,
): {
  topic: FarmAnswerPayload["topic"];
  cautionNote: string;
  followUpQuestions: string[];
} {
  const fallback = {
    topic: "General Farming" as FarmAnswerPayload["topic"],
    cautionNote: defaultCaution(language),
    followUpQuestions: [] as string[],
  };

  const cleaned = metaRaw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return fallback;

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
      topic?: string;
      cautionNote?: string;
      followUpQuestions?: unknown;
    };
    const topic = VALID_TOPICS.has(parsed.topic as FarmAnswerPayload["topic"])
      ? (parsed.topic as FarmAnswerPayload["topic"])
      : "General Farming";
    const cautionNote = typeof parsed.cautionNote === "string" ? parsed.cautionNote.trim() : "";
    const followUpQuestions = Array.isArray(parsed.followUpQuestions)
      ? parsed.followUpQuestions
          .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
          .slice(0, 3)
      : [];
    return { topic, cautionNote, followUpQuestions };
  } catch {
    return fallback;
  }
}

function parseHistory(rawHistory: unknown): HistoryTurn[] {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-6)
    .filter(
      (item: unknown): item is HistoryTurn =>
        typeof item === "object" &&
        item !== null &&
        ((item as HistoryTurn).role === "user" || (item as HistoryTurn).role === "assistant") &&
        typeof (item as HistoryTurn).content === "string" &&
        (item as HistoryTurn).content.trim().length > 0,
    );
}

interface ValidatedAttachment {
  name: string;
  mimeType: string;
  data: string;
}

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_FILE_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "text/csv",
]);

const MAX_ATTACHMENTS = 3;
const MAX_ATTACHMENT_BASE64_LEN = 11_000_000; // ~8 MB binary
const MAX_TEXT_FILE_CHARS = 12_000;

function sanitizeFileName(rawName: unknown, fallback: string): string {
  if (typeof rawName !== "string") return fallback;
  const cleaned = rawName
    .replace(/[/\\:*?"<>|\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
  return cleaned || fallback;
}

function parseAttachments(
  raw: unknown,
  language: LanguageCode,
): { ok: true; attachments: ValidatedAttachment[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, attachments: [] };
  }
  if (!Array.isArray(raw)) {
    return {
      ok: false,
      error:
        language === "te"
          ? "జత చేసిన ఫైళ్ల ఫార్మాట్ సరైనది కాదు."
          : "Invalid attachments format.",
    };
  }
  if (raw.length > MAX_ATTACHMENTS) {
    return {
      ok: false,
      error:
        language === "te"
          ? "ఒక్కో సందేశానికి గరిష్టంగా 3 ఫోటోలు లేదా ఫైళ్లను మాత్రమే జత చేయవచ్చు."
          : "You can attach up to 3 photos or files per message.",
    };
  }

  const validated: ValidatedAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return {
        ok: false,
        error:
          language === "te"
            ? "జత చేసిన ఫైల్ చదవలేకపోయాము."
            : "One of the attached files could not be read.",
      };
    }
    const obj = item as Record<string, unknown>;
    const mimeType =
      typeof obj.mimeType === "string" ? obj.mimeType.split(";")[0].trim().toLowerCase() : "";

    const isImage = ALLOWED_IMAGE_MIMES.has(mimeType);
    const isFile = ALLOWED_FILE_MIMES.has(mimeType);
    if (!isImage && !isFile) {
      return {
        ok: false,
        error:
          language === "te"
            ? "ఈ ఫైల్ రకానికి మద్దతు లేదు. దయచేసి JPG, PNG, WebP ఫోటోలు లేదా PDF, TXT, CSV ఫైళ్లను అప్‌లోడ్ చేయండి."
            : "Unsupported file type. Please upload JPG, PNG, WebP, or GIF photos, or PDF, TXT, or CSV files.",
      };
    }

    const rawData = typeof obj.data === "string" ? obj.data.replace(/\s+/g, "") : "";
    if (!rawData || rawData.length > MAX_ATTACHMENT_BASE64_LEN || !/^[A-Za-z0-9+/=]+$/.test(rawData)) {
      return {
        ok: false,
        error:
          language === "te"
            ? "జత చేసిన ఫైల్ చాలా పెద్దదిగా ఉంది (ఒక్కో ఫైల్ గరిష్టంగా 8 MB) లేదా చదవలేకపోయాము."
            : "An attached file is too large (max 8 MB each) or unreadable.",
      };
    }

    validated.push({
      name: sanitizeFileName(obj.name, isImage ? "photo.jpg" : "document"),
      mimeType,
      data: rawData,
    });
  }

  return { ok: true, attachments: validated };
}

type GeminiContentPart =
  | { text: string }
  | { inlineData: { mimeType: string; data: string } };

function buildUserTurnParts(
  rawQuestion: string,
  attachments: ValidatedAttachment[],
  language: LanguageCode,
): GeminiContentPart[] {
  const parts: GeminiContentPart[] = [];

  for (const att of attachments) {
    if (att.mimeType === "text/plain" || att.mimeType === "text/csv") {
      const decoded = Buffer.from(att.data, "base64")
        .toString("utf8")
        .replace(/\u0000/g, "")
        .trim()
        .slice(0, MAX_TEXT_FILE_CHARS);
      if (decoded) {
        parts.push({
          text: `[Attached file: ${att.name}]\n${decoded}`,
        });
      }
    } else {
      parts.push({
        inlineData: {
          mimeType: att.mimeType,
          data: att.data,
        },
      });
    }
  }

  if (rawQuestion) {
    parts.push({ text: rawQuestion });
  } else {
    parts.push({
      text:
        language === "te"
          ? "జత చేసిన వ్యవసాయ ఫోటో లేదా ఫైల్‌ను జాగ్రత్తగా పరిశీలించి, స్పష్టమైన మరియు ఉపయోగకరమైన వ్యవసాయ సూచనలు ఇవ్వండి."
          : "Please carefully examine the attached farming photo(s) or file(s) and provide clear, practical agricultural guidance.",
    });
  }

  return parts;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "Farm AI" });
  });

  // Email & Password Credential Authentication (works immediately out of the box)
  app.post("/api/auth/signup", handleCredentialSignup);
  app.post("/api/auth/login", handleCredentialLogin);

  // Authenticated Farm Profile, Chat History, and RAG Memory routes for credential accounts
  app.get("/api/farm/data", requireCredentialAuth, handleGetFarmData);
  app.put("/api/farm/profile", requireCredentialAuth, handleUpdateFarmProfile);
  app.post("/api/farm/messages", requireCredentialAuth, handleSaveFarmMessage);
  app.delete("/api/farm/messages", requireCredentialAuth, handleClearFarmMessages);
  app.post("/api/farm/memories", requireCredentialAuth, handleSaveFarmMemory);
  app.delete("/api/farm/memories", requireCredentialAuth, handleClearFarmMemories);
  app.delete("/api/farm/memories/:memoryId", requireCredentialAuth, handleDeleteFarmMemory);

  // Semantic embedding endpoint for personalized RAG over previous chats
  app.post("/api/embed", async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!rawText) {
      res.status(400).json({ error: "Text is required for embedding." });
      return;
    }

    const boundedText = rawText.slice(0, 2000);
    try {
      const ai = getGeminiClient();
      const result = await withRetry(
        () =>
          ai.models.embedContent({
            model: "gemini-embedding-2",
            contents: boundedText,
            config: { outputDimensionality: 256 },
          }),
        2,
      );

      const values = result.embeddings?.[0]?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new Error("EMPTY_EMBEDDING");
      }

      // Normalize float precision slightly to keep Firestore vector docs compact
      const compactVector = values.slice(0, 256).map((n) => Math.round(n * 1e5) / 1e5);
      res.json({ embedding: compactVector });
    } catch (error) {
      console.error("[/api/embed] Error:", error);
      res.status(503).json({ error: "Could not compute semantic embedding right now." });
    }
  });

  // Fast real-time streaming endpoint with RAG context + farm profile personalization
  app.post("/api/ask-stream", async (req: Request, res: Response) => {
    const rawQuestion = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    const language: LanguageCode = req.body?.language === "te" ? "te" : "en";
    const history = parseHistory(req.body?.history);
    const farmProfile = sanitizeProfile(req.body?.farmProfile);
    const ragMemories = sanitizeRagMemories(req.body?.ragMemories);

    const parsedAttachments = parseAttachments(req.body?.attachments, language);
    if (!parsedAttachments.ok) {
      res.status(400).json({ error: parsedAttachments.error });
      return;
    }
    const attachments = parsedAttachments.attachments;

    if (!rawQuestion && attachments.length === 0) {
      res.status(400).json({
        error:
          language === "te"
            ? "దయచేసి ఒక వ్యవసాయ ప్రశ్నను అడగండి లేదా ఫోటో/ఫైల్ జత చేయండి."
            : "Please ask a farming question or attach a photo or file first.",
      });
      return;
    }

    if (rawQuestion.length > 2000) {
      res.status(400).json({
        error:
          language === "te"
            ? "ప్రశ్న చాలా పొడవుగా ఉంది. దయచేసి కొంచెం క్లుప్తంగా అడగండి."
            : "Your question is a bit too long. Please shorten it and try again.",
      });
      return;
    }

    const contents = [
      ...history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content.slice(0, 1200) }],
      })),
      {
        role: "user",
        parts: buildUserTurnParts(rawQuestion, attachments, language),
      },
    ];

    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const sendEvent = (event: string, data: unknown) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const ai = getGeminiClient();
      let lastError: unknown;
      let succeeded = false;

      for (let idx = 0; idx < QA_MODEL_PLAN.length; idx++) {
        const { model, thinkingLevel } = QA_MODEL_PLAN[idx];
        let emittedAnyAnswerText = false;

        try {
          const stream = await ai.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction: buildStreamSystemInstruction(language, farmProfile, ragMemories),
              thinkingConfig: { thinkingLevel },
            },
          });

          let pending = "";
          let inMeta = false;
          let fullAnswer = "";
          let metaBuffer = "";

          for await (const chunk of stream) {
            const text = chunk.text ?? "";
            if (!text) continue;

            if (inMeta) {
              metaBuffer += text;
              continue;
            }

            pending += text;
            const delimIdx = pending.indexOf(META_DELIMITER);
            if (delimIdx !== -1) {
              const before = pending.slice(0, delimIdx);
              if (before) {
                fullAnswer += before;
                emittedAnyAnswerText = true;
                sendEvent("chunk", { text: before });
              }
              metaBuffer += pending.slice(delimIdx + META_DELIMITER.length);
              pending = "";
              inMeta = true;
            } else {
              const safeLen = pending.length - META_DELIMITER.length;
              if (safeLen > 0) {
                const toEmit = pending.slice(0, safeLen);
                fullAnswer += toEmit;
                emittedAnyAnswerText = true;
                sendEvent("chunk", { text: toEmit });
                pending = pending.slice(safeLen);
              }
            }
          }

          if (!inMeta && pending) {
            fullAnswer += pending;
            emittedAnyAnswerText = true;
            sendEvent("chunk", { text: pending });
          }

          const cleanAnswer = fullAnswer.replace(/[*#]/g, "").trim();
          if (!cleanAnswer) {
            throw new Error("EMPTY_RESPONSE");
          }

          const meta = parseStreamMetadata(metaBuffer, language);
          sendEvent("done", {
            answer: cleanAnswer,
            spokenSummary: buildSpokenSummary(cleanAnswer),
            topic: meta.topic,
            cautionNote: meta.cautionNote,
            followUpQuestions: meta.followUpQuestions,
            ragUsedCount: ragMemories.length,
          });
          succeeded = true;
          break;
        } catch (err: unknown) {
          lastError = err;
          console.error(`[/api/ask-stream] Attempt ${idx + 1} (${model}) failed:`, err);
          const status = getErrorStatus(err);
          const canRetry = !emittedAnyAnswerText && (status === 429 || status === 503 || status >= 500);
          if (!canRetry || idx === QA_MODEL_PLAN.length - 1) {
            throw err;
          }
          await sleep(300 * (idx + 1));
        }
      }

      if (!succeeded && lastError) {
        throw lastError;
      }
    } catch (error) {
      const { message } = classifyGeminiError(error, language);
      sendEvent("error", { error: message });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Standard JSON endpoint (fast multi-model failover + RAG support)
  app.post("/api/ask", async (req: Request, res: Response) => {
    const rawQuestion = typeof req.body?.question === "string" ? req.body.question.trim() : "";
    const language: LanguageCode = req.body?.language === "te" ? "te" : "en";
    const history = parseHistory(req.body?.history);
    const farmProfile = sanitizeProfile(req.body?.farmProfile);
    const ragMemories = sanitizeRagMemories(req.body?.ragMemories);

    const parsedAttachments = parseAttachments(req.body?.attachments, language);
    if (!parsedAttachments.ok) {
      res.status(400).json({ error: parsedAttachments.error });
      return;
    }
    const attachments = parsedAttachments.attachments;

    if (!rawQuestion && attachments.length === 0) {
      res.status(400).json({
        error:
          language === "te"
            ? "దయచేసి ఒక వ్యవసాయ ప్రశ్నను అడగండి లేదా ఫోటో/ఫైల్ జత చేయండి."
            : "Please ask a farming question or attach a photo or file first.",
      });
      return;
    }

    if (rawQuestion.length > 2000) {
      res.status(400).json({
        error:
          language === "te"
            ? "ప్రశ్న చాలా పొడవుగా ఉంది. దయచేసి కొంచెం క్లుప్తంగా అడగండి."
            : "Your question is a bit too long. Please shorten it and try again.",
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const contents = [
        ...history.map((turn) => ({
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: turn.content.slice(0, 1200) }],
        })),
        {
          role: "user",
          parts: buildUserTurnParts(rawQuestion, attachments, language),
        },
      ];

      let rawText = "";
      let lastErr: unknown;

      for (let idx = 0; idx < QA_MODEL_PLAN.length; idx++) {
        const { model, thinkingLevel } = QA_MODEL_PLAN[idx];
        try {
          const response = await ai.models.generateContent({
            model,
            contents,
            config: {
              systemInstruction: buildJsonSystemInstruction(language, farmProfile, ragMemories),
              thinkingConfig: { thinkingLevel },
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  answer: { type: Type.STRING },
                  spokenSummary: { type: Type.STRING },
                  topic: { type: Type.STRING },
                  cautionNote: { type: Type.STRING },
                  followUpQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["answer", "spokenSummary", "topic", "cautionNote", "followUpQuestions"],
              },
            },
          });
          rawText = (response.text ?? "").trim();
          if (rawText) break;
        } catch (err) {
          lastErr = err;
          console.error(`[/api/ask] Attempt ${idx + 1} (${model}) failed:`, err);
          const status = getErrorStatus(err);
          if ((status !== 429 && status < 500) || idx === QA_MODEL_PLAN.length - 1) {
            throw err;
          }
          await sleep(300 * (idx + 1));
        }
      }

      if (!rawText) {
        throw lastErr ?? new Error("EMPTY_RESPONSE");
      }

      let parsed: FarmAnswerPayload;
      try {
        parsed = JSON.parse(rawText) as FarmAnswerPayload;
      } catch {
        parsed = {
          answer: rawText,
          spokenSummary: buildSpokenSummary(rawText),
          topic: "General Farming",
          cautionNote: defaultCaution(language),
          followUpQuestions: [],
        };
      }

      const normalizedTopic = VALID_TOPICS.has(parsed.topic) ? parsed.topic : "General Farming";
      const followUps = Array.isArray(parsed.followUpQuestions)
        ? parsed.followUpQuestions
            .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
            .slice(0, 3)
        : [];

      res.json({
        answer: (parsed.answer || "").replace(/[*#]/g, "").trim(),
        spokenSummary: (parsed.spokenSummary || buildSpokenSummary(parsed.answer || "")).trim(),
        topic: normalizedTopic,
        cautionNote: (parsed.cautionNote || "").trim(),
        followUpQuestions: followUps,
        ragUsedCount: ragMemories.length,
      });
    } catch (error) {
      console.error("[/api/ask] Final error:", error);
      const { status, message } = classifyGeminiError(error, language);
      res.status(status).json({ error: message });
    }
  });

  // Audio transcription using v1beta gemini-3.5-transcribe with fast failover
  app.post("/api/transcribe", async (req: Request, res: Response) => {
    const audioBase64 = typeof req.body?.audioBase64 === "string" ? req.body.audioBase64 : "";
    const mimeType =
      typeof req.body?.mimeType === "string" && req.body.mimeType.startsWith("audio/")
        ? req.body.mimeType.split(";")[0]
        : "audio/webm";
    const language: LanguageCode = req.body?.language === "te" ? "te" : "en";

    if (!audioBase64 || audioBase64.length < 100) {
      res.status(400).json({
        error:
          language === "te"
            ? "మాట స్పష్టంగా రికార్డ్ కాలేదు. దయచేసి మైక్రోఫోన్ దగ్గరగా మాట్లాడండి."
            : "No clear speech was recorded. Please try speaking closer to the microphone.",
      });
      return;
    }

    try {
      const betaAi = getBetaClient();
      const prompt =
        language === "te"
          ? "Transcribe this farmer's spoken question accurately in Telugu script (తెలుగు). Return ONLY the transcribed question text with no labels, timestamps, quotes, or commentary. If there is only silence or noise with no speech, return an empty string."
          : "Transcribe this farmer's spoken question accurately in clear English. Return ONLY the transcribed question text with no labels, timestamps, quotes, or commentary. If there is only silence or noise with no speech, return an empty string.";

      const transcribeModels = ["gemini-3.5-transcribe", "gemini-3.5-flash-lite"];
      let transcript = "";
      let lastErr: unknown;

      for (let i = 0; i < transcribeModels.length; i++) {
        const model = transcribeModels[i];
        try {
          const response = await withRetry(
            () =>
              betaAi.models.generateContent({
                model,
                contents: {
                  parts: [
                    {
                      inlineData: {
                        mimeType,
                        data: audioBase64,
                      },
                    },
                    { text: prompt },
                  ],
                },
              }),
            2,
          );
          transcript = (response.text ?? "")
            .trim()
            .replace(/^["']|["']$/g, "")
            .replace(/^\d{2}:\d{2}$/, "")
            .trim();
          break;
        } catch (err) {
          lastErr = err;
          console.error(`[/api/transcribe] Model ${model} failed:`, err);
          if (i === transcribeModels.length - 1) throw err;
        }
      }

      if (!transcript) {
        if (lastErr) {
          console.warn("[/api/transcribe] Empty transcript after fallback");
        }
        res.status(422).json({
          error:
            language === "te"
              ? "మీ మాటలు వినిపించలేదు. దయచేసి మళ్ళీ స్పష్టంగా మాట్లాడండి లేదా టైప్ చేయండి."
              : "We couldn't hear a clear question. Please try speaking again or type your question below.",
        });
        return;
      }

      res.json({ transcript });
    } catch (error) {
      console.error("[/api/transcribe] Final error:", error);
      const { status, message } = classifyGeminiError(error, language);
      res.status(status).json({ error: message });
    }
  });

  // High-clarity natural TTS using v1beta gemini-3.8-flash-lite-tts with fast WAV LRU cache
  const ttsAudioCache = new Map<string, Buffer>();
  const MAX_TTS_CACHE_ITEMS = 40;

  const sendCachedOrFreshWav = (req: Request, res: Response, wavBuffer: Buffer) => {
    const wantsBinary = (req.headers.accept || "").includes("audio/wav");
    if (wantsBinary) {
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "private, max-age=300");
      res.send(wavBuffer);
      return;
    }
    res.json({
      audioBase64: wavBuffer.toString("base64"),
      mimeType: "audio/wav",
    });
  };

  app.post("/api/tts", async (req: Request, res: Response) => {
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const language: LanguageCode = req.body?.language === "te" ? "te" : "en";

    if (!rawText) {
      res.status(400).json({ error: "Text is required for speech playback." });
      return;
    }

    const speakText = rawText.replace(/[*#_`]/g, "").replace(/\s+/g, " ").trim().slice(0, 520);
    const cacheKey = `${language}:${speakText}`;
    const cached = ttsAudioCache.get(cacheKey);
    if (cached) {
      sendCachedOrFreshWav(req, res, cached);
      return;
    }

    try {
      const ttsAi = getBetaClient();
      const style =
        language === "te"
          ? "Warm, clear, brisk Telugu agricultural advisor speaking naturally"
          : "Warm, clear, brisk agricultural advisor speaking naturally";

      const response = await ttsAi.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: speakText,
                speechMetadata: {
                  style,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: "Kore" },
            },
          },
        },
      });

      const audioBase64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!audioBase64) {
        throw new Error("EMPTY_TTS_AUDIO");
      }

      const wavBuffer = Buffer.from(audioBase64, "base64");
      if (ttsAudioCache.size >= MAX_TTS_CACHE_ITEMS) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, wavBuffer);

      sendCachedOrFreshWav(req, res, wavBuffer);
    } catch (error) {
      console.error("[/api/tts] Error:", error);
      const { status, message } = classifyGeminiError(error, language);
      res.status(status).json({ error: message });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const disableHmr = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Farm AI running at http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start Farm AI server:", err);
  process.exit(1);
});
