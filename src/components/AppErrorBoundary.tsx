import { Component, type ErrorInfo, type ReactNode } from 'react';
import { clearDiscoveryAndSearchCachesDetailed, clearSessionAppStorage } from '../utils/appReset';

interface AppErrorBoundaryProps {
  children: ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keep diagnostics local; never send listener data or playback history to a server.
    console.error('MusicKK UI recovered from a render error.', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="grid min-h-screen place-items-center bg-[#07050d] px-6 text-white">
          <section
            role="alert"
            className="w-full max-w-md rounded-3xl border border-violet-400/20 bg-[#120b24]/90 p-7 text-center shadow-[0_0_60px_rgba(139,92,246,0.25)] backdrop-blur-xl"
          >
            <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-violet-300/30 bg-[#8B5CF6]/20 text-[#A78BFA]">
              <span className="text-2xl font-black">M</span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              MusicKK hit an unexpected error
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">
              A temporary issue occurred while rendering. You can reload the app, or reset cached local data if the issue persists.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="musickk-glow-btn rounded-full px-5 py-2.5 text-xs font-extrabold text-white transition active:scale-95"
              >
                Reload MusicKK
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    clearDiscoveryAndSearchCachesDetailed(localStorage, { includeRecentSearches: true });
                    clearSessionAppStorage(sessionStorage);
                  } catch {
                    // Ignore storage errors
                  }
                  window.location.reload();
                }}
                className="rounded-full border border-white/15 bg-white/10 px-5 py-2.5 text-xs font-bold text-zinc-300 transition hover:bg-white/20 hover:text-white active:scale-95"
              >
                Clear Cache &amp; Reload
              </button>
            </div>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}
