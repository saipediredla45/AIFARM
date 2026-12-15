export type LanguageCode = "en" | "te";

export type FarmingTopic =
  | "Crop Selection"
  | "Soil Preparation"
  | "Irrigation"
  | "Fertilizers"
  | "Pest Management"
  | "General Farming";

export type ActiveView = "assistant" | "topics" | "memory";

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  kind: "image" | "file";
  sizeBytes: number;
  base64?: string;
  previewUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  spokenSummary?: string;
  topic?: FarmingTopic;
  cautionNote?: string;
  followUpQuestions?: string[];
  language: LanguageCode;
  inputMode?: "voice" | "text";
  timestamp: string;
  createdAtMs?: number;
  ragUsedCount?: number;
  isStreaming?: boolean;
  attachments?: ChatAttachment[];
}

export interface AppAuthUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
  provider: "google" | "credentials";
}

export interface FarmerProfile {
  uid: string;
  displayName: string;
  preferredLanguage: LanguageCode;
  farmRegion: string;
  soilType: string;
  primaryCrops: string;
  irrigationType: string;
}

export interface FarmMemory {
  id: string;
  uid: string;
  question: string;
  answerSummary: string;
  topic: FarmingTopic;
  language: LanguageCode;
  embedding: number[];
  dateLabel: string;
  createdAtMs: number;
}

export interface TopicGuideItem {
  id: FarmingTopic;
  imageUrl?: string;
  imageAlt: Record<LanguageCode, string>;
  title: Record<LanguageCode, string>;
  summary: Record<LanguageCode, string>;
  sampleQuestions: Record<LanguageCode, string[]>;
}
