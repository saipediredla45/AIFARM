import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { NextFunction, Request, Response } from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, ".farmvoice-data");
const STORE_PATH = path.resolve(DATA_DIR, "store.json");

// Ephemeral fallback secret stays strictly in memory if SESSION_SECRET is unset
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString("hex");

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type LanguageCode = "en" | "te";

export interface StoredCredentialUser {
  uid: string;
  email: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  createdAtMs: number;
}

export interface StoredFarmProfile {
  uid: string;
  displayName: string;
  preferredLanguage: LanguageCode;
  farmRegion: string;
  soilType: string;
  primaryCrops: string;
  irrigationType: string;
  updatedAtMs: number;
}

export interface StoredChatMessage {
  id: string;
  uid: string;
  role: "user" | "assistant";
  content: string;
  spokenSummary: string;
  topic: string;
  cautionNote: string;
  followUpQuestions: string[];
  language: LanguageCode;
  inputMode: "voice" | "text";
  ragUsedCount: number;
  createdAtMs: number;
}

export interface StoredFarmMemory {
  id: string;
  uid: string;
  question: string;
  answerSummary: string;
  topic: string;
  language: LanguageCode;
  embedding: number[];
  createdAtMs: number;
}

interface DataStoreSchema {
  users: Record<string, StoredCredentialUser>;
  emailToUid: Record<string, string>;
  profiles: Record<string, StoredFarmProfile>;
  messages: Record<string, StoredChatMessage[]>;
  memories: Record<string, StoredFarmMemory[]>;
}

const VALID_TOPICS = new Set([
  "Crop Selection",
  "Soil Preparation",
  "Irrigation",
  "Fertilizers",
  "Pest Management",
  "General Farming",
]);

function emptyStore(): DataStoreSchema {
  return {
    users: {},
    emailToUid: {},
    profiles: {},
    messages: {},
    memories: {},
  };
}

function assertSafeStorePath(targetPath: string): void {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Unsafe storage path");
  }
}

let memoryStore: DataStoreSchema | null = null;

function loadStore(): DataStoreSchema {
  if (memoryStore) return memoryStore;
  try {
    assertSafeStorePath(STORE_PATH);
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw) as Partial<DataStoreSchema>;
      memoryStore = {
        users: parsed.users ?? {},
        emailToUid: parsed.emailToUid ?? {},
        profiles: parsed.profiles ?? {},
        messages: parsed.messages ?? {},
        memories: parsed.memories ?? {},
      };
      return memoryStore;
    }
  } catch (err) {
    console.error("[credentialStore] Failed to load store, starting fresh:", err);
  }
  memoryStore = emptyStore();
  return memoryStore;
}

