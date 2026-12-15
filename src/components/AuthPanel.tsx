import { signInWithPopup } from "firebase/auth";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, User, X } from "lucide-react";
import { FormEvent, useState } from "react";
import {
  CredentialAuthResult,
  loginWithCredentials,
  signupWithCredentials,
} from "../lib/credentialApi";
import { auth, googleProvider } from "../lib/firebase";
import { LanguageCode } from "../types/farm";

interface AuthPanelProps {
  language: LanguageCode;
  initialMode?: "login" | "signup";
  onCredentialAuthSuccess: (result: CredentialAuthResult) => void;
  onSuccess?: () => void;
  onClose?: () => void;
  embedded?: boolean;
}

function mapGoogleError(code: string, language: LanguageCode): string {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return language === "te"
        ? "Google సైన్-ఇన్ విండో మూసివేయబడింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
        : "Google sign-in popup was closed before finishing. Please try again.";
    case "auth/popup-blocked":
      return language === "te"
        ? "బ్రౌజర్ పాప్-అప్‌ను బ్లాక్ చేసింది. పాప్-అప్ అనుమతించి మళ్ళీ ప్రయత్నించండి లేదా ఈమెయిల్‌తో లాగిన్ అవ్వండి."
        : "Browser blocked the Google sign-in popup. Allow popups or sign in with Email & Password above.";
    default:
      return language === "te"
        ? "Google సైన్ ఇన్ చేయడంలో సమస్య వచ్చింది. దయచేసి ఈమెయిల్ & పాస్‌వర్డ్ ద్వారా లాగిన్ అవ్వండి."
        : "Could not complete Google sign in. You can sign in using Email & Password above.";
  }
}

