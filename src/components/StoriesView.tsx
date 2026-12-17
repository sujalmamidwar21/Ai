import { useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  Download,
  ImagePlus,
  Music,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Users,
} from 'lucide-react';
import type { Character, Soundtrack, StoryProgress, StoryScenario } from '../types/story';
import { ALL_STORY_ENDINGS } from '../data/stories';
import { CATEGORY_META } from '../data/characters';
import { sanitizeSoundtrack } from '../utils/storyLogic';
import { formatClientApiError } from '../utils/geminiResilience';
import { soundtrackSynth } from '../utils/soundtrackEngine';
import { CharacterPortrait } from './CharacterPortrait';

interface StoriesViewProps {
  stories: StoryScenario[];
  characters: Character[];
  storyProgress: StoryProgress[];
  soundtracks: Soundtrack[];
  currentUserId: string;
  initialSubTab?: 'stories' | 'music';
  isAdmin?: boolean;
  onStartStory: (story: StoryScenario, chapterNumber?: number) => void;
  onSaveSoundtrack: (track: Soundtrack) => Promise<void>;
  onDeleteSoundtrack: (trackId: string) => Promise<void>;
}

const MUSIC_MOODS = [
  'Romantic Twilight Piano',
  'Mumbai Monsoon Lo-Fi',
  'Bollywood Comedy Bounce',
  'Gothic Vampire Strings',
  'Neo-Noir Rain Suspense',
  'Campus Sunset Acoustic',
];