function persistStore(store: DataStoreSchema): void {
  try {
    assertSafeStorePath(STORE_PATH);
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
    const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.tmp`);
    assertSafeStorePath(tmpPath);
    fs.writeFileSync(tmpPath, JSON.stringify(store), { encoding: "utf8", mode: 0o600 });
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error("[credentialStore] Failed to write store:", err);
  }
}

// Simple in-memory rate limit for auth endpoints
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function checkAuthRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 20) {
    return false;
  }
  entry.count += 1;
  return true;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

interface TokenPayload {
  uid: string;
  email: string;
  exp: number;
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as TokenPayload;
    if (!parsed.uid || !parsed.email || typeof parsed.exp !== "number") return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    uid: string;
    email: string;
    displayName: string;
  };
}

export function requireCredentialAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required." });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "Session expired or invalid. Please log in again." });
    return;
  }

  const store = loadStore();
  const user = store.users[payload.uid];
  if (!user) {
    res.status(401).json({ error: "Account not found. Please log in again." });
    return;
  }

  req.authUser = {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
  };
  next();
}

function clamp(val: unknown, max: number): string {
  return typeof val === "string" ? val.trim().slice(0, max) : "";
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 200;
}

export function handleCredentialSignup(req: Request, res: Response): void {
  const language: LanguageCode = req.body?.language === "te" ? "te" : "en";
  const clientIp = req.ip || "unknown";
  if (!checkAuthRateLimit(`signup:${clientIp}`)) {
    res.status(429).json({
      error:
        language === "te"
          ? "చాలా సార్లు ప్రయత్నించారు. దయచేసి ఒక్క నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి."
          : "Too many signup attempts. Please wait a minute and try again.",
    });
    return;
  }

  const email = clamp(req.body?.email, 200).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const displayName = clamp(req.body?.displayName, 100) || email.split("@")[0] || "Farmer";

  if (!isValidEmail(email)) {
    res.status(400).json({
      error:
        language === "te"
          ? "దయచేసి సరైన ఈమెయిల్ చిరునామాను నమోదు చేయండి."
          : "Please enter a valid email address.",
    });
    return;
  }

  if (password.length < 6 || password.length > 128) {
    res.status(400).json({
      error:
        language === "te"
          ? "పాస్‌వర్డ్ కనీసం 6 అక్షరాలు ఉండాలి."
          : "Password must be between 6 and 128 characters.",
    });
    return;
  }

  const store = loadStore();
  if (store.emailToUid[email]) {
    res.status(409).json({
      error:
        language === "te"
          ? "ఈ ఈమెయిల్‌తో ఇప్పటికే ఖాతా ఉంది. దయచేసి లాగిన్ చేయండి."
          : "An account with this email already exists. Please switch to Log In.",
    });
    return;
  }

  const uid = `cred_${crypto.randomBytes(12).toString("hex")}`;
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashPassword(password, salt);
  const now = Date.now();

  const newUser: StoredCredentialUser = {
    uid,
    email,
    displayName,
    salt,
    passwordHash,
    createdAtMs: now,
  };

  const newProfile: StoredFarmProfile = {
    uid,
    displayName,
    preferredLanguage: language,
    farmRegion: "",
    soilType: "",
    primaryCrops: "",
    irrigationType: "",
    updatedAtMs: now,
  };

  store.users[uid] = newUser;
  store.emailToUid[email] = uid;
  store.profiles[uid] = newProfile;
  store.messages[uid] = [];
  store.memories[uid] = [];
  persistStore(store);

  const token = signToken({ uid, email, exp: now + TOKEN_TTL_MS });
  res.status(201).json({
    token,
    user: {
      uid,
      email,
      displayName,
      emailVerified: true,
      provider: "credentials",
    },
    profile: newProfile,
    messages: [],
    memories: [],
  });
}

export function handleCredentialLogin(req: Request, res: Response): void {
  const language: LanguageCode = req.body?.language === "te" ? "te" : "en";
  const clientIp = req.ip || "unknown";
  if (!checkAuthRateLimit(`login:${clientIp}`)) {
    res.status(429).json({
      error:
        language === "te"
          ? "చాలా సార్లు ప్రయత్నించారు. దయచేసి ఒక్క నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి."
          : "Too many login attempts. Please wait a minute and try again.",
    });
    return;
  }

  const email = clamp(req.body?.email, 200).toLowerCase();
  const password = typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    res.status(400).json({
      error:
        language === "te"
          ? "దయచేసి ఈమెయిల్ మరియు పాస్‌వర్డ్ రెండూ నమోదు చేయండి."
          : "Please enter both your email and password.",
    });
    return;
  }

  const store = loadStore();
  const uid = store.emailToUid[email];
  const user = uid ? store.users[uid] : undefined;

  if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
    res.status(401).json({
      error:
        language === "te"
          ? "ఈమెయిల్ లేదా పాస్‌వర్డ్ తప్పుగా ఉంది. దయచేసి మళ్ళీ తనిఖీ చేయండి."
          : "Incorrect email or password. Please check your credentials or sign up.",
    });
    return;
  }

  const profile = store.profiles[user.uid] ?? {
    uid: user.uid,
    displayName: user.displayName,
    preferredLanguage: language,
    farmRegion: "",
    soilType: "",
    primaryCrops: "",
    irrigationType: "",
    updatedAtMs: Date.now(),
  };

  const token = signToken({
    uid: user.uid,
    email: user.email,
    exp: Date.now() + TOKEN_TTL_MS,
  });

  res.json({
    token,
    user: {
      uid: user.uid,
      email: user.email,
      displayName: profile.displayName || user.displayName,
      emailVerified: true,
      provider: "credentials",
    },
    profile,
    messages: (store.messages[user.uid] ?? []).slice(-40),
    memories: (store.memories[user.uid] ?? []).slice(0, 50),
  });
}

export function handleGetFarmData(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const store = loadStore();
  const user = store.users[uid];
  const profile = store.profiles[uid] ?? {
    uid,
    displayName: user?.displayName || "Farmer",
    preferredLanguage: "en" as LanguageCode,
    farmRegion: "",
    soilType: "",
    primaryCrops: "",
    irrigationType: "",
    updatedAtMs: Date.now(),
  };

  res.json({
    profile,
    messages: (store.messages[uid] ?? []).slice(-40),
    memories: (store.memories[uid] ?? []).slice(0, 50),
  });
}

export function handleUpdateFarmProfile(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const store = loadStore();
  const updated: StoredFarmProfile = {
    uid,
    displayName: clamp(req.body?.displayName, 100) || req.authUser!.displayName,
    preferredLanguage: req.body?.preferredLanguage === "te" ? "te" : "en",
    farmRegion: clamp(req.body?.farmRegion, 120),
    soilType: clamp(req.body?.soilType, 80),
    primaryCrops: clamp(req.body?.primaryCrops, 200),
    irrigationType: clamp(req.body?.irrigationType, 80),
    updatedAtMs: Date.now(),
  };

  store.profiles[uid] = updated;
  if (store.users[uid]) {
    store.users[uid].displayName = updated.displayName;
  }
  persistStore(store);
  res.json({ profile: updated });
}

export function handleSaveFarmMessage(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const content = clamp(req.body?.content, 6000);
  if (!content) {
    res.status(400).json({ error: "Message content is required." });
    return;
  }

  const rawId = clamp(req.body?.id, 128);
  const safeId = /^[a-zA-Z0-9_-]+$/.test(rawId)
    ? rawId
    : `msg_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const rawTopic = clamp(req.body?.topic, 60);
  const topic = VALID_TOPICS.has(rawTopic) ? rawTopic : "General Farming";
  const followUps = Array.isArray(req.body?.followUpQuestions)
    ? req.body.followUpQuestions
        .filter((q: unknown): q is string => typeof q === "string" && q.trim().length > 0)
        .map((q: string) => q.trim().slice(0, 220))
        .slice(0, 3)
    : [];

  const msg: StoredChatMessage = {
    id: safeId,
    uid,
    role: req.body?.role === "assistant" ? "assistant" : "user",
    content,
    spokenSummary: clamp(req.body?.spokenSummary, 1000),
    topic,
    cautionNote: clamp(req.body?.cautionNote, 600),
    followUpQuestions: followUps,
    language: req.body?.language === "te" ? "te" : "en",
    inputMode: req.body?.inputMode === "voice" ? "voice" : "text",
    ragUsedCount: Math.max(0, Math.min(10, Number(req.body?.ragUsedCount) || 0)),
    createdAtMs: Date.now(),
  };

  const store = loadStore();
  const list = store.messages[uid] ?? [];
  const nextList = [...list.filter((m) => m.id !== safeId), msg].slice(-40);
  store.messages[uid] = nextList;
  persistStore(store);
  res.status(201).json({ message: msg });
}

export function handleClearFarmMessages(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const store = loadStore();
  store.messages[uid] = [];
  persistStore(store);
  res.json({ ok: true });
}

export function handleSaveFarmMemory(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const question = clamp(req.body?.question, 1000);
  const answerSummary = clamp(req.body?.answerSummary, 1000);
  if (!question || !answerSummary) {
    res.status(400).json({ error: "Question and answer summary are required." });
    return;
  }

  const rawTopic = clamp(req.body?.topic, 60);
  const topic = VALID_TOPICS.has(rawTopic) ? rawTopic : "General Farming";
  const embedding = Array.isArray(req.body?.embedding)
    ? req.body.embedding
        .filter((n: unknown): n is number => typeof n === "number" && Number.isFinite(n))
        .slice(0, 256)
    : [0];

  const memory: StoredFarmMemory = {
    id: `mem_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
    uid,
    question,
    answerSummary,
    topic,
    language: req.body?.language === "te" ? "te" : "en",
    embedding: embedding.length > 0 ? embedding : [0],
    createdAtMs: Date.now(),
  };

  const store = loadStore();
  const existing = store.memories[uid] ?? [];
  store.memories[uid] = [memory, ...existing].slice(0, 50);
  persistStore(store);
  res.status(201).json({ memory });
}

export function handleDeleteFarmMemory(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const memoryId = clamp(req.params?.memoryId, 128);
  const store = loadStore();
  const existing = store.memories[uid] ?? [];
  store.memories[uid] = existing.filter((m) => m.id !== memoryId);
  persistStore(store);
  res.json({ ok: true });
}

export function handleClearFarmMemories(req: AuthenticatedRequest, res: Response): void {
  const uid = req.authUser!.uid;
  const store = loadStore();
  store.memories[uid] = [];
  persistStore(store);
  res.json({ ok: true });
}
