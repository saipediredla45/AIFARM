import { AlertTriangle, RefreshCw } from "lucide-react";
import { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Farm AI ErrorBoundary caught:", error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: "" });
  };

  render() {
    if (this.state.hasError) {
      let friendlyText =
        "Something went wrong while loading Farm AI. Please reload or try again.";
      if (this.state.message.includes("Missing or insufficient permissions")) {
        friendlyText =
          "Your account needs verified access to sync cloud farming memories. Please verify your email or sign in with Google.";
      }

      return (
        <div className="min-h-screen bg-[#F9F9F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E5E5E5] rounded-2xl p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h1 className="font-display text-xl font-bold text-[#0D0D0D]">
              Farm AI hit a snag
            </h1>
            <p className="text-sm text-[#64748B] leading-relaxed">{friendlyText}</p>
            <button
              type="button"
              onClick={this.handleReset}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-[#0F172A] hover:bg-[#059669] text-white text-sm font-medium inline-flex items-center gap-2 transition-colors duration-150"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Try Again</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
