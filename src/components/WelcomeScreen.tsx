import { useState } from 'react';
import { ArrowRight, BookOpen, ShieldCheck, X } from 'lucide-react';
import { HERO_BANNER_IMAGE } from '../data/characters';

interface WelcomeScreenProps {
  onGoogleSignIn: () => Promise<void>;
  onPreviewContinue: () => void;
  authLoading: boolean;
  authError: string | null;
}

export function WelcomeScreen({
  onGoogleSignIn,
  onPreviewContinue,
  authLoading,
  authError,
}: WelcomeScreenProps) {
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);

  return (
    <div className="relative min-h-screen bg-[#09080D] text-[#F7F4FA] overflow-hidden flex flex-col">
      {/* Cinematic animated nocturnal backdrop */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src={HERO_BANNER_IMAGE}
          alt="Twilight city terrace backdrop"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-40 scale-105 animate-ambient-drift"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#09080D] via-[#09080D]/85 to-[#1A0D24]/65" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09080D] via-transparent to-[#09080D]/60" />
      </div>

      {/* Minimal Top Brand Bar */}
      <header className="relative z-10 max-w-7xl w-full mx-auto px-6 py-6 flex items-center justify-between">
        <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          AI STORY
        </span>
        <div className="flex items-center gap-6 text-sm text-[#A99FB8]">
          <button
            type="button"
            onClick={() => setLegalModal('privacy')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => setLegalModal('terms')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Terms & Conditions
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-8">
          <p className="text-sm text-[#D6B8E8] tracking-wide">
            60+ Original Female Characters · Interactive Romance, Comedy, Fantasy & Mystery
          </p>

          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold leading-[1.08] text-white max-w-2xl">
            Welcome to AI STORY. Step inside every chapter as the main character.
          </h1>

          <p className="text-base sm:text-lg text-[#C6BCD4] max-w-xl leading-relaxed">
            Experience movie-like interactive storytelling with 60+ distinct female AI companions,
            multi-character sagas, persistent cloud memory, English, Hindi, Marathi &amp; Hinglish
            dialogue, voice transcription, and custom soundtracks.
          </p>

          {authError && (
            <div
              role="alert"
              className="max-w-md rounded-xl bg-rose-950/70 border border-rose-500/40 px-4 py-3 text-sm text-rose-200"
            >
              {authError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 pt-2 max-w-lg">
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void onGoogleSignIn()}
              className="min-h-[50px] px-7 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white font-semibold text-sm flex items-center justify-center gap-3 shadow-lg shadow-fuchsia-950/50 hover:opacity-95 active:scale-[0.99] transition-all disabled:opacity-60 whitespace-nowrap"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.18v2.98h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.18 14.69 3.25 12.17 3.25 7.21 3.25 3.2 7.26 3.2 12.22s4.01 8.97 8.97 8.97c5.18 0 8.61-3.64 8.61-8.77 0-.59-.06-1.04-.15-1.32z"
                />
              </svg>
              <span>{authLoading ? 'Signing in with Google...' : 'Continue with Google'}</span>
            </button>

            <button
              type="button"
              onClick={onPreviewContinue}
              className="min-h-[50px] px-6 py-3 rounded-xl bg-white/[0.06] border border-white/15 text-[#F7F4FA] font-medium text-sm flex items-center justify-center gap-2 hover:bg-white/[0.11] transition-colors whitespace-nowrap"
            >
              <span>Explore Preview</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="pt-4 border-t border-white/10 grid grid-cols-3 gap-6 max-w-lg text-sm">
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-white">60+</p>
              <p className="text-[#A99FB8] text-xs mt-0.5">Unique Female Personas</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-white">10</p>
              <p className="text-[#A99FB8] text-xs mt-0.5">Unlockable Endings</p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-white">4</p>
              <p className="text-[#A99FB8] text-xs mt-0.5">Languages Supported</p>
            </div>
          </div>
        </div>

        {/* Right Editorial Feature Card */}
        <div className="lg:col-span-5">
          <div className="rounded-3xl bg-[#13111C]/90 border border-white/10 overflow-hidden shadow-2xl">
            <div className="relative h-64 sm:h-72">
              <img
                src="/src/assets/images/portrait_romance_aanya_1797312292011.jpg"
                alt="Aanya in a rainy twilight cafe"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_42%]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#13111C] via-[#13111C]/15 to-transparent" />
              <div className="absolute bottom-4 left-6 right-6">
                <p className="text-xs text-[#E3C8F2]">Romance · Chapter 1 · Persistent Memory</p>
                <p className="font-display text-2xl text-white mt-0.5">Aanya — Childhood Best Friend</p>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-[#D8CFE4] italic leading-relaxed">
                “You are seven minutes late—still breaking your own record. I already ordered your
                usual cutting chai. Now sit down and tell me what has been on your mind all week.”
              </p>
              <div className="flex items-center justify-between text-xs text-[#A99FB8] pt-2 border-t border-white/10">
                <span className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-fuchsia-400" />
                  Dynamic story branches
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-400" />
                  18+ Adult Verified Options
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 max-w-7xl w-full mx-auto px-6 py-5 border-t border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#8D829E]">
        <span>© {new Date().getFullYear()} AI STORY. All default characters are fictional female adults (18+).</span>
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-white">
            Privacy Policy
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" onClick={() => setLegalModal('terms')} className="hover:text-white">
            Terms & Conditions
          </button>
        </div>
      </footer>

      {/* Privacy / Terms Modal */}
      {legalModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={legalModal === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
        >
          <div className="max-w-lg w-full rounded-2xl bg-[#13111C] border border-white/15 p-6 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">
                {legalModal === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
              </h2>
              <button
                type="button"
                aria-label="Close legal notice"
                onClick={() => setLegalModal(null)}
                className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#A99FB8] hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {legalModal === 'privacy' ? (
              <div className="text-sm text-[#C6BCD4] space-y-3 leading-relaxed">
                <p>
                  AI STORY authenticates your account using Firebase Authentication with Google
                  Sign-In and stores your conversations, long-term character memories, custom
                  characters, and story progress privately in Cloud Firestore.
                </p>
                <p>
                  Your private profile, chats, memories, and saved preferences are protected by
                  owner-only Firestore Security Rules and are never visible to other users. You may
                  edit or delete your saved memories, custom characters, and conversations at any
                  time.
                </p>
                <p>
                  Voice recordings submitted for transcription are processed strictly to return your
                  transcript text and are not published publicly.
                </p>
              </div>
            ) : (
              <div className="text-sm text-[#C6BCD4] space-y-3 leading-relaxed">
                <p>
                  AI STORY provides interactive fictional storytelling and roleplay powered by AI.
                  All characters are fictional female adult personas aged 18 or older.
                </p>
                <p>
                  Mature and adult romantic modes require explicit 18+ age verification and
                  consensual boundary preferences. Romantic or mature scenarios involving minors are
                  strictly prohibited across all default and custom characters.
                </p>
                <p>
                  Publicly shared custom characters are subject to community safety guidelines and
                  moderation review.
                </p>
              </div>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalModal(null)}
                className="px-5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-medium text-white"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
