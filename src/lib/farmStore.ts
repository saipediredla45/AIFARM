import { User } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { ChatMessage, FarmerProfile, FarmingTopic, FarmMemory, LanguageCode } from "../types/farm";
import { db, handleFirestoreError, OperationType } from "./firebase";

const VALID_TOPICS = new Set<FarmingTopic>([
  "Crop Selection",
  "Soil Preparation",
  "Irrigation",
  "Fertilizers",
  "Pest Management",
  "General Farming",
]);

function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? "").trim().slice(0, maxLen);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).replace(/[^a-z0-9]/g, "").slice(0, 8);
  return `${prefix}_${Date.now()}_${rand || "item"}`;
}

function formatDateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString([], { month: "short", day: "numeric" });
}

function formatTimeLabel(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "number" && Number.isFinite(val)) return val;
  return Date.now();
}

export async function ensureFarmerProfile(
  user: User,
  preferredLanguage: LanguageCode,
): Promise<FarmerProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: user.uid,
        displayName: clampStr(data.displayName, 100),
        preferredLanguage: data.preferredLanguage === "te" ? "te" : "en",
        farmRegion: clampStr(data.farmRegion, 120),
        soilType: clampStr(data.soilType, 80),
        primaryCrops: clampStr(data.primaryCrops, 200),
        irrigationType: clampStr(data.irrigationType, 80),
      };
    }

    const defaultProfile: FarmerProfile = {
      uid: user.uid,
      displayName: clampStr(user.displayName || user.email?.split("@")[0] || "Farmer", 100),
      preferredLanguage,
      farmRegion: "",
      soilType: "",
      primaryCrops: "",
      irrigationType: "",
    };

    await setDoc(ref, {
      ...defaultProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return defaultProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateFarmerProfile(
  uid: string,
  updates: Omit<FarmerProfile, "uid">,
): Promise<FarmerProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, "users", uid);
  const sanitized = {
    displayName: clampStr(updates.displayName, 100),
    preferredLanguage: (updates.preferredLanguage === "te" ? "te" : "en") as LanguageCode,
    farmRegion: clampStr(updates.farmRegion, 120),
    soilType: clampStr(updates.soilType, 80),
    primaryCrops: clampStr(updates.primaryCrops, 200),
    irrigationType: clampStr(updates.irrigationType, 80),
  };

  try {
    await updateDoc(ref, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    return { uid, ...sanitized };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserMessages(uid: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/messages`;
  try {
    const q = query(collection(db, "users", uid, "messages"), where("uid", "==", uid), limit(40));
    const snap = await getDocs(q);
    const items: ChatMessage[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAtMs = toMillis(d.createdAt);
      const topicVal = VALID_TOPICS.has(d.topic as FarmingTopic)
        ? (d.topic as FarmingTopic)
        : "General Farming";
      return {
        id: docSnap.id,
        role: d.role === "assistant" ? "assistant" : "user",
        content: typeof d.content === "string" ? d.content : "",
        spokenSummary: typeof d.spokenSummary === "string" ? d.spokenSummary : "",
        topic: topicVal,
        cautionNote: typeof d.cautionNote === "string" ? d.cautionNote : "",
        followUpQuestions: Array.isArray(d.followUpQuestions)
          ? d.followUpQuestions.filter((x): x is string => typeof x === "string").slice(0, 3)
          : [],
        language: d.language === "te" ? "te" : "en",
        inputMode: d.inputMode === "voice" ? "voice" : "text",
        ragUsedCount: typeof d.ragUsedCount === "number" ? d.ragUsedCount : 0,
        createdAtMs,
        timestamp: formatTimeLabel(createdAtMs),
      };
    });

    items.sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function persistChatMessage(uid: string, message: ChatMessage): Promise<void> {
  const safeId = /^[a-zA-Z0-9_-]{1,128}$/.test(message.id) ? message.id : makeDocId("msg");
  const path = `users/${uid}/messages/${safeId}`;
  const ref = doc(db, "users", uid, "messages", safeId);

  const followUps = (message.followUpQuestions ?? [])
    .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
    .map((q) => clampStr(q, 220))
    .slice(0, 3);

  try {
    await setDoc(ref, {
      uid,
      role: message.role === "assistant" ? "assistant" : "user",
      content: clampStr(message.content, 6000) || " ",
      spokenSummary: clampStr(message.spokenSummary, 1000),
      topic: clampStr(message.topic, 60),
      cautionNote: clampStr(message.cautionNote, 600),
      followUpQuestions: followUps,
      language: message.language === "te" ? "te" : "en",
      inputMode: message.inputMode === "voice" ? "voice" : "text",
      ragUsedCount: Math.max(0, Math.min(10, Math.floor(message.ragUsedCount ?? 0))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearUserMessages(uid: string): Promise<void> {
  const path = `users/${uid}/messages`;
  try {
    const q = query(collection(db, "users", uid, "messages"), where("uid", "==", uid), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadUserMemories(uid: string): Promise<FarmMemory[]> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(collection(db, "users", uid, "memories"), where("uid", "==", uid), limit(50));
    const snap = await getDocs(q);
    const items: FarmMemory[] = snap.docs.map((docSnap) => {
      const d = docSnap.data();
      const createdAtMs = toMillis(d.createdAt);
      const topicVal = VALID_TOPICS.has(d.topic as FarmingTopic)
        ? (d.topic as FarmingTopic)
        : "General Farming";
      const embedding = Array.isArray(d.embedding)
        ? d.embedding
            .filter((n): n is number => typeof n === "number" && Number.isFinite(n))
            .slice(0, 256)
        : [];
      return {
        id: docSnap.id,
        uid,
        question: typeof d.question === "string" ? d.question : "",
        answerSummary: typeof d.answerSummary === "string" ? d.answerSummary : "",
        topic: topicVal,
        language: d.language === "te" ? "te" : "en",
        embedding,
        createdAtMs,
        dateLabel: formatDateLabel(createdAtMs),
      };
    });

    items.sort((a, b) => b.createdAtMs - a.createdAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveFarmMemoryEntry(
  uid: string,
  entry: {
    question: string;
    answerSummary: string;
    topic: FarmingTopic;
    language: LanguageCode;
    embedding: number[];
  },
): Promise<FarmMemory> {
  const id = makeDocId("mem");
  const path = `users/${uid}/memories/${id}`;
  const ref = doc(db, "users", uid, "memories", id);

  const safeEmbedding = entry.embedding
    .filter((n) => typeof n === "number" && Number.isFinite(n))
    .slice(0, 256);

  const payload = {
    uid,
    question: clampStr(entry.question, 1000) || "Farming question",
    answerSummary: clampStr(entry.answerSummary, 1000) || "Farming advice",
    topic: clampStr(entry.topic, 60) || "General Farming",
    language: (entry.language === "te" ? "te" : "en") as LanguageCode,
    embedding: safeEmbedding.length > 0 ? safeEmbedding : [0],
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
    const nowMs = Date.now();
    return {
      id,
      uid,
      question: payload.question,
      answerSummary: payload.answerSummary,
      topic: entry.topic,
      language: payload.language,
      embedding: payload.embedding,
      createdAtMs: nowMs,
      dateLabel: formatDateLabel(nowMs),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFarmMemoryEntry(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, "users", uid, "memories", memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllUserMemories(uid: string): Promise<void> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(collection(db, "users", uid, "memories"), where("uid", "==", uid), limit(50));
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