export function StoriesView({
  stories,
  characters,
  storyProgress,
  soundtracks,
  currentUserId,
  initialSubTab = 'stories',
  isAdmin = false,
  onStartStory,
  onSaveSoundtrack,
  onDeleteSoundtrack,
}: StoriesViewProps) {
  const [subTab, setSubTab] = useState<'stories' | 'music'>(initialSubTab);

  // Music Studio state
  const [musicPrompt, setMusicPrompt] = useState('');
  const [musicMood, setMusicMood] = useState(MUSIC_MOODS[0]);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>('image/jpeg');
  const [composing, setComposing] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setMusicError('Please choose an image smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setImagePreview(dataUrl);
      const parts = dataUrl.split(',');
      setImageBase64(parts[1] || null);
      setImageMimeType(file.type || 'image/jpeg');
      setMusicError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleComposeMusic = async () => {
    if (!musicPrompt.trim() && !imageBase64) {
      setMusicError('Describe the soundtrack or upload an inspiration image first.');
      return;
    }
    setComposing(true);
    setMusicError(null);
    try {
      const res = await fetch('/api/music/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: musicPrompt.trim(),
          mood: musicMood,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageBase64 ? imageMimeType : undefined,
        }),
      });
      const data = (await res.json()) as {
        composition?: Partial<Soundtrack>;
        error?: string;
        code?: string;
        adminDetail?: string;
      };
      if (!res.ok || !data.composition) {
        throw Object.assign(new Error(data.error || 'Could not compose soundtrack.'), {
          code: data.code,
          adminDetail: data.adminDetail,
        });
      }
      const track = sanitizeSoundtrack(
        data.composition,
        currentUserId,
        musicPrompt.trim() || `Inspired by uploaded image (${musicMood})`,
      );
      await onSaveSoundtrack(track);
      setMusicPrompt('');
      setPlayingTrackId(track.id);
      soundtrackSynth.play(track, () => setPlayingTrackId(null));
    } catch (err) {
      const apiErr = err as { code?: string; adminDetail?: string };
      setMusicError(
        formatClientApiError(err, {
          isAdmin,
          code: apiErr?.code,
          adminDetail: apiErr?.adminDetail,
        }),
      );
    } finally {
      setComposing(false);
    }
  };

  const handleTogglePlay = (track: Soundtrack) => {
    if (playingTrackId === track.id) {
      soundtrackSynth.stop();
      setPlayingTrackId(null);
    } else {
      setPlayingTrackId(track.id);
      soundtrackSynth.play(track, () => setPlayingTrackId(null));
    }
  };

  const handleDownloadWav = async (track: Soundtrack) => {
    setDownloadingId(track.id);
    try {
      const url = await soundtrackSynth.renderToWavUrl(track);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${track.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">
            Interactive Stories &amp; Soundtracks
          </h1>
          <p className="text-sm text-[#A99FB8] mt-1">
            Multi-female character sagas, 10 unlockable endings, chapter replay, and custom AI soundtrack composition
          </p>
        </div>

        <div
          className="inline-flex p-1 rounded-2xl bg-[#13111C] border border-white/[0.08] self-start"
          role="tablist"
          aria-label="Stories and Music sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'stories'}
            onClick={() => setSubTab('stories')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'stories'
                ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
                : 'text-[#A99FB8] hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Interactive Stories</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'music'}
            onClick={() => setSubTab('music')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 whitespace-nowrap ${
              subTab === 'music'
                ? 'bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white'
                : 'text-[#A99FB8] hover:text-white'
            }`}
          >
            <Music className="w-4 h-4" />
            <span>AI Music Studio</span>
          </button>
        </div>
      </div>

      {subTab === 'stories' ? (
        <div className="space-y-10">
          {/* Stories Grid */}
          <div className="grid lg:grid-cols-2 gap-6">
            {stories.map((story) => {
              const cast = story.characterIds
                .map((id) => characters.find((c) => c.id === id))
                .filter((c): c is Character => Boolean(c));
              const progress = storyProgress.find((p) => p.storyId === story.id);

              return (
                <article
                  key={story.id}
                  className="rounded-3xl bg-[#13111C] border border-white/[0.08] overflow-hidden flex flex-col hover:border-fuchsia-500/35 transition-colors"
                >
                  <div className="relative h-56">
                    <CharacterPortrait
                      name={story.title}
                      image={story.coverImage}
                      imagineStyle={story.imagineStyle}
                      className="w-full h-full"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#13111C] via-[#13111C]/35 to-transparent" />
                    <div className="absolute bottom-4 left-6 right-6">
                      <p className="text-xs text-[#E6D5F4]">
                        {CATEGORY_META[story.category].shortLabel} ·{' '}
                        {story.isMultiCharacter ? `${cast.length} Female Leads` : 'Solo Story'} ·{' '}
                        {story.chapters.length} Chapters
                      </p>
                      <h2 className="font-display text-2xl font-semibold text-white mt-0.5">
                        {story.title}
                      </h2>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                    <div className="space-y-4">
                      <p className="text-sm text-[#C6BCD4] leading-relaxed">{story.summary}</p>

                      {/* Cast strip */}
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-[#A99FB8] flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-fuchsia-400" />
                          <span>Featured Female Cast</span>
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#EFE7F8]">
                          {cast.map((member, idx) => (
                            <span key={member.id}>
                              {member.name}
                              <span className="text-[#8D829E]"> ({member.title.replace(/^Your\s+/i, '')})</span>
                              {idx < cast.length - 1 ? <span className="text-[#6E6380] ml-2">·</span> : null}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Chapters list with replay */}
                      <div className="pt-3 border-t border-white/[0.08] space-y-2">
                        <p className="text-xs font-medium text-[#A99FB8]">Chapters &amp; Alternate Replay</p>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {story.chapters.map((ch) => (
                            <button
                              key={ch.number}
                              type="button"
                              onClick={() => onStartStory(story, ch.number)}
                              className="text-left p-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] transition-colors"
                            >
                              <p className="text-xs font-semibold text-white">
                                Ch. {ch.number} — {ch.title}
                              </p>
                              <p className="text-[11px] text-[#A99FB8] line-clamp-1 mt-0.5">{ch.premise}</p>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08]">
                      <div className="text-xs text-[#A99FB8]">
                        {progress ? (
                          <span>
                            At Chapter {progress.currentChapter}
                            {progress.unlockedEndings.length > 0
                              ? ` · ${progress.unlockedEndings.length} ending unlocked`
                              : ''}
                          </span>
                        ) : (
                          <span>Multiple endings: {story.recommendedEndings.slice(0, 2).join(' · ')}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartStory(story, progress?.currentChapter || 1)}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-sm font-semibold hover:opacity-95 flex items-center gap-2 whitespace-nowrap"
                      >
                        {progress ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                        <span>{progress ? 'Continue Story' : 'Start Story'}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* 10 Unlockable Story Endings Catalog */}
          <section className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                10 Dynamic Story Endings
              </h2>
              <p className="text-sm text-[#A99FB8] mt-1">
                Every decision shapes your storyline. Replay chapters anytime to discover alternate fates.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {ALL_STORY_ENDINGS.map((ending) => {
                const unlocked = storyProgress.some((p) => p.unlockedEndings.includes(ending.type));
                return (
                  <div
                    key={ending.type}
                    className={`rounded-2xl p-4 border ${
                      unlocked
                        ? 'bg-fuchsia-950/30 border-fuchsia-500/40'
                        : 'bg-[#191625] border-white/[0.06]'
                    }`}
                  >
                    <p className="text-xs font-semibold text-white">{ending.type}</p>
                    <p className="text-[11px] text-[#A99FB8] mt-1 leading-relaxed">{ending.description}</p>
                    <p className="text-[11px] mt-2 text-[#D8B4FE]">
                      {unlocked ? 'Unlocked' : 'Discoverable in chat'}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* AI Music & Soundtrack Studio */
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-semibold text-white">
                AI Soundtrack &amp; Jingle Studio
              </h2>
              <p className="text-sm text-[#A99FB8] mt-1">
                Generate custom story soundtracks, character themes, or jingles from a text prompt or scene image.
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="music-prompt" className="block text-xs font-medium text-[#D4C9E2]">
                Describe your soundtrack or jingle
              </label>
              <textarea
                id="music-prompt"
                rows={3}
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                placeholder="e.g. Soft monsoon piano and warm strings for a rooftop confession with Aanya..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white placeholder:text-[#7A6F8C] focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="music-mood" className="block text-xs font-medium text-[#D4C9E2]">
                Musical Mood Preset
              </label>
              <select
                id="music-mood"
                value={musicMood}
                onChange={(e) => setMusicMood(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              >
                {MUSIC_MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label htmlFor="music-image-upload" className="block text-xs font-medium text-[#D4C9E2]">
                Optional Scene Image Inspiration
              </label>
              <label
                htmlFor="music-image-upload"
                className="flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-dashed border-white/20 bg-white/[0.03] hover:bg-white/[0.06] cursor-pointer px-4 py-3 text-xs text-[#D4C9E2]"
              >
                <ImagePlus className="w-4 h-4 text-fuchsia-400" />
                <span>{imagePreview ? 'Change inspiration image' : 'Upload scene image (optional)'}</span>
              </label>
              <input
                id="music-image-upload"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="sr-only"
              />
              {imagePreview && (
                <div className="relative rounded-xl overflow-hidden h-28 border border-white/10">
                  <img
                    src={imagePreview}
                    alt="Music inspiration"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setImagePreview(null);
                      setImageBase64(null);
                    }}
                    className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-xs text-white"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {musicError && (
              <p role="alert" className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
                {musicError}
              </p>
            )}

            <button
              type="button"
              disabled={composing}
              onClick={() => void handleComposeMusic()}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Music className="w-4 h-4" />
              <span>{composing ? 'Composing Soundtrack...' : 'Generate Custom Soundtrack'}</span>
            </button>
          </div>

          {/* Saved Soundtracks Library */}
          <div className="lg:col-span-7 rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold text-white">Your Story Soundtracks</h2>
                <p className="text-xs text-[#A99FB8] mt-0.5 tabular-nums">
                  {soundtracks.length} {soundtracks.length === 1 ? 'track' : 'tracks'} ready for live playback &amp; WAV export
                </p>
              </div>
              {playingTrackId && (
                <button
                  type="button"
                  onClick={() => {
                    soundtrackSynth.stop();
                    setPlayingTrackId(null);
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-xs font-medium text-rose-200 flex items-center gap-1.5"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Audio</span>
                </button>
              )}
            </div>

            {soundtracks.length === 0 ? (
              <div className="rounded-2xl bg-[#191625] border border-white/[0.06] p-8 text-center space-y-2">
                <p className="text-sm font-medium text-white">No soundtracks composed yet</p>
                <p className="text-xs text-[#A99FB8]">
                  Enter a prompt like “Rainy evening cafe romance” or upload an image to compose a live playable score.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {soundtracks.map((track) => {
                  const isPlaying = playingTrackId === track.id;
                  return (
                    <div
                      key={track.id}
                      className="rounded-2xl bg-[#191625] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] text-[#D8B4FE] tabular-nums">
                          {track.mood} · {track.keySignature} · {track.tempo} BPM
                        </p>
                        <h3 className="font-display text-lg font-semibold text-white truncate">
                          {track.title}
                        </h3>
                        <p className="text-xs text-[#A99FB8] line-clamp-2">
                          {track.description || track.prompt}
                        </p>
                        <p className="text-[11px] font-mono text-[#8D829E] truncate">
                          Chords: {track.chords.join(' — ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePlay(track)}
                          aria-label={isPlaying ? `Stop ${track.title}` : `Play ${track.title}`}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          {isPlaying ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span>{isPlaying ? 'Stop' : 'Play'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === track.id}
                          onClick={() => void handleDownloadWav(track)}
                          aria-label={`Download WAV for ${track.title}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-white flex items-center justify-center"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteSoundtrack(track.id)}
                          aria-label={`Delete ${track.title}`}
                          className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-rose-300 flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
