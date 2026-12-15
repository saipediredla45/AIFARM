import { LogIn, Menu, SquarePen } from "lucide-react";
import { UI_COPY } from "../data/bilingualContent";
import { ActiveView, LanguageCode } from "../types/farm";
import { FarmAiLogo } from "./FarmAiLogo";

interface TopBarProps {
  language: LanguageCode;
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onPrimaryAction: () => void;
  onOpenMobileMenu: () => void;
  isSignedIn: boolean;
}

export function TopBar({
  language,
  activeView,
  onChangeView,
  onPrimaryAction,
  onOpenMobileMenu,
  isSignedIn,
}: TopBarProps) {
  const copy = UI_COPY[language];
  const isTelugu = language === "te";

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: "assistant", label: copy.navAssistant },
    { id: "topics", label: copy.navTopics },
    { id: "memory", label: copy.navMemory },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#ECECEC]">
      <div className="w-full h-full px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Mobile/Tablet Menu Button + Brand Wordmark */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
          {activeView === "assistant" && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              aria-label={isTelugu ? "మెనూ తెరవండి" : "Open sidebar"}
              className="lg:hidden w-10 h-10 -ml-1 rounded-lg text-[#0D0D0D] hover:bg-[#F4F4F4] flex items-center justify-center shrink-0 transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D]"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeView("assistant")}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] rounded-lg touch-manipulation"
          >
            <FarmAiLogo size="sm" variant="brand" />
            <span className="font-display text-[15px] sm:text-[15.5px] font-semibold tracking-tight text-[#0D0D0D]">
              Farm AI
            </span>
          </button>
        </div>

        {/* Zone 2: Clean Single-Line Navigation (Tablet md+ and Desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0D] rounded touch-manipulation ${
                  isActive
                    ? "text-[#0D0D0D] font-semibold"
                    : "text-[#676767] hover:text-[#0D0D0D]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[1px] h-0.5 bg-[#0D0D0D] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onPrimaryAction}
            className="min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] active:scale-[0.98] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#0D0D0D]"
          >
            {!isSignedIn ? (
              <>
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copy.signInButton}</span>
              </>
            ) : (
              <>
                <SquarePen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{copy.newChat}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
