import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Brain,
  Heart,
  LogOut,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  Character,
  CharacterMemory,
  FavouriteItem,
  ImagineStyle,
  NarrativeLength,
  SupportedLanguage,
  UserPreferences,
  UserProfile,
} from '../types/story';
import { IMAGINE_STYLE_PRESETS } from '../data/characters';
import { formatClientApiError, type ApiDiagnosticsSnapshot } from '../utils/geminiResilience';
import { CharacterPortrait } from './CharacterPortrait';

interface ProfileViewProps {
  profile: UserProfile;
  preferences: UserPreferences;
  memories: CharacterMemory[];
  favourites: FavouriteItem[];
  characters: Character[];
  isCloudSignedIn: boolean;
  isAdmin?: boolean;
  getAdminToken?: () => Promise<string | null>;
  onSaveProfile: (next: UserProfile) => Promise<void>;
  onSavePreferences: (next: UserPreferences) => Promise<void>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  onRemoveFavourite: (favId: string) => Promise<void>;
  onStartCharacterChat: (character: Character) => void;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ProfileView({
  profile,
  preferences,
  memories,
  favourites,
  characters,
  isCloudSignedIn,
  isAdmin = false,
  getAdminToken,
  onSaveProfile,
  onSavePreferences,
  onDeleteMemory,
  onRemoveFavourite,
  onStartCharacterChat,
  onGoogleSignIn,
  onSignOut,
}: ProfileViewProps) {
  const [draftProfile, setDraftProfile] = useState<UserProfile>(profile);
  const [draftPrefs, setDraftPrefs] = useState<UserPreferences>(preferences);
  const [imaginePrompt, setImaginePrompt] = useState(profile.imaginePrompt || '');
  const [imagining, setImagining] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Admin-only API Diagnostics state
  const [diagnostics, setDiagnostics] = useState<ApiDiagnosticsSnapshot | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [diagTesting, setDiagTesting] = useState(false);
  const [diagNotice, setDiagNotice] = useState<string | null>(null);

  const loadAdminDiagnostics = useCallback(async () => {
    if (!isAdmin || !isCloudSignedIn || !getAdminToken) return;
    setDiagLoading(true);
    setDiagNotice(null);
    try {
      const token = await getAdminToken();
      if (!token) return;
      const res = await fetch('/api/admin/diagnostics', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as { diagnostics?: ApiDiagnosticsSnapshot; error?: string };
      if (!res.ok || !data.diagnostics) {
        throw new Error(data.error || 'Could not load diagnostics.');
      }
      setDiagnostics(data.diagnostics);
    } catch (err) {
      setDiagNotice(err instanceof Error ? err.message : 'Diagnostics unavailable.');
    } finally {
      setDiagLoading(false);
    }
  }, [getAdminToken, isAdmin, isCloudSignedIn]);

  const handleTestApiConnection = async () => {
    if (!isAdmin || !isCloudSignedIn || !getAdminToken) return;
    setDiagTesting(true);
    setDiagNotice(null);
    try {
      const token = await getAdminToken();
      if (!token) return;
      const res = await fetch('/api/admin/diagnostics/test', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        ok?: boolean;
        testedModel?: string;
        replyPreview?: string;
        error?: string;
        diagnostics?: ApiDiagnosticsSnapshot;
      };
      if (data.diagnostics) {
        setDiagnostics(data.diagnostics);
      }
      if (!res.ok || !data.ok) {
        setDiagNotice(data.error || 'API connection test failed.');
      } else {
        setDiagNotice(`Connected cleanly to ${data.testedModel} (${data.replyPreview || 'OK'}).`);
      }
    } catch (err) {
      setDiagNotice(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setDiagTesting(false);
    }
  };

  useEffect(() => {
    if (isAdmin && isCloudSignedIn) {
      void loadAdminDiagnostics();
    }
  }, [isAdmin, isCloudSignedIn, loadAdminDiagnostics]);

  const handleImagineProfile = async () => {
    if (!imaginePrompt.trim()) {
      setErrorMsg('Describe how you imagine yourself inside your stories first.');
      return;
    }
    setImagining(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await fetch('/api/profile/imagine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: draftProfile.displayName,
          prompt: imaginePrompt.trim(),
          style: draftProfile.imagineStyle,
        }),
      });
      const data = (await res.json()) as {
        imagined?: {
          personaTitle?: string;
          sceneDescription?: string;
          bioLine?: string;
          recommendedStyle?: ImagineStyle;
          accentColor?: string;
        };
        error?: string;
        code?: string;
        adminDetail?: string;
      };
      if (!res.ok || !data.imagined) {
        throw Object.assign(new Error(data.error || 'Could not imagine your profile right now.'), {
          code: data.code,
          adminDetail: data.adminDetail,
        });
      }

      const validStyle: ImagineStyle =
        data.imagined.recommendedStyle && data.imagined.recommendedStyle in IMAGINE_STYLE_PRESETS
          ? data.imagined.recommendedStyle
          : draftProfile.imagineStyle;

      const updated: UserProfile = {
        ...draftProfile,
        imaginePrompt: imaginePrompt.trim().slice(0, 400),
        imaginePersonaTitle: (data.imagined.personaTitle || draftProfile.imaginePersonaTitle).slice(0, 100),
        imagineScene: (data.imagined.sceneDescription || draftProfile.imagineScene).slice(0, 600),
        bio: (data.imagined.bioLine || draftProfile.bio).slice(0, 400),
        imagineStyle: validStyle,
        imagineAccent: (data.imagined.accentColor || '#E879F9').slice(0, 40),
      };
      setDraftProfile(updated);
      await onSaveProfile(updated);
      setNotice('Your imagined profile persona is saved—every female character now recognizes it!');
    } catch (err) {
      const apiErr = err as { code?: string; adminDetail?: string };
      setErrorMsg(
        formatClientApiError(err, {
          isAdmin,
          code: apiErr?.code,
          adminDetail: apiErr?.adminDetail,
        }),
      );
    } finally {
      setImagining(false);
    }
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      await onSaveProfile({ ...draftProfile, imaginePrompt });
      await onSavePreferences({
        ...draftPrefs,
        adultModeEnabled: draftPrefs.adultConsentConfirmed ? draftPrefs.adultModeEnabled : false,
      });
      setNotice('Profile, Imagine Persona, and storytelling preferences saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">
            Your Profile &amp; Imagine Studio
          </h1>
          <p className="text-sm text-[#A99FB8] mt-1">
            Shape how every character sees you, manage long-term memories, and set language &amp; 18+ preferences.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!isCloudSignedIn && (
            <button
              type="button"
              onClick={() => void onGoogleSignIn()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-xs sm:text-sm font-semibold text-white whitespace-nowrap"
            >
              Sign in with Google to Sync Cloud
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs sm:text-sm text-[#DFD5EA] flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>{isCloudSignedIn ? 'Sign Out' : 'Back to Welcome'}</span>
          </button>
        </div>
      </div>

      {/* IMAGINE YOUR PROFILE STUDIO ("Make every person imagine in their profile") */}
      <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] overflow-hidden">
        <div className="grid lg:grid-cols-12">
          {/* Visual Imagine Portrait Card */}
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-[340px] flex flex-col justify-end p-6">
            <CharacterPortrait
              name={draftProfile.displayName}
              image={draftProfile.photoUrl}
              imagineStyle={draftProfile.imagineStyle}
              className="absolute inset-0 w-full h-full"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09080D] via-[#09080D]/45 to-transparent" />
            <div className="relative z-10 space-y-1.5">
              <p className="text-xs text-[#E6D5F4]">
                Main Character Imagine Card · {IMAGINE_STYLE_PRESETS[draftProfile.imagineStyle]?.label}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                {draftProfile.displayName}
              </h2>
              <p className="text-sm font-medium text-[#F0ABFC]">{draftProfile.imaginePersonaTitle}</p>
              <p className="text-xs text-[#D8CFE4] leading-relaxed line-clamp-3">
                {draftProfile.imagineScene}
              </p>
            </div>
          </div>

          {/* Imagine Prompt & Identity Controls */}
          <div className="lg:col-span-7 p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                Imagine Yourself in Every Story
              </h2>
              <p className="text-xs sm:text-sm text-[#A99FB8] mt-1">
                Describe who you imagine yourself as—a charming monsoon architect, midnight detective,
                university musician, or royal traveler. Every character adapts to your imagined persona.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="profile-name" className="block text-xs font-medium text-[#D8CEE5]">
                  Your Main-Character Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={80}
                  value={draftProfile.displayName}
                  onChange={(e) => setDraftProfile({ ...draftProfile, displayName: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="profile-imagine-style" className="block text-xs font-medium text-[#D8CEE5]">
                  Visual Mood Atmosphere
                </label>
                <select
                  id="profile-imagine-style"
                  value={draftProfile.imagineStyle}
                  onChange={(e) =>
                    setDraftProfile({ ...draftProfile, imagineStyle: e.target.value as ImagineStyle })
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
                >
                  {(Object.keys(IMAGINE_STYLE_PRESETS) as ImagineStyle[]).map((style) => (
                    <option key={style} value={style}>
                      {IMAGINE_STYLE_PRESETS[style].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-imagine-prompt" className="block text-xs font-medium text-[#D8CEE5]">
                Imagine Prompt
              </label>
              <textarea
                id="profile-imagine-prompt"
                rows={2}
                maxLength={400}
                value={imaginePrompt}
                onChange={(e) => setImaginePrompt(e.target.value)}
                placeholder="e.g. A warm, witty filmmaker driving through rainy Mumbai nights with a vintage camera..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white placeholder:text-[#7A6F8C] focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={imagining}
                onClick={() => void handleImagineProfile()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4" />
                <span>{imagining ? 'Imagining Your Profile...' : 'Imagine My Profile'}</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveAll()}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-white text-sm font-medium flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save All Changes'}</span>
              </button>
            </div>

            {errorMsg && (
              <p role="alert" className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
                {errorMsg}
              </p>
            )}
            {notice && (
              <p role="status" className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-xl p-3">
                {notice}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Preferences & 18+ Adult Verification */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-5">
          <h2 className="font-display text-2xl font-semibold text-white">
            Language &amp; Storytelling Preferences
          </h2>

          <div className="space-y-2">
            <label htmlFor="pref-language" className="block text-xs font-medium text-[#D8CEE5]">
              Preferred Conversation Language
            </label>
            <select
              id="pref-language"
              value={draftPrefs.preferredLanguage}
              onChange={(e) =>
                setDraftPrefs({
                  ...draftPrefs,
                  preferredLanguage: e.target.value as SupportedLanguage,
                })
              }
              className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white"
            >
              <option value="auto">Auto-Detect (English, Hindi, Marathi, Hinglish)</option>
              <option value="English">English</option>
              <option value="Hindi">Hindi (हिन्दी)</option>
              <option value="Marathi">Marathi (मराठी)</option>
              <option value="Hinglish">Hinglish</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="pref-length" className="block text-xs font-medium text-[#D8CEE5]">
              Response Style &amp; Pacing
            </label>
            <select
              id="pref-length"
              value={draftPrefs.narrativeLength}
              onChange={(e) =>
                setDraftPrefs({
                  ...draftPrefs,
                  narrativeLength: e.target.value as NarrativeLength,
                })
              }
              className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white"
            >
              <option value="concise">Concise — snappy fast banter</option>
              <option value="balanced">Balanced — natural lively conversation</option>
              <option value="cinematic">Cinematic — expressive deeper dialogue</option>
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="pref-boundaries" className="block text-xs font-medium text-[#D8CEE5]">
              Personal Content Boundaries
            </label>
            <textarea
              id="pref-boundaries"
              rows={2}
              maxLength={300}
              value={draftPrefs.contentBoundaries}
              onChange={(e) => setDraftPrefs({ ...draftPrefs, contentBoundaries: e.target.value })}
              className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white"
            />
          </div>
        </section>

        <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                Adult 18+ Verification &amp; Mode
              </h2>
              <p className="text-xs text-[#A99FB8] mt-1 leading-relaxed">
                All participants in mature romantic storytelling must be consenting adults (18+).
                Confirm your age to enable consensual adult romance depth.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#191625] border border-white/[0.07] cursor-pointer">
            <input
              type="checkbox"
              checked={draftPrefs.adultConsentConfirmed}
              onChange={(e) => {
                const checked = e.target.checked;
                setDraftProfile({ ...draftProfile, ageVerified: checked });
                setDraftPrefs({
                  ...draftPrefs,
                  adultConsentConfirmed: checked,
                  adultModeEnabled: checked ? draftPrefs.adultModeEnabled : false,
                });
              }}
              className="mt-1 accent-fuchsia-500 w-4 h-4"
            />
            <span className="text-sm text-[#E9E1F2] leading-relaxed">
              I confirm that I am at least 18 years old and agree to respectful, consensual adult
              fictional storytelling boundaries.
            </span>
          </label>

          <label
            className={`flex items-center justify-between p-4 rounded-2xl bg-[#191625] border border-white/[0.07] ${
              draftPrefs.adultConsentConfirmed ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
            }`}
          >
            <div>
              <p className="text-sm font-medium text-white">Enable Mature Adult Romance Mode (18+)</p>
              <p className="text-xs text-[#A99FB8] mt-0.5">
                Unlocks deeper passionate romance with 18+ adult characters while honoring your boundaries.
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!draftPrefs.adultConsentConfirmed}
              checked={draftPrefs.adultModeEnabled}
              onChange={(e) => setDraftPrefs({ ...draftPrefs, adultModeEnabled: e.target.checked })}
              className="accent-rose-500 w-5 h-5"
            />
          </label>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveAll()}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-sm font-semibold text-white"
          >
            {saving ? 'Saving Preferences...' : 'Save Preferences'}
          </button>
        </section>
      </div>

      {/* Saved Memories & Favourites */}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-white flex items-center gap-2">
              <Brain className="w-5 h-5 text-fuchsia-400" />
              <span>Saved Long-Term Memories</span>
            </h2>
            <span className="text-xs text-[#A99FB8] tabular-nums">{memories.length}</span>
          </div>

          {memories.length === 0 ? (
            <p className="text-sm text-[#A99FB8]">
              As you talk with characters, key promises, first meetings, arguments, and milestones are remembered here.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {memories.map((mem) => {
                const char = characters.find((c) => c.id === mem.characterId);
                return (
                  <div
                    key={mem.id}
                    className="rounded-2xl bg-[#191625] border border-white/[0.06] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-[11px] text-[#D8B4FE]">
                        {char?.name || mem.characterId} · {mem.category.replace('_', ' ')}
                      </p>
                      <p className="text-sm font-medium text-white">{mem.title}</p>
                      <p className="text-xs text-[#A99FB8] leading-relaxed">{mem.content}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete memory ${mem.title}`}
                      onClick={() => void onDeleteMemory(mem.id)}
                      className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-rose-500/20 text-rose-300 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-white flex items-center gap-2">
              <Heart className="w-5 h-5 text-rose-400" />
              <span>Favourites</span>
            </h2>
            <span className="text-xs text-[#A99FB8] tabular-nums">{favourites.length}</span>
          </div>

          {favourites.length === 0 ? (
            <p className="text-sm text-[#A99FB8]">
              Heart your favorite female characters or memorable dialogue moments to revisit them anytime.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {favourites.map((fav) => {
                const char =
                  fav.itemType === 'character'
                    ? characters.find((c) => c.id === fav.targetId)
                    : undefined;
                return (
                  <div
                    key={fav.id}
                    className="rounded-2xl bg-[#191625] border border-white/[0.06] p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {char && (
                        <CharacterPortrait
                          characterId={char.id}
                          name={char.name}
                          category={char.category}
                          image={char.profileImage}
                          imagineStyle={char.imagineStyle}
                          size="sm"
                          className="w-11 h-11 rounded-xl shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-[11px] text-[#D8B4FE] capitalize">{fav.itemType}</p>
                        <p className="text-sm font-medium text-white truncate">{fav.label}</p>
                        {fav.snippet && (
                          <p className="text-xs text-[#A99FB8] line-clamp-1 mt-0.5">{fav.snippet}</p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {char && (
                        <button
                          type="button"
                          onClick={() => onStartCharacterChat(char)}
                          className="min-h-[36px] px-3 rounded-lg bg-white/[0.08] hover:bg-fuchsia-600 text-xs text-white"
                        >
                          Start Chat
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove favourite ${fav.label}`}
                        onClick={() => void onRemoveFavourite(fav.id)}
                        className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-rose-500/20 text-rose-300 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Administrator-Only API Diagnostics (Hidden from Regular Users) */}
      {isAdmin && isCloudSignedIn && (
        <section
          data-testid="admin-diagnostics-section"
          className="rounded-3xl bg-[#13111C] border border-fuchsia-500/25 p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Activity className="w-6 h-6 text-fuchsia-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-2xl font-semibold text-white">
                  API Diagnostics (Admin Only)
                </h2>
                <p className="text-xs text-[#A99FB8] mt-0.5">
                  Visible exclusively to the verified administrator account. API keys are never displayed or transmitted.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={diagLoading}
                onClick={() => void loadAdminDiagnostics()}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-white flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                disabled={diagTesting}
                onClick={() => void handleTestApiConnection()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-xs font-semibold text-white hover:opacity-95 disabled:opacity-60"
              >
                {diagTesting ? 'Testing Gemini...' : 'Test API Connection'}
              </button>
            </div>
          </div>

          {diagNotice && (
            <p
              role="status"
              className="text-xs text-[#F2E6FF] bg-fuchsia-950/40 border border-fuchsia-500/30 rounded-xl p-3"
            >
              {diagNotice}
            </p>
          )}

          {diagnostics && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="rounded-2xl bg-[#191625] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-[#9A8FB0]">Connection Status</p>
                  <p className="text-sm font-semibold text-white capitalize">
                    {diagnostics.connectionStatus.replace('_', ' ')}
                  </p>
                  <p className="text-[11px] text-[#C6BCD4]">{diagnostics.apiKeyStatusLabel}</p>
                </div>

                <div className="rounded-2xl bg-[#191625] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-[#9A8FB0]">Active &amp; Fallback Models</p>
                  <p className="text-sm font-semibold text-[#F0ABFC] truncate">
                    {diagnostics.currentModel}
                  </p>
                  <p className="text-[11px] text-[#C6BCD4] truncate">
                    Fallback: {diagnostics.fallbackModel}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#191625] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-[#9A8FB0]">Last Request Metrics</p>
                  <p className="text-sm font-semibold text-white tabular-nums">
                    {diagnostics.lastRequestStatus.toUpperCase()}
                    {diagnostics.lastHttpStatus ? ` · HTTP ${diagnostics.lastHttpStatus}` : ''}
                  </p>
                  <p className="text-[11px] text-[#C6BCD4] tabular-nums">
                    {diagnostics.lastDurationMs !== null ? `${diagnostics.lastDurationMs} ms` : '—'} ·{' '}
                    {diagnostics.lastRetryCount} retries
                  </p>
                </div>

                <div className="rounded-2xl bg-[#191625] border border-white/[0.07] p-3.5 space-y-1">
                  <p className="text-[#9A8FB0]">Token Usage &amp; Limits</p>
                  <p className="text-sm font-semibold text-white tabular-nums">
                    {diagnostics.lastTokenUsage?.totalTokens
                      ? `${diagnostics.lastTokenUsage.totalTokens} tokens`
                      : 'No usage yet'}
                  </p>
                  <p className="text-[11px] text-[#C6BCD4] tabular-nums">
                    429s: {diagnostics.rateLimitErrorsCount} · Quota: {diagnostics.quotaErrorsCount}
                  </p>
                </div>
              </div>

              {(diagnostics.modelConfigWarning || diagnostics.lastErrorMessage) && (
                <div className="rounded-2xl bg-amber-950/40 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <div className="space-y-1">
                    {diagnostics.modelConfigWarning && <p>{diagnostics.modelConfigWarning}</p>}
                    {diagnostics.lastErrorMessage && (
                      <p>
                        Last Error ({diagnostics.lastErrorCode || 'ERR'}): {diagnostics.lastErrorMessage}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {diagnostics.recentEvents.length > 0 && (
                <div className="rounded-2xl bg-[#191625] border border-white/[0.06] p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-white">Recent Server Gemini Events</p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto text-[11px] font-mono text-[#C6BCD4]">
                    {diagnostics.recentEvents.map((ev) => (
                      <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.05] pb-1">
                        <span className="truncate">
                          {ev.endpoint} · {ev.model}
                          {ev.usedFallback ? ' (fallback)' : ''}
                        </span>
                        <span className={ev.status === 'success' ? 'text-emerald-300' : 'text-rose-300'}>
                          HTTP {ev.httpStatus} · {ev.durationMs}ms · {ev.retryCount}r
                          {ev.errorCode ? ` [${ev.errorCode}]` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
