import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Loader2,
  Square,
  Volume2,
} from "lucide-react";
import { useState } from "react";
import { TOPIC_LABELS, UI_COPY } from "../data/bilingualContent";
import { formatFileSize } from "../lib/attachments";
import { ChatMessage, LanguageCode } from "../types/farm";
import { FarmAiLogo } from "./FarmAiLogo";

interface ChatMessageCardProps {
  message: ChatMessage;
  uiLanguage: LanguageCode;
  onSelectFollowUp: (question: string) => void;
  onToggleVoice?: (message: ChatMessage) => void;
  onPrefetchVoice?: (message: ChatMessage) => void;
  isSpeaking?: boolean;
  isVoiceLoading?: boolean;
  disabled?: boolean;
}

export function ChatMessageCard({
  message,
  uiLanguage,
  onSelectFollowUp,
  onToggleVoice,
  onPrefetchVoice,
  isSpeaking = false,
  isVoiceLoading = false,
  disabled = false,
}: ChatMessageCardProps) {
  const [copied, setCopied] = useState(false);
  const copy = UI_COPY[uiLanguage];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  if (message.role === "user") {
    const hasAttachments = Boolean(message.attachments && message.attachments.length > 0);
    const photoPreviews = (message.attachments ?? []).filter(
      (att) => att.kind === "image" && Boolean(att.previewUrl),
    );
    const chipAttachments = (message.attachments ?? []).filter(
      (att) => att.kind === "file" || !att.previewUrl,
    );

    return (
      <div className="flex justify-end">
        <div className="max-w-[90%] sm:max-w-[76%] flex flex-col items-end gap-2">
          {hasAttachments && (
            <div className="flex flex-wrap justify-end gap-2 max-w-full">
              {photoPreviews.map((att) => (
                <img
                  key={att.id}
                  src={att.previewUrl}
                  alt={att.name}
                  className="max-h-48 sm:max-h-52 max-w-full sm:max-w-[220px] rounded-2xl object-cover border border-[#E5E5E5] bg-[#F9F9F9]"
                />
              ))}
              {chipAttachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#F9F9F9] border border-[#E5E5E5] text-xs text-[#0D0D0D] max-w-full sm:max-w-[240px]"
                >
                  {att.kind === "image" ? (
                    <ImageIcon className="w-4 h-4 text-[#676767] shrink-0" aria-hidden="true" />
                  ) : (
                    <FileText className="w-4 h-4 text-[#676767] shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate font-medium">{att.name}</span>
                  {att.sizeBytes > 0 && (
                    <span className="text-[#676767] shrink-0 tabular-nums">
                      {formatFileSize(att.sizeBytes)}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          {message.content.trim().length > 0 && (
            <div className="rounded-3xl bg-[#F4F4F4] text-[#0D0D0D] px-4 sm:px-5 py-2.5 sm:py-3 max-w-full">
              <p className="text-[15px] sm:text-[15.5px] leading-relaxed whitespace-pre-wrap break-words">
                {message.content}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const topicLabel = message.topic ? TOPIC_LABELS[message.topic][uiLanguage] : null;

  const paragraphs = message.content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <article className="flex items-start gap-2.5 sm:gap-4 w-full min-w-0">
      {/* Bespoke Farm AI Bot Emblem */}
      <FarmAiLogo size="sm" variant="avatar" className="mt-0.5 sm:w-8 sm:h-8" />

      {/* Clean Unboxed ChatGPT-Style Response Column */}
      <div className="flex-1 min-w-0 space-y-3">
        {/* Quiet Unboxed Context Line */}
        {(topicLabel || (typeof message.ragUsedCount === "number" && message.ragUsedCount > 0)) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#676767] tabular-nums">
            {topicLabel && <span>{topicLabel}</span>}
            {topicLabel &&
              typeof message.ragUsedCount === "number" &&
              message.ragUsedCount > 0 && <span aria-hidden="true">·</span>}
            {typeof message.ragUsedCount === "number" && message.ragUsedCount > 0 && (
              <span className="text-[#10A37F] font-medium">
                {copy.ragPersonalizedPrefix} {message.ragUsedCount} {copy.ragPersonalizedSuffix}
              </span>
            )}
          </div>
        )}

        {/* Answer Prose */}
        <div className="space-y-3 text-[15.5px] leading-[1.72] text-[#0D0D0D]">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="whitespace-pre-wrap break-words">
              {paragraph}
            </p>
          ))}
        </div>

        {/* Responsible Advisory Notice */}
        {message.cautionNote && (
          <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 flex items-start gap-2.5">
            <AlertTriangle
              className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-[13.5px] leading-relaxed text-[#78350F]">
              <span className="font-semibold text-[#B45309]">{copy.advisoryLabel}: </span>
              <span>{message.cautionNote}</span>
            </div>
          </div>
        )}

        {/* Minimal Action Row: Optional Voice Explanation + Copy */}
        {!message.isStreaming && (
          <div className="pt-0.5 flex flex-wrap items-center gap-1.5">
            {onToggleVoice && (
              <button
                type="button"
                onClick={() => onToggleVoice(message)}
                onPointerEnter={() => onPrefetchVoice?.(message)}
                onFocus={() => onPrefetchVoice?.(message)}
                aria-label={
                  isSpeaking
                    ? copy.voiceStopButton
                    : isVoiceLoading
                      ? copy.voiceLoadingButton
                      : copy.voiceListenButton
                }
                aria-pressed={isSpeaking}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] ${
                  isSpeaking
                    ? "bg-[#10A37F]/12 text-[#0D7C5F]"
                    : "text-[#676767] hover:text-[#0D0D0D] hover:bg-[#F4F4F4]"
                }`}
              >
                {isVoiceLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    <span>{copy.voiceLoadingButton}</span>
                  </>
                ) : isSpeaking ? (
                  <>
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>{copy.voiceStopButton}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{copy.voiceListenButton}</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              aria-label={copied ? copy.copiedButton : copy.copyButton}
              className="min-h-[36px] px-3 py-1 rounded-lg text-[#676767] hover:text-[#0D0D0D] hover:bg-[#F4F4F4] text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10A37F]" aria-hidden="true" />
                  <span className="text-[#10A37F]">{copy.copiedButton}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{copy.copyButton}</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Related Follow-Up Prompts */}
        {!message.isStreaming &&
          message.followUpQuestions &&
          message.followUpQuestions.length > 0 && (
            <div className="pt-2 space-y-1.5">
              {message.followUpQuestions.map((question, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectFollowUp(question)}
                  className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-[#ECECEC] hover:bg-[#F9F9F9] hover:border-[#D9D9D9] text-left text-[13.5px] text-[#0D0D0D] flex items-center justify-between gap-2.5 transition-colors duration-150 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
                >
                  <span className="leading-snug">{question}</span>
                  <ArrowUpRight className="w-4 h-4 text-[#676767] shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
      </div>
    </article>
  );
}
