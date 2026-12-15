import {
  AppAuthUser,
  ChatMessage,
  FarmerProfile,
  FarmingTopic,
  FarmMemory,
  LanguageCode,
} from "../types/farm";

interface RawStoredMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  spokenSummary?: string;
  topic?: string;
  cautionNote?: string;
  followUpQuestions?: string[];
  language?: LanguageCode;
  inputMode?: "voice" | "text";
  ragUsedCount?: number;
  createdAtMs: number;
}

interface RawStoredMemory {
  id: string;
  uid: string;
  question: string;
  answerSummary: string;
  topic: string;
  language?: LanguageCode;
  embedding: number[];
  createdAtMs: number;
}

export interface CredentialAuthResult {
  token: string;
  user: AppAuthUser;
  profile: FarmerProfile;
  messages: ChatMessage[];
  memories: FarmMemory[];
}

const VALID_TOPICS = new Set<FarmingTopic>([
  "Crop Selection",
  "Soil Preparation",
  "Irrigation",
  "Fertilizers",
  "Pest Management",
  "General Farming",
]);

function mapStoredMessage(raw: RawStoredMessage): ChatMessage {
  const createdAtMs = raw.createdAtMs || Date.now();
  const topic = VALID_TOPICS.has(raw.topic as FarmingTopic)
    ? (raw.topic as FarmingTopic)
    : "General Farming";
  return {
    id: raw.id,
    role: raw.role === "assistant" ? "assistant" : "user",
    content: raw.content,
    spokenSummary: raw.spokenSummary || "",
    topic,
    cautionNote: raw.cautionNote || "",
    followUpQuestions: Array.isArray(raw.followUpQuestions) ? raw.followUpQuestions.slice(0, 3) : [],
    language: raw.language === "te" ? "te" : "en",
    inputMode: raw.inputMode === "voice" ? "voice" : "text",
    ragUsedCount: typeof raw.ragUsedCount === "number" ? raw.ragUsedCount : 0,
    createdAtMs,
    timestamp: new Date(createdAtMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  };
}

function mapStoredMemory(raw: RawStoredMemory): FarmMemory {
  const createdAtMs = raw.createdAtMs || Date.now();
  const topic = VALID_TOPICS.has(raw.topic as FarmingTopic)
    ? (raw.topic as FarmingTopic)
    : "General Farming";
  return {
    id: raw.id,
    uid: raw.uid,
    question: raw.question,
    answerSummary: raw.answerSummary,
    topic,
    language: raw.language === "te" ? "te" : "en",
    embedding: Array.isArray(raw.embedding) ? raw.embedding : [],
    createdAtMs,
    dateLabel: new Date(createdAtMs).toLocaleDateString([], { month: "short", day: "numeric" }),
  };
}

export async function signupWithCredentials(params: {
  displayName: string;
  email: string;
  password: string;
  language: LanguageCode;
}): Promise<CredentialAuthResult> {
  const response = await fetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    user?: AppAuthUser;
    profile?: FarmerProfile;
    messages?: RawStoredMessage[];
    memories?: RawStoredMemory[];
    error?: string;
  };
  if (!response.ok || !data.token || !data.user || !data.profile) {
    throw new Error(data.error || "Could not create account. Please try again.");
  }
  return {
    token: data.token,
    user: data.user,
    profile: data.profile,
    messages: (data.messages ?? []).map(mapStoredMessage),
    memories: (data.memories ?? []).map(mapStoredMemory),
  };
}

export async function loginWithCredentials(params: {
  email: string;
  password: string;
  language: LanguageCode;
}): Promise<CredentialAuthResult> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = (await response.json().catch(() => ({}))) as {
    token?: string;
    user?: AppAuthUser;
    profile?: FarmerProfile;
    messages?: RawStoredMessage[];
    memories?: RawStoredMemory[];
    error?: string;
  };
  if (!response.ok || !data.token || !data.user || !data.profile) {
    throw new Error(data.error || "Incorrect email or password.");
  }
  return {
    token: data.token,
    user: data.user,
    profile: data.profile,
    messages: (data.messages ?? []).map(mapStoredMessage),
    memories: (data.memories ?? []).map(mapStoredMemory),
  };
}

export async function saveCredentialProfileApi(
  token: string,
  updates: Omit<FarmerProfile, "uid">,
): Promise<FarmerProfile> {
  const response = await fetch("/api/farm/profile", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  const data = (await response.json().catch(() => ({}))) as {
    profile?: FarmerProfile;
    error?: string;
  };
  if (!response.ok || !data.profile) {
    throw new Error(data.error || "Could not save farm profile.");
  }
  return data.profile;
}

export async function saveCredentialMessageApi(token: string, message: ChatMessage): Promise<void> {
  await fetch("/api/farm/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(message),
  });
}

export async function clearCredentialMessagesApi(token: string): Promise<void> {
  await fetch("/api/farm/messages", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function saveCredentialMemoryApi(
  token: string,
  entry: {
    question: string;
    answerSummary: string;
    topic: FarmingTopic;
    language: LanguageCode;
    embedding: number[];
  },
): Promise<FarmMemory> {
  const response = await fetch("/api/farm/memories", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(entry),
  });
  const data = (await response.json().catch(() => ({}))) as {
    memory?: RawStoredMemory;
    error?: string;
  };
  if (!response.ok || !data.memory) {
    throw new Error(data.error || "Could not save chat history.");
  }
  return mapStoredMemory(data.memory);
}

export async function deleteCredentialMemoryApi(token: string, memoryId: string): Promise<void> {
  const response = await fetch(`/api/farm/memories/${encodeURIComponent(memoryId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error("Could not delete saved chat.");
  }
}

export async function clearCredentialMemoriesApi(token: string): Promise<void> {
  const response = await fetch("/api/farm/memories", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error("Could not delete saved chats.");
  }
}
