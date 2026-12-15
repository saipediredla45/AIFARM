import {
  ChevronRight,
  Loader2,
  LogIn,
  MessageSquare,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { QUICK_STARTER_PROMPTS, UI_COPY } from "../data/bilingualContent";
import { AppAuthUser, FarmerProfile, FarmMemory, LanguageCode } from "../types/farm";
import { FarmAiLogo } from "./FarmAiLogo";

interface SidebarControlsProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onSelectQuestion: (question: string) => void;
  onNewChat: () => void;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  onClearAllMemories: () => Promise<void>;
  isBusy: boolean;
  user: AppAuthUser | null;
  profile: FarmerProfile | null;
  memories: FarmMemory[];
  onOpenAuth: () => void;
  onOpenMemory: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

function getInitials(nameOrEmail: string): string {
  const cleaned = nameOrEmail.trim();
  if (!cleaned) return "F";
  const parts = cleaned.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}

export function SidebarControls({
  language,
  onChangeLanguage,
  onSelectQuestion,
  onNewChat,
  onDeleteMemory,
  onClearAllMemories,
  isBusy,
  user,
  profile,
  memories,
  onOpenAuth,
  onOpenMemory,
  mobileOpen,
  onCloseMobile,
}: SidebarControlsProps) {
  const copy = UI_COPY[language];
  const starters = QUICK_STARTER_PROMPTS[language];
  const isTelugu = language === "te";
  const recentChats = memories.slice(0, 10);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);

  // Close mobile/tablet drawer on Escape and lock body scroll while open
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobile();
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKey);
    };
  }, [mobileOpen, onCloseMobile]);

  const handleDeleteOne = async (memoryId: string) => {
    setDeletingId(memoryId);
    try {
      await onDeleteMemory(memoryId);
    } finally {
      setDeletingId(null);
    }
  };

  const handleConfirmClearAll = async () => {
    setClearingAll(true);
    try {
      await onClearAllMemories();
      setConfirmClearAll(false);
    } finally {
      setClearingAll(false);
    }
  };

  const sidebarContent = (isDrawer: boolean) => (
    <div className="flex flex-col h-full bg-[#F9F9F9]">
      {/* Drawer Header (mobile & tablet only) */}
      {isDrawer && (
        <div className="h-14 px-3.5 flex items-center justify-between border-b border-[#ECECEC] shrink-0">
          <div className="flex items-center gap-2.5">
            <FarmAiLogo size="sm" variant="brand" />
            <span className="font-display text-[15.5px] font-semibold tracking-tight text-[#0D0D0D]">
              Farm AI
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label={isTelugu ? "మెనూ మూసివేయి" : "Close menu"}
            className="w-10 h-10 rounded-full text-[#676767] hover:text-[#0D0D0D] hover:bg-[#ECECEC] flex items-center justify-center touch-manipulation"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top Rail: New chat + Language */}
      <div className="p-2.5 space-y-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            if (isDrawer) onCloseMobile();
          }}
          className="w-full min-h-[42px] px-3 py-2 rounded-lg hover:bg-[#ECECEC] text-sm font-medium text-[#0D0D0D] flex items-center gap-2.5 transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
        >
          <SquarePen className="w-4 h-4 text-[#0D0D0D] shrink-0" aria-hidden="true" />
          <span>{copy.newChat}</span>
        </button>

        <div
          role="group"
          aria-label={copy.languageLabel}
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#ECECEC]/80"
        >
          <button
            type="button"
            onClick={() => onChangeLanguage("en")}
            className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] ${
              language === "en"
                ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                : "text-[#676767] hover:text-[#0D0D0D]"
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => onChangeLanguage("te")}
            className={`min-h-[34px] px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] ${
              language === "te"
                ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                : "text-[#676767] hover:text-[#0D0D0D]"
            }`}
          >
            తెలుగు
          </button>
        </div>
      </div>

      {/* Scrollable Middle Rail: Recent Chats (with per-chat delete) & Suggestions */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-2.5 py-2 space-y-5">
        {user && recentChats.length > 0 && (
          <div className="space-y-1">
            <div className="px-2.5 py-1 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[#676767]">
                {isTelugu ? "ఇటీవలి చాట్‌లు" : "Recent chats"}
              </p>
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="text-xs text-[#676767] hover:text-[#DC2626] transition-colors py-0.5 touch-manipulation"
                >
                  {isTelugu ? "అన్నీ తొలగించు" : "Delete all"}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => void handleConfirmClearAll()}
                    className="text-xs font-semibold text-[#DC2626] hover:underline disabled:opacity-50 py-0.5 touch-manipulation"
                  >
                    {clearingAll ? "..." : isTelugu ? "నిర్ధారించు" : "Confirm"}
                  </button>
                  <button
                    type="button"
                    disabled={clearingAll}
                    onClick={() => setConfirmClearAll(false)}
                    className="text-xs text-[#676767] hover:text-[#0D0D0D] py-0.5 touch-manipulation"
                  >
                    {isTelugu ? "రద్దు" : "Cancel"}
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-0.5">
              {recentChats.map((chat) => (
                <div
                  key={chat.id}
                  className="group flex items-center gap-1 rounded-lg hover:bg-[#ECECEC] transition-colors duration-150"
                >
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      onSelectQuestion(chat.question);
                      if (isDrawer) onCloseMobile();
                    }}
                    className="flex-1 min-w-0 min-h-[40px] px-2.5 py-2 text-left disabled:opacity-50 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] rounded-lg touch-manipulation"
                  >
                    <MessageSquare
                      className="w-3.5 h-3.5 text-[#676767] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[13.5px] text-[#0D0D0D] truncate">{chat.question}</span>
                  </button>

                  <button
                    type="button"
                    disabled={deletingId === chat.id}
                    onClick={() => void handleDeleteOne(chat.id)}
                    aria-label={isTelugu ? "చాట్ తొలగించు" : "Delete chat"}
                    title={isTelugu ? "చాట్ తొలగించు" : "Delete chat"}
                    className={`w-8 h-8 mr-1 rounded-md text-[#676767] hover:text-[#DC2626] hover:bg-white flex items-center justify-center shrink-0 transition-all touch-manipulation ${
                      isDrawer
                        ? "opacity-100"
                        : "opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100"
                    }`}
                  >
                    {deletingId === chat.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1">
          <p className="px-2.5 py-1 text-xs font-medium text-[#676767]">
            {copy.quickTopicsHeading}
          </p>
          <div className="space-y-0.5">
            {starters.map((item) => (
              <button
                key={item.topic}
                type="button"
                disabled={isBusy}
                onClick={() => {
                  onSelectQuestion(item.question);
                  if (isDrawer) onCloseMobile();
                }}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg text-left hover:bg-[#ECECEC] transition-colors duration-150 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] touch-manipulation"
              >
                <p className="text-[13.5px] text-[#0D0D0D] leading-snug line-clamp-2">
                  {item.question}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Account Profile Row */}
      <div className="p-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] lg:pb-2.5 border-t border-[#ECECEC] shrink-0">
        {user ? (
          <button
            type="button"
            onClick={() => {
              onOpenMemory();
              if (isDrawer) onCloseMobile();
            }}
            className="w-full min-h-[44px] px-2.5 py-2 rounded-lg hover:bg-[#ECECEC] text-left flex items-center gap-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] touch-manipulation"
          >
            <span className="w-8 h-8 rounded-full bg-[#0D0D0D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
              {getInitials(profile?.displayName || user.displayName || user.email || "F")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#0D0D0D] truncate">
                {profile?.displayName || user.displayName || user.email}
              </p>
              <p className="text-xs text-[#676767] truncate tabular-nums">
                {isTelugu
                  ? `${memories.length} సేవ్ అయిన చాట్‌లు`
                  : `${memories.length} saved chats`}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-[#676767] shrink-0" aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              onOpenAuth();
              if (isDrawer) onCloseMobile();
            }}
            className="w-full min-h-[44px] px-3 py-2.5 rounded-lg hover:bg-[#ECECEC] text-left flex items-center gap-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] touch-manipulation"
          >
            <span className="w-8 h-8 rounded-full bg-[#ECECEC] text-[#0D0D0D] flex items-center justify-center shrink-0">
              <LogIn className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[#0D0D0D]">
                {isTelugu ? "లాగిన్ / సైన్ అప్" : "Log in or sign up"}
              </p>
              <p className="text-xs text-[#676767] truncate">
                {isTelugu ? "మీ చాట్‌లను సేవ్ చేయండి" : "Save your chat history"}
              </p>
            </div>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Persistent Left Rail */}
      <aside className="hidden lg:flex lg:flex-col w-[260px] shrink-0 border-r border-[#ECECEC] h-[calc(100dvh-3.5rem)] sticky top-14">
        {sidebarContent(false)}
      </aside>

      {/* Mobile & Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label={isTelugu ? "సైడ్‌బార్ మెనూ" : "Sidebar menu"}
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[84vw] max-w-[300px] h-[100dvh] bg-[#F9F9F9] border-r border-[#ECECEC] shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