export function AuthPanel({
  language,
  initialMode = "login",
  onCredentialAuthSuccess,
  onSuccess,
  onClose,
  embedded = false,
}: AuthPanelProps) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isTelugu = language === "te";

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError(
        isTelugu
          ? "దయచేసి ఈమెయిల్ మరియు పాస్‌వర్డ్ రెండూ నమోదు చేయండి."
          : "Please enter both your email and password.",
      );
      return;
    }

    if (mode === "signup" && password.length < 6) {
      setError(
        isTelugu
          ? "పాస్‌వర్డ్ కనీసం 6 అక్షరాలు ఉండాలి."
          : "Password must be at least 6 characters long.",
      );
      return;
    }

    setLoading(true);
    try {
      const result =
        mode === "signup"
          ? await signupWithCredentials({
              displayName: displayName.trim(),
              email: trimmedEmail,
              password,
              language,
            })
          : await loginWithCredentials({
              email: trimmedEmail,
              password,
              language,
            });

      onCredentialAuthSuccess(result);
      onSuccess?.();
    } catch (err: unknown) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : isTelugu
            ? "సైన్ ఇన్ చేయడంలో సమస్య వచ్చింది. దయచేసి మళ్ళీ ప్రయత్నించండి."
            : "Could not sign in. Please check your credentials and try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess?.();
    } catch (err: unknown) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      setError(mapGoogleError(code, language));
    } finally {
      setGoogleLoading(false);
    }
  };

  const cardContent = (
    <div className="bg-white border border-[#E5E5E5] rounded-3xl p-5 sm:p-7 w-full max-w-md shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#0D0D0D]">
            {mode === "login"
              ? isTelugu
                ? "మీ ఖాతాలో లాగిన్ అవ్వండి"
                : "Welcome back"
              : isTelugu
                ? "కొత్త ఖాతా సృష్టించండి"
                : "Create your account"}
          </h2>
          <p className="mt-1 text-sm text-[#676767] leading-relaxed">
            {isTelugu
              ? "మీ పాత చాట్‌లు మరియు పొలం వివరాలను సేవ్ చేసి వ్యక్తిగత సూచనలు పొందండి."
              : "Save your past chats and farm details for personalized farming advice."}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[36px] min-w-[36px] rounded-full text-[#676767] hover:text-[#0D0D0D] hover:bg-[#F4F4F4] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-full bg-[#F4F4F4]">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`min-h-[38px] rounded-full text-sm font-medium transition-all duration-150 ${
            mode === "login"
              ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
              : "text-[#676767] hover:text-[#0D0D0D]"
          }`}
        >
          {isTelugu ? "లాగిన్" : "Log in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
          className={`min-h-[38px] rounded-full text-sm font-medium transition-all duration-150 ${
            mode === "signup"
              ? "bg-white text-[#0D0D0D] font-semibold shadow-2xs"
              : "text-[#676767] hover:text-[#0D0D0D]"
          }`}
        >
          {isTelugu ? "సైన్ అప్" : "Sign up"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 flex items-start gap-2.5 text-sm text-[#991B1B] leading-relaxed"
        >
          <AlertCircle className="w-4.5 h-4.5 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Email & Password Credentials Form */}
      <form onSubmit={handleEmailAuth} className="mt-5 space-y-3.5">
        {mode === "signup" && (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-medium text-[#676767] mb-1.5">
              {isTelugu ? "మీ పేరు" : "Name"}
            </label>
            <div className="relative">
              <User
                className="w-4.5 h-4.5 text-[#676767] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={isTelugu ? "ఉదా: రవి కుమార్" : "e.g., Ravi Kumar"}
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-medium text-[#676767] mb-1.5">
            {isTelugu ? "ఈమెయిల్" : "Email address"}
          </label>
          <div className="relative">
            <Mail
              className="w-4.5 h-4.5 text-[#676767] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="farmer@example.com"
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-medium text-[#676767] mb-1.5">
            {isTelugu ? "పాస్‌వర్డ్" : "Password"}
          </label>
          <div className="relative">
            <Lock
              className="w-4.5 h-4.5 text-[#676767] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="auth-password"
              type={showPassword ? "text" : "password"}
              required
              minLength={6}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isTelugu ? "కనీసం 6 అక్షరాలు" : "At least 6 characters"}
              className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl bg-[#F9F9F9] border border-[#E5E5E5] focus:border-[#0D0D0D] focus:bg-white text-base sm:text-sm text-[#0D0D0D] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-[#676767] hover:text-[#0D0D0D]"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || googleLoading}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#0D0D0D] hover:bg-[#2F2F2F] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
          <span>
            {mode === "login"
              ? isTelugu
                ? "ఈమెయిల్‌తో లాగిన్"
                : "Continue"
              : isTelugu
                ? "కొత్త ఖాతా సృష్టించు"
                : "Create account"}
          </span>
        </button>
      </form>

      {/* Divider */}
      <div className="my-5 flex items-center gap-3">
        <div className="h-px flex-1 bg-[#ECECEC]" />
        <span className="text-xs font-medium text-[#676767]">
          {isTelugu ? "లేదా" : "OR"}
        </span>
        <div className="h-px flex-1 bg-[#ECECEC]" />
      </div>

      {/* Google Sign-In */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading || googleLoading}
        className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#E5E5E5] hover:bg-[#F9F9F9] disabled:opacity-60 text-[#0D0D0D] text-sm font-medium inline-flex items-center justify-center gap-2.5 transition-colors duration-150"
      >
        {googleLoading ? (
          <Loader2 className="w-4 h-4 animate-spin text-[#0D0D0D]" aria-hidden="true" />
        ) : (
          <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.4v3.09A12 12 0 0 0 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.39 14.32a7.21 7.21 0 0 1 0-4.64V6.59H1.4a12 12 0 0 0 0 10.82l3.99-3.09Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.25 2.69 1.4 6.59l3.99 3.09A7.16 7.16 0 0 1 12 4.75Z"
            />
          </svg>
        )}
        <span>{isTelugu ? "Google తో కొనసాగండి" : "Continue with Google"}</span>
      </button>
    </div>
  );

  if (embedded) {
    return cardContent;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs overflow-y-auto flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="w-full max-w-md my-auto">{cardContent}</div>
    </div>
  );
}
