import { onAuthStateChanged, signOut, User } from "firebase/auth";
import {
  AlertCircle,
  Loader2,
  LogIn,
  RefreshCw,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuthPanel } from "./components/AuthPanel";
import { ChatMessageCard } from "./components/ChatMessageCard";
import { FarmAiLogo } from "./components/FarmAiLogo";
import { FarmMemoryView } from "./components/FarmMemoryView";
import { SidebarControls } from "./components/SidebarControls";
import { TopBar } from "./components/TopBar";
import { TopicsView } from "./components/TopicsView";
import { VoiceComposer } from "./components/VoiceComposer";
import { QUICK_STARTER_PROMPTS, TOPIC_LABELS, UI_COPY } from "./data/bilingualContent";
import { useVoicePlayback } from "./hooks/useVoicePlayback";
import { useVoiceRecorder } from "./hooks/useVoiceRecorder";
import {
  clearCredentialMemoriesApi,
  clearCredentialMessagesApi,
  CredentialAuthResult,
  deleteCredentialMemoryApi,
  saveCredentialMemoryApi,
  saveCredentialMessageApi,
  saveCredentialProfileApi,
} from "./lib/credentialApi";
import {
  clearAllUserMemories,
  clearUserMessages,
  ensureFarmerProfile,
  loadUserMemories,
  loadUserMessages,
  persistChatMessage,
  removeFarmMemoryEntry,
  saveFarmMemoryEntry,
  updateFarmerProfile,
} from "./lib/farmStore";
import { stripAttachmentsForStorage } from "./lib/attachments";
import { auth } from "./lib/firebase";
import { fetchTextEmbedding, retrieveRelevantMemories } from "./lib/rag";
import {
  ActiveView,
  AppAuthUser,
  ChatAttachment,
  ChatMessage,
  FarmerProfile,
  FarmingTopic,
  FarmMemory,
  LanguageCode,
} from "./types/farm";

const STORAGE_KEYS = {
  legacyGuestMessages: "farmvoice_guest_messages_v1",
  language: "farmvoice_language_v1",
};

function formatNowTime(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function loadSavedLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.language);
    return saved === "te" ? "te" : "en";
  } catch {
    return "en";
  }
}

