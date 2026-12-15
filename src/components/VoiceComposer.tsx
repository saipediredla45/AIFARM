import {
  ArrowUp,
  FileText,
  ImagePlus,
  Mic,
  Plus,
  Square,
  X,
} from "lucide-react";
import {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { UI_COPY } from "../data/bilingualContent";
import {
  formatFileSize,
  MAX_ATTACHMENTS_PER_MESSAGE,
  processSelectedFiles,
} from "../lib/attachments";
import { ChatAttachment, LanguageCode } from "../types/farm";

interface VoiceComposerProps {
  language: LanguageCode;
  textInput: string;
  onTextChange: (value: string) => void;
  onSubmitText: () => void;
  attachments: ChatAttachment[];
  onAddAttachments: (items: ChatAttachment[]) => void;
  onRemoveAttachment: (id: string) => void;
  onAttachmentError: (message: string) => void;
  isRecording: boolean;
  elapsedSeconds: number;
  audioLevels: number[];
  onStartRecording: () => void;
  onStopRecording: () => void;
  onCancelRecording: () => void;
  isBusy: boolean;
  variant?: "centered" | "docked";
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceComposer({
  language,
  textInput,
  onTextChange,
  onSubmitText,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  onAttachmentError,
  isRecording,
  elapsedSeconds,
  audioLevels,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  isBusy,
  variant = "docked",
}: VoiceComposerProps) {
  const copy = UI_COPY[language];
  const isTelugu = language === "te";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const canSend = !isBusy && (textInput.trim().length > 0 || attachments.length > 0);
  const atAttachmentLimit = attachments.length >= MAX_ATTACHMENTS_PER_MESSAGE;

  // Smooth auto-resize textarea for multi-line messages on mobile, tablet, and desktop
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [textInput]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  const handleFilesSelected = async (files: File[]) => {
    if (files.length === 0) return;
    const { added, error } = await processSelectedFiles(
      files,
      attachments.length,
      language,
    );
    if (added.length > 0) {
      onAddAttachments(added);
    }
    if (error) {
      onAttachmentError(error);
    }
  };

  const handleInputChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = "";
    setMenuOpen(false);
    await handleFilesSelected(selected);
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const clipboardFiles = Array.from(event.clipboardData?.files ?? []);
    if (clipboardFiles.length > 0) {
      event.preventDefault();
      void handleFilesSelected(clipboardFiles);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!canSend) return;
    onSubmitText();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!canSend) return;
      onSubmitText();
    }
  };

  const composerBody = isRecording ? (
    <div className="rounded-[26px] bg-[#F4F4F4] border border-[#0D0D0D] px-2.5 sm:px-3.5 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
        <div
          className="flex items-center gap-1 h-8 px-2 rounded-full bg-white shrink-0"
          aria-hidden="true"
        >
          {audioLevels.slice(0, 6).map((level, index) => (
            <span
              key={index}
              className="w-1 rounded-full bg-[#0D0D0D] transition-transform duration-75"
              style={{
                height: "18px",
                transform: `scaleY(${level})`,
              }}
            />
          ))}
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-medium text-[#0D0D0D] truncate">
            {copy.recordingLabel}
          </p>
          <p className="text-[11px] sm:text-xs text-[#676767] tabular-nums">
            {formatTimer(elapsedSeconds)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onCancelRecording}
          aria-label={copy.cancelRecording}
          className="min-h-[40px] min-w-[40px] sm:px-3 rounded-full bg-white border border-[#E5E5E5] text-[#676767] hover:text-[#0D0D0D] text-sm font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors touch-manipulation"
        >
          <X className="w-4 h-4" aria-hidden="true" />
          <span className="hidden sm:inline">{copy.cancelRecording}</span>
        </button>

        <button
          type="button"
          onClick={onStopRecording}
          aria-label={copy.stopVoiceAria}
          className="min-h-[40px] px-3.5 sm:px-4 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 transition-colors touch-manipulation"
        >
          <Square className="w-3 h-3 fill-current" aria-hidden="true" />
          <span>{copy.stopAndSend}</span>
        </button>
      </div>
    </div>
  ) : (
    <form
      onSubmit={handleSubmit}
      className="bg-[#F4F4F4] focus-within:bg-white border border-[#E5E5E5] focus-within:border-[#CCCCCC] rounded-[24px] sm:rounded-[26px] px-2 sm:px-3 py-1.5 sm:py-2 shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-all duration-150"
    >
      {/* Hidden Photo & File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple
        hidden
        tabIndex={-1}
        onChange={(e) => void handleInputChange(e)}
        className="hidden"
        aria-hidden="true"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.csv,application/pdf,text/plain,text/csv"
        multiple
        hidden
        tabIndex={-1}
        onChange={(e) => void handleInputChange(e)}
        className="hidden"
        aria-hidden="true"
      />

      {/* Pending Attachments Preview Strip */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 px-1.5 pt-1 pb-2">
          {attachments.map((att) =>
            att.kind === "image" && att.previewUrl ? (
              <div
                key={att.id}
                className="relative group w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border border-[#E5E5E5] bg-white shrink-0"
              >
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={isTelugu ? `${att.name} తొలగించు` : `Remove ${att.name}`}
                  className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#0D0D0D]/80 hover:bg-[#0D0D0D] text-white flex items-center justify-center transition-colors touch-manipulation"
                >
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div
                key={att.id}
                className="flex items-center gap-2 pl-2 pr-1.5 py-1.5 rounded-xl bg-white border border-[#E5E5E5] max-w-full sm:max-w-[220px]"
              >
                <span className="w-7 h-7 rounded-lg bg-[#F4F4F4] text-[#0D0D0D] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#0D0D0D] truncate">{att.name}</p>
                  {att.sizeBytes > 0 && (
                    <p className="text-[10.5px] text-[#676767] tabular-nums">
                      {formatFileSize(att.sizeBytes)}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  aria-label={isTelugu ? `${att.name} తొలగించు` : `Remove ${att.name}`}
                  className="w-7 h-7 rounded-full text-[#676767] hover:text-[#0D0D0D] hover:bg-[#F4F4F4] flex items-center justify-center shrink-0 transition-colors touch-manipulation"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ),
          )}
        </div>
      )}

      {/* Main Prompt Input Row */}
      <div className="flex items-end gap-1 sm:gap-1.5">
        {/* ChatGPT-Style "+" Upload Menu */}
        <div ref={menuContainerRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            disabled={isBusy || atAttachmentLimit}
            aria-label={copy.attachMenuAria}
            aria-expanded={menuOpen}
            title={
              atAttachmentLimit
                ? isTelugu
                  ? "గరిష్టంగా 3 ఫైళ్లు జత చేశారు"
                  : "Maximum 3 attachments reached"
                : copy.attachMenuAria
            }
            className="w-10 h-10 rounded-full text-[#676767] hover:text-[#0D0D0D] hover:bg-[#ECECEC] active:scale-[0.97] disabled:opacity-45 flex items-center justify-center transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute left-0 bottom-12 z-30 w-56 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-[#E5E5E5] shadow-[0_10px_30px_rgba(0,0,0,0.12)] p-1.5 space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  photoInputRef.current?.click();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-[#F4F4F4] text-left flex items-center gap-3 transition-colors touch-manipulation"
              >
                <span className="w-7 h-7 rounded-lg bg-[#F4F4F4] text-[#0D0D0D] flex items-center justify-center shrink-0">
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0D0D0D] leading-tight">
                    {copy.uploadPhotoLabel}
                  </p>
                  <p className="text-[11px] text-[#676767] truncate">
                    {isTelugu ? "పంట, ఆకు, నేల ఫోటోలు" : "Crop, leaf, pest, or soil"}
                  </p>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  fileInputRef.current?.click();
                  setMenuOpen(false);
                }}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl hover:bg-[#F4F4F4] text-left flex items-center gap-3 transition-colors touch-manipulation"
              >
                <span className="w-7 h-7 rounded-lg bg-[#F4F4F4] text-[#0D0D0D] flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#0D0D0D] leading-tight">
                    {copy.uploadFileLabel}
                  </p>
                  <p className="text-[11px] text-[#676767] truncate">
                    {isTelugu ? "PDF, TXT, CSV నివేదికలు" : "PDF, TXT, or CSV reports"}
                  </p>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* 16px on mobile prevents iOS Safari auto-zoom on input focus */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={textInput}
          onChange={(e) => onTextChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={isBusy}
          placeholder={copy.inputPlaceholder}
          aria-label={copy.inputPlaceholder}
          className="flex-1 min-w-0 max-h-36 resize-none bg-transparent px-1.5 sm:px-2 py-2 text-base sm:text-[15.5px] leading-relaxed text-[#0D0D0D] placeholder:text-[#676767] focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          onClick={onStartRecording}
          disabled={isBusy}
          aria-label={copy.startVoiceAria}
          title={copy.startVoiceAria}
          className="w-10 h-10 rounded-full text-[#676767] hover:text-[#0D0D0D] hover:bg-[#ECECEC] active:scale-[0.97] disabled:opacity-50 flex items-center justify-center shrink-0 transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
        >
          <Mic className="w-4.5 h-4.5" aria-hidden="true" />
        </button>

        <button
          type="submit"
          disabled={!canSend}
          aria-label={copy.sendButton}
          className="w-10 h-10 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] disabled:bg-[#D7D7D7] disabled:text-white text-white inline-flex items-center justify-center shrink-0 transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
        >
          <ArrowUp className="w-4.5 h-4.5" aria-hidden="true" />
        </button>
      </div>
    </form>
  );

  if (variant === "centered") {
    return <div className="w-full max-w-2xl mx-auto">{composerBody}</div>;
  }

  return (
    <div className="sticky bottom-0 z-20 bg-gradient-to-t from-white via-white to-white/90 px-3 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
      <div className="max-w-3xl mx-auto">
        {composerBody}
        <p className="mt-1.5 sm:mt-2 text-center text-[11px] sm:text-[11.5px] text-[#676767] leading-snug px-2">
          {copy.disclaimerBody}
        </p>
      </div>
    </div>
  );
}
