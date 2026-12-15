import { ArrowUpRight, Sprout } from "lucide-react";
import { TOPIC_GUIDES, UI_COPY } from "../data/bilingualContent";
import { LanguageCode } from "../types/farm";
import { FarmImage } from "./FarmImage";

interface TopicsViewProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  onAskQuestion: (question: string) => void;
}

export function TopicsView({ language, onChangeLanguage, onAskQuestion }: TopicsViewProps) {
  const copy = UI_COPY[language];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#ECECEC]">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D0D0D] tracking-tight text-balance">
            {copy.topicsPageTitle}
          </h1>
          <p className="mt-2 text-[15px] leading-relaxed text-[#676767]">
            {copy.topicsPageSubtitle}
          </p>
        </div>

        {/* Language Switcher */}
        <div
          role="group"
          aria-label={copy.languageLabel}
          className="inline-grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#ECECEC]/80 self-start md:self-auto shrink-0"
        >
          <button
            type="button"
            onClick={() => onChangeLanguage("en")}
            className={`min-h-[36px] px-4 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 ${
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
            className={`min-h-[36px] px-4 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-150 ${
              language === "te"
                ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
                : "text-[#676767] hover:text-[#0D0D0D]"
            }`}
          >
            తెలుగు
          </button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {TOPIC_GUIDES.map((guide, idx) => (
          <article
            key={guide.id}
            className="bg-white border border-[#E5E5E5] rounded-2xl overflow-hidden flex flex-col"
          >
            {guide.imageUrl ? (
              <div className="aspect-[16/10] w-full overflow-hidden bg-[#F4F4F4]">
                <FarmImage
                  src={guide.imageUrl}
                  alt={guide.imageAlt[language]}
                  fallbackLabel={guide.title[language]}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div className="px-5 pt-5 pb-3 border-b border-[#ECECEC] bg-[#F9F9F9] flex items-center justify-between">
                <span className="font-display text-xs font-semibold text-[#10A37F] tabular-nums">
                  0{idx + 1}. {guide.title[language]}
                </span>
                <Sprout className="w-4 h-4 text-[#10A37F]" aria-hidden="true" />
              </div>
            )}

            <div className="p-5 flex-1 flex flex-col">
              <h2 className="font-display text-base font-semibold text-[#0D0D0D]">
                {guide.title[language]}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#676767]">
                {guide.summary[language]}
              </p>

              <div className="mt-4 pt-4 border-t border-[#ECECEC] space-y-2 flex-1 flex flex-col justify-end">
                {guide.sampleQuestions[language].map((question, qIndex) => (
                  <button
                    key={qIndex}
                    type="button"
                    onClick={() => onAskQuestion(question)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#F9F9F9] hover:bg-[#F4F4F4] border border-[#ECECEC] hover:border-[#D4D4D4] text-left text-[13.5px] text-[#0D0D0D] flex items-center justify-between gap-2.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
                  >
                    <span className="leading-snug">{question}</span>
                    <ArrowUpRight className="w-4 h-4 text-[#676767] shrink-0" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