export default function App() {
  const [language, setLanguage] = useState<LanguageCode>(loadSavedLanguage);
  const [activeView, setActiveView] = useState<ActiveView>("assistant");
  // Always start with an empty chat so a new visitor never sees another person's prior chats
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [textInput, setTextInput] = useState("");
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [processingStage, setProcessingStage] = useState<"idle" | "transcribing" | "thinking">(
    "idle",
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<{
    question: string;
    mode: "voice" | "text";
    attachments?: ChatAttachment[];
  } | null>(null);

  // Unified Auth (Google Firebase + Email/Password Credential Auth) & RAG State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [credentialSession, setCredentialSession] = useState<{
    user: AppAuthUser;
    token: string;
  } | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [profile, setProfile] = useState<FarmerProfile | null>(null);
  const [memories, setMemories] = useState<FarmMemory[]>([]);
  const [loadingCloudData, setLoadingCloudData] = useState(false);

  const activeUser: AppAuthUser | null = credentialSession
    ? credentialSession.user
    : firebaseUser
      ? {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          displayName: firebaseUser.displayName,
          emailVerified: firebaseUser.emailVerified,
          provider: "google",
        }
      : null;

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const memoriesRef = useRef<FarmMemory[]>(memories);
  memoriesRef.current = memories;
  const profileRef = useRef<FarmerProfile | null>(profile);
  profileRef.current = profile;
  const credentialSessionRef = useRef(credentialSession);
  credentialSessionRef.current = credentialSession;

  const hydrateFirebaseUserData = useCallback(async (fbUser: User, lang: LanguageCode) => {
    if (!fbUser.emailVerified) {
      setProfile(null);
      setMemories([]);
      setLoadingCloudData(false);
      return;
    }

    setLoadingCloudData(true);
    try {
      const [loadedProfile, loadedMessages, loadedMemories] = await Promise.all([
        ensureFarmerProfile(fbUser, lang),
        loadUserMessages(fbUser.uid),
        loadUserMemories(fbUser.uid),
      ]);
      setProfile(loadedProfile);
      setMemories(loadedMemories);
      setMessages(loadedMessages);
    } catch (err) {
      console.error("Failed to sync Firestore farmer data:", err);
    } finally {
      setLoadingCloudData(false);
    }
  }, []);

  // Firebase Auth listener (for Google Sign-In accounts)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setAuthReady(true);

      if (fbUser) {
        // Prefer active Firebase Google account if signed in
        setCredentialSession(null);
        setMessages([]);
        setMemories([]);
        void hydrateFirebaseUserData(fbUser, loadSavedLanguage());
      } else if (!credentialSessionRef.current) {
        setProfile(null);
        setMemories([]);
        setMessages([]);
      }
    });
    return unsubscribe;
  }, [hydrateFirebaseUserData]);

  // Clear any legacy shared-browser guest chat cache so new users always start with an empty chat
  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.legacyGuestMessages);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handleCredentialAuthSuccess = useCallback((result: CredentialAuthResult) => {
    // Keep session token strictly in React memory (never localStorage)
    setCredentialSession({ user: result.user, token: result.token });
    setProfile(result.profile);
    // Load strictly this account's own messages (empty [] for brand-new users)
    setMessages(result.messages);
    setMemories(result.memories);
    setPendingAttachments([]);
    setErrorMessage(null);
    if (result.profile.preferredLanguage === "en" || result.profile.preferredLanguage === "te") {
      setLanguage(result.profile.preferredLanguage);
    }
    setShowAuthModal(false);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.language, language);
    } catch {
      // Ignore storage quota issues
    }
  }, [language]);

  useEffect(() => {
    if (activeView === "assistant" && (messages.length > 0 || processingStage !== "idle")) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [activeView, messages.length, processingStage]);

  const persistMessageForActiveUser = useCallback(
    (msg: ChatMessage) => {
      if (credentialSession) {
        void saveCredentialMessageApi(credentialSession.token, msg).catch(() => {});
      } else if (firebaseUser?.emailVerified) {
        void persistChatMessage(firebaseUser.uid, msg).catch(() => {});
      }
    },
    [credentialSession, firebaseUser],
  );

  const indexMemoryForActiveUser = useCallback(
    async (
      qText: string,
      aSummary: string,
      topic: FarmingTopic,
      lang: LanguageCode,
    ) => {
      const cred = credentialSession;
      const fb = firebaseUser;
      if (!cred && !fb?.emailVerified) return;

      try {
        const combined = `Topic: ${topic}\nQuestion: ${qText}\nAdvice: ${aSummary}`;
        const embedding = (await fetchTextEmbedding(combined, 4000)) ?? [0];

        const saved = cred
          ? await saveCredentialMemoryApi(cred.token, {
              question: qText,
              answerSummary: aSummary,
              topic,
              language: lang,
              embedding,
            })
          : await saveFarmMemoryEntry(fb!.uid, {
              question: qText,
              answerSummary: aSummary,
              topic,
              language: lang,
              embedding,
            });

        setMemories((prev) => [saved, ...prev].slice(0, 50));
      } catch (err) {
        console.error("Failed to index RAG memory:", err);
      }
    },
    [credentialSession, firebaseUser],
  );

  const askFarmAssistant = useCallback(
    async (
      question: string,
      mode: "voice" | "text",
      targetLang: LanguageCode = language,
      attachments: ChatAttachment[] = [],
    ) => {
      const trimmed = question.trim();
      const validAttachments = attachments.filter((att) => Boolean(att.base64));
      if (!trimmed && validAttachments.length === 0) return;

      setErrorMessage(null);
      setLastFailedQuestion(null);
      setActiveView("assistant");

      const canUseRag = Boolean(credentialSession || firebaseUser?.emailVerified);
      const attachmentNames = validAttachments.map((att) => att.name).join(", ");
      const displayContent =
        trimmed ||
        (targetLang === "te"
          ? `జత చేసిన ఫైళ్లను పరిశీలించండి: ${attachmentNames}`
          : `Analyze attached: ${attachmentNames}`);
      const memoryQueryText = trimmed
        ? attachmentNames
          ? `${trimmed} (Attached: ${attachmentNames})`
          : trimmed
        : displayContent;

      const userMessage: ChatMessage = {
        id: `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        role: "user",
        content: trimmed,
        language: targetLang,
        inputMode: mode,
        timestamp: formatNowTime(),
        createdAtMs: Date.now(),
        attachments: validAttachments.length > 0 ? validAttachments : undefined,
      };

      const persistedUserMessage: ChatMessage = {
        ...userMessage,
        content: displayContent,
        attachments: stripAttachmentsForStorage(userMessage.attachments),
      };

      const assistantId = `assistant_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const historyPayload = messagesRef.current
        .filter((m) => !m.isStreaming)
        .slice(-6)
        .map((m) => ({
          role: m.role,
          content: m.content || (m.attachments?.map((a) => a.name).join(", ") ?? ""),
        }));

      setMessages((prev) => [...prev, userMessage]);
      setProcessingStage("thinking");

      persistMessageForActiveUser(persistedUserMessage);

      // Retrieve personalized memories from previous chats
      let ragMemories: Array<{
        question: string;
        answerSummary: string;
        topic: string;
        dateLabel: string;
      }> = [];

      if (canUseRag && memoriesRef.current.length > 0) {
        try {
          const { selected } = await retrieveRelevantMemories(
            memoryQueryText,
            memoriesRef.current,
            3,
          );
          ragMemories = selected.map((m) => ({
            question: m.question,
            answerSummary: m.answerSummary,
            topic: m.topic,
            dateLabel: m.dateLabel,
          }));
        } catch {
          ragMemories = [];
        }
      }

      const activeProfile = profileRef.current
        ? {
            displayName: profileRef.current.displayName,
            farmRegion: profileRef.current.farmRegion,
            soilType: profileRef.current.soilType,
            primaryCrops: profileRef.current.primaryCrops,
            irrigationType: profileRef.current.irrigationType,
          }
        : null;

      let assistantAdded = false;
      let streamedText = "";

      const ensureAssistantBubble = (content: string) => {
        if (!assistantAdded) {
          assistantAdded = true;
          const initialMsg: ChatMessage = {
            id: assistantId,
            role: "assistant",
            content,
            language: targetLang,
            timestamp: formatNowTime(),
            createdAtMs: Date.now(),
            isStreaming: true,
          };
          setMessages((prev) => [...prev, initialMsg]);
        } else {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content } : m)),
          );
        }
      };

      try {
        const response = await fetch("/api/ask-stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: trimmed,
            language: targetLang,
            history: historyPayload,
            farmProfile: activeProfile,
            ragMemories,
            attachments: validAttachments.map((att) => ({
              name: att.name,
              mimeType: att.mimeType,
              data: att.base64,
            })),
          }),
        });

        if (!response.ok || !response.body) {
          const errPayload = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(
            errPayload.error ||
              (targetLang === "te"
                ? "సమాధానం పొందడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
                : "Could not get an answer right now. Please try again."),
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finalized = false;

        const finalizeAssistantMessage = (payload: {
          answer: string;
          spokenSummary: string;
          topic: FarmingTopic;
          cautionNote: string;
          followUpQuestions: string[];
          ragUsedCount: number;
        }) => {
          finalized = true;
          const finalMsg: ChatMessage = {
            id: assistantId,
            role: "assistant",
            content: payload.answer,
            spokenSummary: payload.spokenSummary,
            topic: payload.topic,
            cautionNote: payload.cautionNote,
            followUpQuestions: payload.followUpQuestions,
            language: targetLang,
            inputMode: mode,
            ragUsedCount: payload.ragUsedCount,
            timestamp: formatNowTime(),
            createdAtMs: Date.now(),
            isStreaming: false,
          };

          if (!assistantAdded) {
            assistantAdded = true;
            setMessages((prev) => [...prev, finalMsg]);
          } else {
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? finalMsg : m)));
          }

          setProcessingStage("idle");
          persistMessageForActiveUser(finalMsg);
          void indexMemoryForActiveUser(
            memoryQueryText,
            payload.spokenSummary || payload.answer.slice(0, 600),
            payload.topic,
            targetLang,
          );
        };

        const processEventBlock = (block: string) => {
          const lines = block.split("\n");
          let eventName = "message";
          let dataStr = "";
          for (const line of lines) {
            if (line.startsWith("event:")) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith("data:")) {
              dataStr += line.slice(5).trim();
            }
          }
          if (!dataStr) return;

          const payload = JSON.parse(dataStr) as {
            text?: string;
            answer?: string;
            spokenSummary?: string;
            topic?: FarmingTopic;
            cautionNote?: string;
            followUpQuestions?: string[];
            ragUsedCount?: number;
            error?: string;
          };

          if (eventName === "chunk" && payload.text) {
            streamedText += payload.text;
            ensureAssistantBubble(streamedText);
          } else if (eventName === "done") {
            const finalAnswer = (payload.answer || streamedText).trim();
            const spoken = (payload.spokenSummary || finalAnswer).trim();
            finalizeAssistantMessage({
              answer: finalAnswer,
              spokenSummary: spoken,
              topic: payload.topic || "General Farming",
              cautionNote: payload.cautionNote || "",
              followUpQuestions: Array.isArray(payload.followUpQuestions)
                ? payload.followUpQuestions
                : [],
              ragUsedCount:
                typeof payload.ragUsedCount === "number"
                  ? payload.ragUsedCount
                  : ragMemories.length,
            });
          } else if (eventName === "error") {
            throw new Error(
              payload.error ||
                (targetLang === "te"
                  ? "సమాధానం పొందడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
                  : "Could not get an answer right now. Please try again."),
            );
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split("\n\n");
          buffer = blocks.pop() ?? "";
          for (const block of blocks) {
            if (block.trim()) {
              processEventBlock(block);
            }
          }
        }

        if (buffer.trim()) {
          processEventBlock(buffer);
        }

        if (!finalized) {
          if (streamedText.trim()) {
            const clean = streamedText.trim();
            finalizeAssistantMessage({
              answer: clean,
              spokenSummary: clean.slice(0, 520),
              topic: "General Farming",
              cautionNote: "",
              followUpQuestions: [],
              ragUsedCount: ragMemories.length,
            });
          } else {
            throw new Error(
              targetLang === "te"
                ? "సమాధానం అందలేదు. దయచేసి మళ్ళీ ప్రయత్నించండి."
                : "No response was received. Please try again.",
            );
          }
        }
      } catch (err: unknown) {
        if (assistantAdded && !streamedText.trim()) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        }
        setProcessingStage("idle");
        setLastFailedQuestion({
          question: trimmed,
          mode,
          attachments: validAttachments.length > 0 ? validAttachments : undefined,
        });
        const fallbackMsg =
          targetLang === "te"
            ? "నెట్‌వర్క్ లేదా సర్వర్ సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
            : "We could not reach Farm AI. Please check your connection and try again.";
        setErrorMessage(err instanceof Error && err.message ? err.message : fallbackMsg);
      }
    },
    [
      credentialSession,
      firebaseUser,
      indexMemoryForActiveUser,
      language,
      persistMessageForActiveUser,
    ],
  );

  const handleVoiceRecordingComplete = useCallback(
    async ({ base64, mimeType }: { base64: string; mimeType: string }) => {
      setErrorMessage(null);
      setLastFailedQuestion(null);
      setProcessingStage("transcribing");

      try {
        const response = await fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioBase64: base64,
            mimeType,
            language,
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          transcript?: string;
          error?: string;
        };

        if (!response.ok || !data.transcript) {
          throw new Error(
            data.error ||
              (language === "te"
                ? "మీ మాటలు స్పష్టంగా వినిపించలేదు. దయచేసి మళ్ళీ మాట్లాడండి."
                : "We could not hear a clear question. Please try speaking again."),
          );
        }

        await askFarmAssistant(data.transcript, "voice", language);
      } catch (err: unknown) {
        setProcessingStage("idle");
        const fallbackMsg =
          language === "te"
            ? "వాయిస్‌ను టెక్స్ట్‌గా మార్చడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
            : "Could not transcribe your voice message. Please try speaking again or type below.";
        setErrorMessage(err instanceof Error && err.message ? err.message : fallbackMsg);
      }
    },
    [askFarmAssistant, language],
  );

  const recorder = useVoiceRecorder({
    language,
    onRecordingComplete: handleVoiceRecordingComplete,
  });

  const voicePlayback = useVoicePlayback();

  const handleLanguageChange = (nextLang: LanguageCode) => {
    if (nextLang === language) return;
    voicePlayback.stop();
    setLanguage(nextLang);
    setErrorMessage(null);
    recorder.clearError();
    voicePlayback.clearError();
  };

  const handleNewChat = () => {
    if (recorder.isRecording) {
      recorder.cancelRecording();
    }
    voicePlayback.stop();
    setMessages([]);
    setPendingAttachments([]);
    setErrorMessage(null);
    setLastFailedQuestion(null);
    recorder.clearError();
    voicePlayback.clearError();

    // Clear active chat history while keeping saved farm profile intact
    if (credentialSession) {
      void clearCredentialMessagesApi(credentialSession.token).catch(() => {});
    } else if (firebaseUser?.emailVerified) {
      void clearUserMessages(firebaseUser.uid).catch(() => {});
    }
  };

  const handleTopBarPrimaryAction = () => {
    if (!activeUser) {
      setShowAuthModal(true);
      return;
    }
    setActiveView("assistant");
    handleNewChat();
  };

  const handleAddAttachments = (items: ChatAttachment[]) => {
    setErrorMessage(null);
    setPendingAttachments((prev) => [...prev, ...items].slice(0, 3));
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((item) => item.id !== id));
  };

  const handleTextSubmit = () => {
    const query = textInput.trim();
    if ((!query && pendingAttachments.length === 0) || processingStage !== "idle") return;
    const attachmentsToSend = [...pendingAttachments];
    setTextInput("");
    setPendingAttachments([]);
    void askFarmAssistant(query, "text", language, attachmentsToSend);
  };

  const handleRetryFailed = () => {
    if (!lastFailedQuestion || processingStage !== "idle") return;
    const { question, mode, attachments } = lastFailedQuestion;
    void askFarmAssistant(question, mode, language, attachments ?? []);
  };

  const handleSaveProfile = async (updates: Omit<FarmerProfile, "uid">) => {
    if (credentialSession) {
      const updated = await saveCredentialProfileApi(credentialSession.token, updates);
      setProfile(updated);
      setCredentialSession((prev) =>
        prev
          ? {
              ...prev,
              user: { ...prev.user, displayName: updated.displayName },
            }
          : null,
      );
    } else if (firebaseUser?.emailVerified) {
      const updated = await updateFarmerProfile(firebaseUser.uid, updates);
      setProfile(updated);
    }
  };

  const handleDeleteMemory = async (memoryId: string) => {
    if (credentialSession) {
      await deleteCredentialMemoryApi(credentialSession.token, memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    } else if (firebaseUser?.emailVerified) {
      await removeFarmMemoryEntry(firebaseUser.uid, memoryId);
      setMemories((prev) => prev.filter((m) => m.id !== memoryId));
    }
  };

  const handleClearAllMemories = async () => {
    if (credentialSession) {
      await Promise.all([
        clearCredentialMemoriesApi(credentialSession.token),
        clearCredentialMessagesApi(credentialSession.token),
      ]);
      setMemories([]);
      setMessages([]);
    } else if (firebaseUser?.emailVerified) {
      await Promise.all([
        clearAllUserMemories(firebaseUser.uid),
        clearUserMessages(firebaseUser.uid),
      ]);
      setMemories([]);
      setMessages([]);
    }
  };

  const handleSignOut = async () => {
    voicePlayback.stop();
    setCredentialSession(null);
    setProfile(null);
    setMemories([]);
    setMessages([]);
    setPendingAttachments([]);
    setMobileSidebarOpen(false);
    setErrorMessage(null);
    if (firebaseUser) {
      await signOut(auth);
    }
    setActiveView("assistant");
  };

  const copy = UI_COPY[language];
  const starters = QUICK_STARTER_PROMPTS[language];
  const isBusy = processingStage !== "idle";
  const activeError = errorMessage || recorder.error || voicePlayback.playbackError;
  const isTelugu = language === "te";

  const dismissAllErrors = () => {
    setErrorMessage(null);
    setLastFailedQuestion(null);
    recorder.clearError();
    voicePlayback.clearError();
  };

  const isEmptyWelcome = messages.length === 0 && processingStage === "idle" && !loadingCloudData;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white text-[#0D0D0D] overflow-x-hidden">
      <TopBar
        language={language}
        activeView={activeView}
        onChangeView={(view) => {
          setActiveView(view);
          setMobileSidebarOpen(false);
        }}
        onPrimaryAction={handleTopBarPrimaryAction}
        onOpenMobileMenu={() => setMobileSidebarOpen(true)}
        isSignedIn={Boolean(activeUser)}
      />

      {/* Compact Mobile/Small-Tablet Navigation + Language Bar (single clean bar, no double stack) */}
      <div className="md:hidden bg-[#F9F9F9] border-b border-[#ECECEC] px-3 py-2 flex items-center gap-2">
        <div className="flex-1 grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#ECECEC]/80 min-w-0">
          {(
            [
              { id: "assistant", label: copy.navAssistant },
              { id: "topics", label: copy.navTopics },
              { id: "memory", label: copy.navMemory },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`min-h-[36px] px-1.5 rounded-lg text-xs font-medium whitespace-nowrap truncate transition-all duration-150 touch-manipulation ${
                activeView === tab.id
                  ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                  : "text-[#676767]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          role="group"
          aria-label={copy.languageLabel}
          className="inline-grid grid-cols-2 gap-0.5 p-1 rounded-xl bg-[#ECECEC]/80 shrink-0"
        >
          <button
            type="button"
            onClick={() => handleLanguageChange("en")}
            className={`min-h-[36px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation ${
              language === "en"
                ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                : "text-[#676767]"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => handleLanguageChange("te")}
            className={`min-h-[36px] px-2 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation ${
              language === "te"
                ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                : "text-[#676767]"
            }`}
          >
            తె
          </button>
        </div>
      </div>

      {activeView === "topics" ? (
        <main className="flex-1 bg-[#F9F9F9]">
          <TopicsView
            language={language}
            onChangeLanguage={handleLanguageChange}
            onAskQuestion={(q) => void askFarmAssistant(q, "text", language)}
          />
        </main>
      ) : activeView === "memory" ? (
        <main className="flex-1 bg-[#F9F9F9]">
          <FarmMemoryView
            language={language}
            onChangeLanguage={handleLanguageChange}
            user={activeUser}
            authReady={authReady}
            profile={profile}
            memories={memories}
            isLoadingData={loadingCloudData}
            onCredentialAuthSuccess={handleCredentialAuthSuccess}
            onSaveProfile={handleSaveProfile}
            onDeleteMemory={handleDeleteMemory}
            onClearAllMemories={handleClearAllMemories}
            onSignOut={handleSignOut}
            onGoToAssistant={() => setActiveView("assistant")}
          />
        </main>
      ) : (
        <main className="flex-1 flex flex-col bg-white min-w-0">
          <div className="flex-1 w-full flex items-stretch min-w-0">
            {/* Desktop Sticky Rail + Mobile/Tablet Slide-Over Sidebar Drawer */}
            <SidebarControls
              language={language}
              onChangeLanguage={handleLanguageChange}
              onSelectQuestion={(q) => void askFarmAssistant(q, "text", language)}
              onNewChat={handleNewChat}
              onDeleteMemory={handleDeleteMemory}
              onClearAllMemories={handleClearAllMemories}
              isBusy={isBusy}
              user={activeUser}
              profile={profile}
              memories={memories}
              onOpenAuth={() => setShowAuthModal(true)}
              onOpenMemory={() => setActiveView("memory")}
              mobileOpen={mobileSidebarOpen}
              onCloseMobile={() => setMobileSidebarOpen(false)}
            />

            {/* Main Chat Canvas */}
            <div className="flex-1 flex flex-col min-w-0 bg-white">
              {/* Tablet-only (md..lg) Compact Language Switcher */}
              <div className="hidden md:flex lg:hidden px-6 pt-3 pb-1 items-center justify-end">
                <div
                  role="group"
                  aria-label={copy.languageLabel}
                  className="inline-grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F4F4F4]"
                >
                  <button
                    type="button"
                    onClick={() => handleLanguageChange("en")}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation ${
                      language === "en"
                        ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                        : "text-[#676767]"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLanguageChange("te")}
                    className={`min-h-[34px] px-3 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation ${
                      language === "te"
                        ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                        : "text-[#676767]"
                    }`}
                  >
                    తెలుగు
                  </button>
                </div>
              </div>

              {/* Main Conversation / Centered ChatGPT Welcome Area */}
              <div
                className={`flex-1 px-3 sm:px-6 lg:px-8 ${
                  isEmptyWelcome
                    ? "flex flex-col justify-center py-6 sm:py-10"
                    : "py-4 sm:py-7"
                }`}
              >
                <div className="w-full max-w-3xl mx-auto space-y-6">
                  {/* Actionable Error Alert */}
                  {activeError && (
                    <div
                      role="alert"
                      className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AlertCircle
                          className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="text-sm text-[#991B1B] leading-relaxed">
                          <p>{activeError}</p>
                          {lastFailedQuestion && (
                            <button
                              type="button"
                              onClick={handleRetryFailed}
                              className="mt-2.5 min-h-[34px] px-3.5 py-1.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150"
                            >
                              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{copy.retryButton}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={dismissAllErrors}
                        aria-label={copy.dismissButton}
                        className="min-h-[34px] min-w-[34px] rounded-full text-[#991B1B] hover:bg-[#FECACA]/40 flex items-center justify-center shrink-0"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {loadingCloudData && messages.length === 0 ? (
                    <div className="py-20 flex items-center justify-center gap-3 text-sm text-[#676767]">
                      <Loader2 className="w-5 h-5 animate-spin text-[#0D0D0D]" aria-hidden="true" />
                      <span>
                        {isTelugu
                          ? "మీ పాత చాట్‌లు లోడ్ అవుతున్నాయి..."
                          : "Loading your previous chats..."}
                      </span>
                    </div>
                  ) : isEmptyWelcome ? (
                    <div className="space-y-6">
                      {/* Iconic Centered ChatGPT Greeting with Unique Farm AI Logo */}
                      <div className="text-center max-w-2xl mx-auto flex flex-col items-center gap-3">
                        <FarmAiLogo size="lg" variant="brand" />
                        <h1 className="font-display text-[22px] sm:text-[30px] font-semibold text-[#0D0D0D] tracking-tight leading-tight text-balance px-1">
                          {profile?.displayName
                            ? isTelugu
                              ? `నమస్కారం ${profile.displayName}, ఈరోజు ఎలా సహాయం చేయగలను?`
                              : `What can I help with, ${profile.displayName}?`
                            : copy.welcomeTitle}
                        </h1>
                      </div>

                      {/* Centered Rounded-3xl ChatGPT Prompt Box */}
                      <VoiceComposer
                        language={language}
                        textInput={textInput}
                        onTextChange={setTextInput}
                        onSubmitText={handleTextSubmit}
                        attachments={pendingAttachments}
                        onAddAttachments={handleAddAttachments}
                        onRemoveAttachment={handleRemoveAttachment}
                        onAttachmentError={(msg) => setErrorMessage(msg)}
                        isRecording={recorder.isRecording}
                        elapsedSeconds={recorder.elapsedSeconds}
                        audioLevels={recorder.audioLevels}
                        onStartRecording={() => {
                          voicePlayback.stop();
                          void recorder.startRecording();
                        }}
                        onStopRecording={recorder.stopRecording}
                        onCancelRecording={recorder.cancelRecording}
                        isBusy={isBusy}
                        variant="centered"
                      />

                      {/* Subtle 2x2 Quick Starter Prompts */}
                      <div className="max-w-2xl mx-auto grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-2.5 pt-1">
                        {starters.slice(0, 4).map((item) => (
                          <button
                            key={item.topic}
                            type="button"
                            onClick={() => void askFarmAssistant(item.question, "text", language)}
                            className="min-h-[56px] px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-white hover:bg-[#F9F9F9] border border-[#E5E5E5] hover:border-[#D4D4D4] text-left transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
                          >
                            <p className="text-xs font-medium text-[#676767]">
                              {TOPIC_LABELS[item.topic][language]}
                            </p>
                            <p className="text-[13.5px] text-[#0D0D0D] leading-snug mt-0.5 line-clamp-2">
                              {item.question}
                            </p>
                          </button>
                        ))}
                      </div>

                      {/* Quiet Guest Sign-In Note */}
                      {authReady && !activeUser && (
                        <div className="max-w-2xl mx-auto pt-1 flex flex-wrap items-center justify-center gap-1.5 text-xs text-[#676767] text-center px-2">
                          <span>
                            {isTelugu
                              ? "మీ పాత చాట్‌లు మరియు పొలం వివరాలను సేవ్ చేసుకోవడానికి"
                              : "Want answers tailored to your farm and past chats?"}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowAuthModal(true)}
                            className="font-semibold text-[#0D0D0D] underline underline-offset-2 hover:text-[#10A37F] inline-flex items-center gap-1 transition-colors touch-manipulation"
                          >
                            <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isTelugu ? "లాగిన్ లేదా సైన్ అప్ చేయండి" : "Log in or sign up"}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-6 sm:space-y-8 pb-4">
                      {messages.map((message) => (
                        <ChatMessageCard
                          key={message.id}
                          message={message}
                          uiLanguage={language}
                          onSelectFollowUp={(q) => void askFarmAssistant(q, "text", language)}
                          onToggleVoice={(msg) =>
                            void voicePlayback.toggleSpeak(
                              msg.id,
                              msg.spokenSummary || msg.content,
                              msg.language,
                            )
                          }
                          onPrefetchVoice={(msg) =>
                            voicePlayback.prefetchFirstChunk(
                              msg.id,
                              msg.spokenSummary || msg.content,
                              msg.language,
                            )
                          }
                          isSpeaking={voicePlayback.playingMessageId === message.id}
                          isVoiceLoading={voicePlayback.loadingMessageId === message.id}
                          disabled={isBusy}
                        />
                      ))}

                      {/* Clean Inline Assistant Thinking State */}
                      {processingStage !== "idle" &&
                        !messages[messages.length - 1]?.isStreaming && (
                          <div
                            role="status"
                            aria-live="polite"
                            className="flex items-start gap-3.5 sm:gap-4"
                          >
                            <FarmAiLogo size="md" variant="avatar" />
                            <div className="pt-1.5 flex items-center gap-2.5 text-sm text-[#676767]">
                              <Loader2
                                className="w-4 h-4 text-[#0D0D0D] animate-spin shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                {processingStage === "transcribing"
                                  ? copy.transcribingStatus
                                  : copy.thinkingStatus}
                              </span>
                            </div>
                          </div>
                        )}
                    </div>
                  )}

                  <div ref={threadEndRef} />
                </div>
              </div>

              {/* Docked Bottom Composer during active chats */}
              {!isEmptyWelcome && (
                <VoiceComposer
                  language={language}
                  textInput={textInput}
                  onTextChange={setTextInput}
                  onSubmitText={handleTextSubmit}
                  attachments={pendingAttachments}
                  onAddAttachments={handleAddAttachments}
                  onRemoveAttachment={handleRemoveAttachment}
                  onAttachmentError={(msg) => setErrorMessage(msg)}
                  isRecording={recorder.isRecording}
                  elapsedSeconds={recorder.elapsedSeconds}
                  audioLevels={recorder.audioLevels}
                  onStartRecording={() => {
                    voicePlayback.stop();
                    void recorder.startRecording();
                  }}
                  onStopRecording={recorder.stopRecording}
                  onCancelRecording={recorder.cancelRecording}
                  isBusy={isBusy}
                  variant="docked"
                />
              )}
            </div>
          </div>
        </main>
      )}

      {/* Login / Signup Modal */}
      {showAuthModal && (
        <AuthPanel
          language={language}
          onCredentialAuthSuccess={handleCredentialAuthSuccess}
          onSuccess={() => setShowAuthModal(false)}
          onClose={() => setShowAuthModal(false)}
        />
      )}
    </div>
  );
}
