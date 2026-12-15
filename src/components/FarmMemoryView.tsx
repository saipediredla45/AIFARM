import { Check, History, Loader2, LogOut, Search, Sprout, Trash2 } from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import { TOPIC_LABELS } from "../data/bilingualContent";
import { CredentialAuthResult } from "../lib/credentialApi";
import { AppAuthUser, FarmerProfile, FarmMemory, LanguageCode } from "../types/farm";
import { AuthPanel } from "./AuthPanel";

interface FarmMemoryViewProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  user: AppAuthUser | null;
  authReady: boolean;
  profile: FarmerProfile | null;
  memories: FarmMemory[];
  isLoadingData: boolean;
  onCredentialAuthSuccess: (result: CredentialAuthResult) => void;
  onSaveProfile: (updates: Omit<FarmerProfile, "uid">) => Promise<void>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  onClearAllMemories: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onGoToAssistant: () => void;
}

export function FarmMemoryView({
  language,
  onChangeLanguage,
  user,
  authReady,
  profile,
  memories,
  isLoadingData,
  onCredentialAuthSuccess,
  onSaveProfile,
  onDeleteMemory,
  onClearAllMemories,
  onSignOut,
  onGoToAssistant,
}: FarmMemoryViewProps) {
  const isTelugu = language === "te";
  const [displayName, setDisplayName] = useState(profile?.displayName ?? "");
  const [farmRegion, setFarmRegion] = useState(profile?.farmRegion ?? "");
  const [soilType, setSoilType] = useState(profile?.soilType ?? "");
  const [primaryCrops, setPrimaryCrops] = useState(profile?.primaryCrops ?? "");
  const [irrigationType, setIrrigationType] = useState(profile?.irrigationType ?? "");
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.displayName ?? user?.displayName ?? "");
    setFarmRegion(profile?.farmRegion ?? "");
    setSoilType(profile?.soilType ?? "");
    setPrimaryCrops(profile?.primaryCrops ?? "");
    setIrrigationType(profile?.irrigationType ?? "");
  }, [profile, user]);

  const handleSubmitProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, 100),
        preferredLanguage: language,
        farmRegion: farmRegion.trim().slice(0, 120),
        soilType: soilType.trim().slice(0, 80),
        primaryCrops: primaryCrops.trim().slice(0, 200),
        irrigationType: irrigationType.trim().slice(0, 80),
      });
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2500);
    } catch {
      setSaveError(
        isTelugu
          ? "ప్రొఫైల్ సేవ్ చేయడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
          : "Could not save your farm profile. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteMemory(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteAll = async () => {
    setDeletingAll(true);
    try {
      await onClearAllMemories();
      setConfirmDeleteAll(false);
      setSearchTerm("");
    } finally {
      setDeletingAll(false);
    }
  };

  const filteredChats = searchTerm.trim()
    ? memories.filter((m) => {
        const needle = searchTerm.toLowerCase();
        return (
          m.question.toLowerCase().includes(needle) ||
          m.answerSummary.toLowerCase().includes(needle) ||
          m.topic.toLowerCase().includes(needle)
        );
      })
    : memories;

  if (!authReady) {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-16 flex items-center justify-center gap-3 text-[#676767]">
        <Loader2 className="w-5 h-5 animate-spin text-[#0D0D0D]" aria-hidden="true" />
        <span className="text-sm font-medium">
          {isTelugu ? "ఖాతా లోడ్ అవుతోంది..." : "Loading your account..."}
        </span>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
          <div className="space-y-4">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D0D0D] tracking-tight text-balance">
              {isTelugu
                ? "మీ పొలం వివరాలు & పాత చాట్‌లు"
                : "Your Farm Profile & Chat History"}
            </h1>
            <p className="text-[15px] leading-relaxed text-[#676767]">
              {isTelugu
                ? "లాగిన్ లేదా సైన్ అప్ చేయడం ద్వారా మీ పాత ప్రశ్నలు, నేల రకం, పంటలు మరియు నీటిపారుదల వివరాలు సురక్షితంగా సేవ్ అవుతాయి. మీరు కొత్త ప్రశ్న అడిగిన ప్రతిసారీ Farm AI మీ పాత చాట్‌లను గుర్తుంచుకుని మీ పొలానికి తగిన సమాధానం ఇస్తుంది."
                : "Log in or create an account to save your chat history, soil type, crops, and irrigation details. Whenever you ask a new question, Farm AI automatically remembers your farm context and past conversations."}
            </p>
            <div className="pt-3 space-y-3.5 border-t border-[#ECECEC]">
              <div className="flex items-start gap-3">
                <History className="w-5 h-5 text-[#10A37F] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm text-[#676767]">
                  <p className="font-semibold text-[#0D0D0D]">
                    {isTelugu ? "పాత చాట్‌లను గుర్తుంచుకుంటుంది" : "Remembers Your Past Chats"}
                  </p>
                  <p className="mt-0.5">
                    {isTelugu
                      ? "ముందు అడిగిన పంట సమస్యలు మరియు సూచనల ఆధారంగా తదుపరి సలహాలు ఇస్తుంది."
                      : "Automatically uses your earlier farming conversations to give more relevant follow-up advice."}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Sprout className="w-5 h-5 text-[#10A37F] shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-sm text-[#676767]">
                  <p className="font-semibold text-[#0D0D0D]">
                    {isTelugu ? "మీ పొలం వివరాలు ఎప్పుడూ సిద్ధంగా" : "Saved Farm Profile"}
                  </p>
                  <p className="mt-0.5">
                    {isTelugu
                      ? "ప్రతిసారీ మీ నేల మరియు పంటల గురించి మళ్ళీ చెప్పాల్సిన అవసరం లేదు."
                      : "Save your region, soil, crops, and water source once so you never have to repeat yourself."}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-center lg:justify-end">
            <AuthPanel
              language={language}
              onCredentialAuthSuccess={onCredentialAuthSuccess}
              embedded
            />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-[#ECECEC]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D0D0D] tracking-tight">
            {isTelugu ? "నా పొలం & పాత చాట్‌లు" : "My Farm & Saved Chats"}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-[#676767]">
            <span className="font-medium text-[#0D0D0D]">{user.displayName || user.email}</span>
            {user.email && (
              <>
                <span aria-hidden="true">·</span>
                <span>{user.email}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {memories.length} {isTelugu ? "సేవ్ అయిన చాట్‌లు" : "saved chats"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Language"
            className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECECEC]/80"
          >
            <button
              type="button"
              onClick={() => onChangeLanguage("en")}
              className={`min-h-[36px] px-3.5 rounded-lg text-sm font-medium ${
                language === "en" ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs" : "text-[#676767]"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage("te")}
              className={`min-h-[36px] px-3.5 rounded-lg text-sm font-medium ${
                language === "te" ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs" : "text-[#676767]"
              }`}
            >
              తెలుగు
            </button>
          </div>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-[38px] px-4 py-2 rounded-full bg-white border border-[#E5E5E5] hover:border-[#DC2626] hover:text-[#DC2626] text-sm font-medium text-[#0D0D0D] inline-flex items-center gap-2 transition-colors duration-150"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>{isTelugu ? "సైన్ అవుట్" : "Log out"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
        {/* Left: Saved Farm Profile Form */}
        <form
          onSubmit={handleSubmitProfile}
          className="bg-white border border-[#E5E5E5] rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[#0D0D0D]">
              {isTelugu ? "నా పొలం వివరాలు" : "Farm Details"}
            </h2>
            <p className="text-xs text-[#676767] mt-1 leading-relaxed">
              {isTelugu
                ? "ఈ వివరాల ఆధారంగా ప్రతి సమాధానం మీ పొలానికి సరిపోయేలా ఇవ్వబడుతుంది."
                : "Used automatically to personalize every crop, soil, water, and pest answer."}
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-[#676767] mb-1">
                {isTelugu ? "రైతు పేరు" : "Farmer Name"}
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isTelugu ? "ఉదా: వెంకటేశ్వరరావు" : "e.g., Venkateswara Rao"}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-region" className="block text-xs font-medium text-[#676767] mb-1">
                {isTelugu ? "జిల్లా / ప్రాంతం" : "District / Region"}
              </label>
              <input
                id="profile-region"
                type="text"
                maxLength={120}
                value={farmRegion}
                onChange={(e) => setFarmRegion(e.target.value)}
                placeholder={isTelugu ? "ఉదా: గుంటూరు, ఆంధ్రప్రదేశ్" : "e.g., Guntur, Andhra Pradesh"}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-soil" className="block text-xs font-medium text-[#676767] mb-1">
                {isTelugu ? "నేల రకం" : "Soil Type"}
              </label>
              <input
                id="profile-soil"
                type="text"
                maxLength={80}
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                placeholder={isTelugu ? "ఉదా: ఎర్ర నేల / నల్లరేగడి" : "e.g., Red loamy soil / Black cotton soil"}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-crops" className="block text-xs font-medium text-[#676767] mb-1">
                {isTelugu ? "ప్రధాన పంటలు" : "Primary Crops"}
              </label>
              <input
                id="profile-crops"
                type="text"
                maxLength={200}
                value={primaryCrops}
                onChange={(e) => setPrimaryCrops(e.target.value)}
                placeholder={isTelugu ? "ఉదా: మిరప, పత్తి, వరి" : "e.g., Chili, Cotton, Paddy"}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="profile-water" className="block text-xs font-medium text-[#676767] mb-1">
                {isTelugu ? "నీటిపారుదల పద్ధతి" : "Irrigation Setup"}
              </label>
              <input
                id="profile-water"
                type="text"
                maxLength={80}
                value={irrigationType}
                onChange={(e) => setIrrigationType(e.target.value)}
                placeholder={isTelugu ? "ఉదా: బిందు సేద్యం / బోరు బావి" : "e.g., Drip irrigation / Borewell"}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>
          </div>

          {saveError && <p className="text-xs text-[#DC2626]">{saveError}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[42px] px-4 py-2 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] disabled:opacity-50 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : savedNotice ? (
              <Check className="w-4 h-4" aria-hidden="true" />
            ) : null}
            <span>
              {savedNotice
                ? isTelugu
                  ? "సేవ్ అయింది!"
                  : "Saved"
                : isTelugu
                  ? "పొలం వివరాలు సేవ్ చేయి"
                  : "Save farm details"}
            </span>
          </button>
        </form>

        {/* Right: Saved Chat History */}
        <div className="bg-white border border-[#E5E5E5] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0D0D0D]">
                {isTelugu ? "పాత చాట్‌లు" : "Saved Chat History"}
              </h2>
              <p className="text-xs text-[#676767] mt-0.5">
                {isTelugu
                  ? "మీరు అడిగిన ప్రశ్నలు ఇక్కడ సేవ్ అవుతాయి, తదుపరి సమాధానాలు మరింత మెరుగ్గా ఇవ్వడానికి సహాయపడతాయి."
                  : "Your past questions are saved here and automatically used to personalize future replies."}
              </p>
            </div>

            {memories.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto shrink-0">
                <div className="relative w-full sm:w-52">
                  <Search
                    className="w-4 h-4 text-[#676767] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder={isTelugu ? "చాట్‌లలో వెతకండి..." : "Search past chats..."}
                    aria-label="Search past chats"
                    className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-full bg-[#F4F4F4] border border-transparent focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
                  />
                </div>

                {!confirmDeleteAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteAll(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white border border-[#E5E5E5] hover:border-[#DC2626] hover:text-[#DC2626] text-xs font-medium text-[#676767] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isTelugu ? "అన్నీ తొలగించు" : "Delete all"}</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingAll}
                      onClick={() => void handleDeleteAll()}
                      className="min-h-[36px] px-3 py-1 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      {deletingAll && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                      <span>{isTelugu ? "అన్నీ తొలగించండి" : "Confirm delete all"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingAll}
                      onClick={() => setConfirmDeleteAll(false)}
                      className="min-h-[36px] px-3 py-1 rounded-full bg-[#F4F4F4] hover:bg-[#ECECEC] text-xs font-medium text-[#0D0D0D] whitespace-nowrap transition-colors"
                    >
                      {isTelugu ? "రద్దు" : "Cancel"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {isLoadingData ? (
            <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-[#676767]">
              <Loader2 className="w-4.5 h-4.5 animate-spin text-[#0D0D0D]" aria-hidden="true" />
              <span>{isTelugu ? "పాత చాట్‌లు లోడ్ అవుతున్నాయి..." : "Loading your saved chats..."}</span>
            </div>
          ) : filteredChats.length === 0 ? (
            <div className="py-10 px-4 text-center rounded-xl bg-[#F9F9F9] border border-[#ECECEC] space-y-3">
              <History className="w-7 h-7 text-[#676767] mx-auto" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[#0D0D0D]">
                  {memories.length === 0
                    ? isTelugu
                      ? "ఇంకా సేవ్ అయిన చాట్‌లు లేవు"
                      : "No saved chats yet"
                    : isTelugu
                      ? "సరిపోయే చాట్‌లు కనబడలేదు"
                      : "No matching chats found"}
                </p>
                <p className="text-xs text-[#676767] max-w-sm mx-auto leading-relaxed">
                  {isTelugu
                    ? "ఒక వ్యవసాయ ప్రశ్న అడగండి—అది ఆటోమేటిక్‌గా ఇక్కడ సేవ్ అవుతుంది."
                    : "Start a chat with Farm AI and your conversations will automatically be saved here."}
                </p>
              </div>
              {memories.length === 0 && (
                <button
                  type="button"
                  onClick={onGoToAssistant}
                  className="min-h-[38px] px-5 py-2 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] text-white text-sm font-medium transition-colors"
                >
                  {isTelugu ? "కొత్త చాట్ ప్రారంభించండి" : "Start a new chat"}
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#ECECEC]">
              {filteredChats.map((chat) => (
                <div key={chat.id} className="py-4 first:pt-0 last:pb-0 flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[#676767] tabular-nums">
                      <span className="font-medium text-[#10A37F]">
                        {TOPIC_LABELS[chat.topic][language]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{chat.dateLabel}</span>
                    </div>
                    <p className="text-sm font-semibold text-[#0D0D0D] leading-snug">
                      {chat.question}
                    </p>
                    <p className="text-xs text-[#676767] leading-relaxed line-clamp-3">
                      {chat.answerSummary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDelete(chat.id)}
                    disabled={deletingId === chat.id}
                    aria-label={isTelugu ? "చాట్ తొలగించు" : "Delete saved chat"}
                    className="min-h-[36px] min-w-[36px] rounded-full text-[#676767] hover:text-[#DC2626] hover:bg-[#FEF2F2] flex items-center justify-center shrink-0 transition-colors duration-150"
                  >
                    {deletingId === chat.id ? (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
