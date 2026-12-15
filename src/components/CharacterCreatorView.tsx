import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Copy, Edit3, ImagePlus, MessageCircle, Save, ShieldCheck, Trash2 } from 'lucide-react';
import type {
  Character,
  CharacterCategory,
  CustomCharacterFormInput,
  ImagineStyle,
} from '../types/story';
import { CATEGORY_META, IMAGINE_STYLE_PRESETS } from '../data/characters';
import {
  BLUEPRINT_LIMITS,
  parseBoundedTagList,
  sanitizeDialogueOnly,
  validateCustomCharacterInput,
} from '../utils/storyLogic';
import { uploadCustomCharacterPortraitFile } from '../services/storyStore';
import { CharacterPortrait } from './CharacterPortrait';

interface CharacterCreatorViewProps {
  customCharacters: Character[];
  currentUserId: string;
  editingCharacter: Character | null;
  onSaveCharacter: (character: Character, isEdit: boolean) => Promise<void>;
  onDeleteCharacter: (characterId: string) => Promise<void>;
  onDuplicateCharacter: (character: Character) => Promise<void>;
  onSelectForEdit: (character: Character | null) => void;
  onStartChat: (character: Character) => void;
}

const EMPTY_FORM: CustomCharacterFormInput = {
  name: '',
  age: 23,
  category: 'romance',
  profileImage: '',
  imagineStyle: 'velvet_noir',
  personality: '',
  background: '',
  appearance: '',
  relationshipType: '',
  speakingStyle: '',
  interestsText: '',
  likesText: '',
  dislikesText: '',
  openingDialogue: '',
  storySetting: '',
  aiInstructions: '',
  visibility: 'private',
};

function formFromCharacter(c: Character): CustomCharacterFormInput {
  return {
    name: c.name,
    age: Math.max(18, c.age),
    category: c.category,
    profileImage: c.profileImage || '',
    imagineStyle: c.imagineStyle || 'velvet_noir',
    personality: c.personality,
    background: c.background,
    appearance: c.appearance,
    relationshipType: c.relationshipType,
    speakingStyle: c.speakingStyle,
    interestsText: c.interests.join(', '),
    likesText: c.likes.join(', '),
    dislikesText: c.dislikes.join(', '),
    openingDialogue: c.firstMessage,
    storySetting: c.storySetting,
    aiInstructions: c.aiInstructions,
    visibility: c.visibility || 'private',
  };
}

export function CharacterCreatorView({
  customCharacters,
  currentUserId,
  editingCharacter,
  onSaveCharacter,
  onDeleteCharacter,
  onDuplicateCharacter,
  onSelectForEdit,
  onStartChat,
}: CharacterCreatorViewProps) {
  const [form, setForm] = useState<CustomCharacterFormInput>(
    editingCharacter ? formFromCharacter(editingCharacter) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (editingCharacter) {
      setForm(formFromCharacter(editingCharacter));
      setErrors({});
      setStatusMessage(null);
    }
  }, [editingCharacter]);

  const handlePortraitUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrors((prev) => ({ ...prev, profileImage: 'Please choose an image smaller than 5 MB.' }));
      return;
    }
    setUploadingImage(true);
    setErrors((prev) => ({ ...prev, profileImage: '' }));
    try {
      const url = await uploadCustomCharacterPortraitFile(
        currentUserId,
        editingCharacter?.id || form.name || 'custom_portrait',
        file,
      );
      setForm((prev) => ({ ...prev, profileImage: url }));
    } catch {
      setErrors((prev) => ({ ...prev, profileImage: 'Could not upload portrait right now.' }));
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const ownCharacters = customCharacters.filter((c) => c.ownerId === currentUserId);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateCustomCharacterInput(form);
    if (!validation.valid) {
      setErrors(validation.errors);
      setStatusMessage(null);
      return;
    }

    setErrors({});
    setSaving(true);
    setStatusMessage(null);
    try {
      const charPayload: Character = {
        id: editingCharacter?.id || '',
        ownerId: currentUserId,
        name: form.name.trim(),
        title: form.relationshipType.trim(),
        gender: 'female',
        age: Math.max(18, Math.min(1000, Number(form.age))),
        category: form.category,
        profileImage: form.profileImage.trim(),
        imagineStyle: form.imagineStyle,
        accentGradient: 'from-fuchsia-600/80 via-purple-700/65 to-black',
        personality: form.personality.trim(),
        background: form.background.trim(),
        appearance: form.appearance.trim(),
        speakingStyle: form.speakingStyle.trim() || 'Natural, expressive, emotionally responsive.',
        interests: parseBoundedTagList(form.interestsText),
        likes: parseBoundedTagList(form.likesText),
        dislikes: parseBoundedTagList(form.dislikesText),
        relationshipType: form.relationshipType.trim(),
        emotionalTraits: form.personality.trim().slice(0, 180),
        storyIntro: form.storySetting.trim() || form.background.trim().slice(0, 200),
        firstMessage: sanitizeDialogueOnly(form.openingDialogue.trim(), [form.name.trim()]),
        storySetting: form.storySetting.trim(),
        aiInstructions:
          form.aiInstructions.trim() ||
          'Speak directly as this adult female character using spoken dialogue only — zero narration or stage actions.',
        visibility: form.visibility,
        moderationStatus: 'approved',
        isCustom: true,
        isAdult: form.category === 'mature',
        createdAt: editingCharacter?.createdAt,
      };

      await onSaveCharacter(charPayload, Boolean(editingCharacter));
      setStatusMessage(
        editingCharacter
          ? `Updated ${charPayload.name} securely in Firestore.`
          : `Saved ${charPayload.name} securely. Ready to chat!`,
      );
      if (!editingCharacter) {
        setForm(EMPTY_FORM);
      } else {
        onSelectForEdit(null);
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setErrors({
        submit: err instanceof Error ? err.message : 'Could not save character right now.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">
            {editingCharacter ? `Edit ${editingCharacter.name}` : 'Create Female Character'}
          </h1>
          <p className="text-sm text-[#A99FB8] mt-1">
            Craft your own original female AI persona (18+) and store her securely in Cloud Firestore.
          </p>
        </div>
        {editingCharacter && (
          <button
            type="button"
            onClick={() => {
              onSelectForEdit(null);
              setForm(EMPTY_FORM);
              setErrors({});
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white/[0.07] text-sm text-white self-start"
          >
            Cancel Editing
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Form Column */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className="lg:col-span-8 rounded-3xl bg-[#13111C] border border-white/[0.08] p-6 sm:p-8 space-y-6"
        >
          {/* Row 1: Name, Age, Category */}
          <div className="grid sm:grid-cols-12 gap-4">
            <div className="sm:col-span-6 space-y-1.5">
              <label htmlFor="char-name" className="block text-xs font-medium text-[#D8CEE5]">
                Character Name *
              </label>
              <input
                id="char-name"
                type="text"
                maxLength={BLUEPRINT_LIMITS.nameMax}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Kavita, Tara, Mira"
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
              {errors.name && <p className="text-xs text-rose-400">{errors.name}</p>}
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="char-age" className="block text-xs font-medium text-[#D8CEE5]">
                Age (18+) *
              </label>
              <input
                id="char-age"
                type="number"
                min={18}
                max={1000}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white tabular-nums focus:outline-none focus:border-fuchsia-500/60"
              />
              {errors.age && <p className="text-xs text-rose-400">{errors.age}</p>}
            </div>

            <div className="sm:col-span-4 space-y-1.5">
              <label htmlFor="char-category" className="block text-xs font-medium text-[#D8CEE5]">
                Category *
              </label>
              <select
                id="char-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as CharacterCategory })}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              >
                {(Object.keys(CATEGORY_META) as CharacterCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Relationship Type & Portrait Style */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="char-rel" className="block text-xs font-medium text-[#D8CEE5]">
                Relationship Type *
              </label>
              <input
                id="char-rel"
                type="text"
                maxLength={BLUEPRINT_LIMITS.relationshipTypeMax}
                value={form.relationshipType}
                onChange={(e) => setForm({ ...form, relationshipType: e.target.value })}
                placeholder="e.g. Childhood Best Friend, Wife, Rival, Detective Partner"
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
              {errors.relationshipType && (
                <p className="text-xs text-rose-400">{errors.relationshipType}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="char-style" className="block text-xs font-medium text-[#D8CEE5]">
                Portrait Lighting / Imagine Style
              </label>
              <select
                id="char-style"
                value={form.imagineStyle}
                onChange={(e) => setForm({ ...form, imagineStyle: e.target.value as ImagineStyle })}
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

          {/* Optional Profile Image Upload (Firebase Storage) or Auto Unique 1:1 Portrait */}
          <div className="space-y-2">
            <label htmlFor="char-image" className="block text-xs font-medium text-[#D8CEE5]">
              Profile Portrait (1:1 Square — Auto-Generated Unique Portrait or Upload Custom Photo)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="char-image"
                type="text"
                maxLength={BLUEPRINT_LIMITS.profileImageMax}
                value={form.profileImage}
                onChange={(e) => setForm({ ...form, profileImage: e.target.value })}
                placeholder="Leave blank to auto-generate a unique 1:1 female portrait"
                className="flex-1 min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3.5 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
              <label
                htmlFor="char-image-file"
                className="min-h-[44px] px-4 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-4 h-4 text-fuchsia-400" />
                <span>{uploadingImage ? 'Uploading...' : 'Upload Portrait'}</span>
                <input
                  id="char-image-file"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePortraitUpload(e)}
                  className="sr-only"
                />
              </label>
              {form.profileImage && (
                <button
                  type="button"
                  onClick={() => setForm({ ...form, profileImage: '' })}
                  className="min-h-[44px] px-3 rounded-xl bg-white/[0.04] text-xs text-rose-300 hover:bg-white/[0.08] whitespace-nowrap"
                >
                  Use Unique Art
                </button>
              )}
            </div>
            {errors.profileImage && <p className="text-xs text-rose-400">{errors.profileImage}</p>}
          </div>

          {/* Personality & Background */}
          <div className="space-y-1.5">
            <label htmlFor="char-personality" className="block text-xs font-medium text-[#D8CEE5]">
              Personality *
            </label>
            <textarea
              id="char-personality"
              rows={2}
              maxLength={BLUEPRINT_LIMITS.personalityMax}
              value={form.personality}
              onChange={(e) => setForm({ ...form, personality: e.target.value })}
              placeholder="e.g. Warm, teasing, fiercely loyal, secretly sentimental with razor-sharp wit..."
              className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
            />
            {errors.personality && <p className="text-xs text-rose-400">{errors.personality}</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="char-background" className="block text-xs font-medium text-[#D8CEE5]">
              Background *
            </label>
            <textarea
              id="char-background"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.backgroundMax}
              value={form.background}
              onChange={(e) => setForm({ ...form, background: e.target.value })}
              placeholder="Where she grew up, how she met you, and what drives her story..."
              className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
            />
            {errors.background && <p className="text-xs text-rose-400">{errors.background}</p>}
          </div>

          {/* Appearance & Speaking Style */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="char-appearance" className="block text-xs font-medium text-[#D8CEE5]">
                Appearance Description
              </label>
              <textarea
                id="char-appearance"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.appearanceMax}
                value={form.appearance}
                onChange={(e) => setForm({ ...form, appearance: e.target.value })}
                placeholder="Eyes, hair, outfit aesthetic, signature detail..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="char-speaking" className="block text-xs font-medium text-[#D8CEE5]">
                Speaking Style
              </label>
              <textarea
                id="char-speaking"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.speakingStyleMax}
                value={form.speakingStyle}
                onChange={(e) => setForm({ ...form, speakingStyle: e.target.value })}
                placeholder="e.g. Playful Hinglish banter, soft poetic Marathi phrases, crisp noir wit..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>
          </div>

          {/* Interests, Likes, Dislikes */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="char-interests" className="block text-xs font-medium text-[#D8CEE5]">
                Interests (comma-separated)
              </label>
              <input
                id="char-interests"
                type="text"
                value={form.interestsText}
                onChange={(e) => setForm({ ...form, interestsText: e.target.value })}
                placeholder="Music, Chai, Cinema"
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="char-likes" className="block text-xs font-medium text-[#D8CEE5]">
                Likes (comma-separated)
              </label>
              <input
                id="char-likes"
                type="text"
                value={form.likesText}
                onChange={(e) => setForm({ ...form, likesText: e.target.value })}
                placeholder="Rain, Long drives"
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="char-dislikes" className="block text-xs font-medium text-[#D8CEE5]">
                Dislikes (comma-separated)
              </label>
              <input
                id="char-dislikes"
                type="text"
                value={form.dislikesText}
                onChange={(e) => setForm({ ...form, dislikesText: e.target.value })}
                placeholder="Lies, Cold coffee"
                className="w-full min-h-[44px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>
          </div>

          {/* Opening Dialogue & Story Setting */}
          <div className="space-y-1.5">
            <label htmlFor="char-opening" className="block text-xs font-medium text-[#D8CEE5]">
              Opening Dialogue *
            </label>
            <textarea
              id="char-opening"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.openingDialogueMax}
              value={form.openingDialogue}
              onChange={(e) => setForm({ ...form, openingDialogue: e.target.value })}
              placeholder='e.g. Kavita: "Hey! Saved your favorite seat—ready to tell me everything?"'
              className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
            />
            {errors.openingDialogue && (
              <p className="text-xs text-rose-400">{errors.openingDialogue}</p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="char-setting" className="block text-xs font-medium text-[#D8CEE5]">
                Story Setting
              </label>
              <textarea
                id="char-setting"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.storySettingMax}
                value={form.storySetting}
                onChange={(e) => setForm({ ...form, storySetting: e.target.value })}
                placeholder="e.g. Rooftop cafe overlooking monsoon city lights..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="char-instructions" className="block text-xs font-medium text-[#D8CEE5]">
                AI Instructions (Custom Roleplay Behavior)
              </label>
              <textarea
                id="char-instructions"
                rows={2}
                maxLength={BLUEPRINT_LIMITS.aiInstructionsMax}
                value={form.aiInstructions}
                onChange={(e) => setForm({ ...form, aiInstructions: e.target.value })}
                placeholder="Special rules, emotional pacing, humor style, secrets to reveal..."
                className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-3 text-sm text-white focus:outline-none focus:border-fuchsia-500/60"
              />
            </div>
          </div>

          {/* Visibility */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-white/[0.08]">
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 text-sm text-[#E9E1F2] cursor-pointer">
                <input
                  type="radio"
                  name="visibility"
                  checked={form.visibility === 'private'}
                  onChange={() => setForm({ ...form, visibility: 'private' })}
                  className="accent-fuchsia-500"
                />
                <span>Private (Only You)</span>
              </label>
              <label className="flex items-center gap-2 text-sm text-[#E9E1F2] cursor-pointer">
                <input
                  type="radio"
                  name="visibility"
                  checked={form.visibility === 'public'}
                  onChange={() => setForm({ ...form, visibility: 'public' })}
                  className="accent-fuchsia-500"
                />
                <span>Public (Moderated)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-7 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : editingCharacter ? 'Update Character' : 'Save Character'}</span>
            </button>
          </div>

          {errors.submit && (
            <p role="alert" className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
              {errors.submit}
            </p>
          )}
          {statusMessage && (
            <p role="status" className="text-xs text-emerald-300 bg-emerald-950/50 border border-emerald-500/30 rounded-xl p-3">
              {statusMessage}
            </p>
          )}
        </form>

        {/* Live Preview & Your Saved Custom Characters */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-3xl bg-[#13111C] border border-white/[0.08] overflow-hidden">
            <div className="p-4 pb-0">
              <div className="relative aspect-square rounded-2xl overflow-hidden bg-[#1A1626]">
                <CharacterPortrait
                  characterId={editingCharacter?.id || form.name || 'new_custom'}
                  name={form.name || 'New Character'}
                  category={form.category}
                  image={form.profileImage}
                  imagineStyle={form.imagineStyle}
                  className="w-full h-full"
                />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#13111C] via-[#13111C]/40 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4">
                  <p className="text-xs text-[#E6D5F4]">
                    Female · Age {Math.max(18, Number(form.age) || 18)} ·{' '}
                    {CATEGORY_META[form.category].shortLabel}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-white truncate">
                    {form.name || 'Untitled Female Persona'}
                  </h2>
                </div>
              </div>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs font-medium text-[#DFC4F2]">
                {form.relationshipType || 'Relationship dynamic preview'}
              </p>
              <p className="text-xs text-[#A99FB8] line-clamp-3 leading-relaxed">
                {form.personality || 'Describe her personality and she will come alive right here.'}
              </p>
              <div className="flex items-center gap-2 text-[11px] text-[#9E92B2] pt-2 border-t border-white/[0.07]">
                <ShieldCheck className="w-4 h-4 text-fuchsia-400 shrink-0" />
                <span>Female-only 18+ safety guard active · Encrypted Firestore storage</span>
              </div>
            </div>
          </div>

          {/* Saved Custom Characters List */}
          <div className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-semibold text-white">Your Saved Characters</h2>
              <span className="text-xs text-[#A99FB8] tabular-nums">{ownCharacters.length}</span>
            </div>

            {ownCharacters.length === 0 ? (
              <p className="text-xs text-[#A99FB8] leading-relaxed">
                Characters you create appear here for instant editing, duplication, deletion, or chat.
              </p>
            ) : (
              <div className="space-y-3">
                {ownCharacters.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl bg-[#191625] border border-white/[0.07] p-3.5 space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <CharacterPortrait
                        characterId={c.id}
                        name={c.name}
                        category={c.category}
                        image={c.profileImage}
                        imagineStyle={c.imagineStyle}
                        size="sm"
                        className="w-12 h-12 rounded-xl shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-base font-semibold text-white truncate">
                          {c.name}
                        </p>
                        <p className="text-[11px] text-[#A99FB8] truncate">
                          Age {c.age} · {c.visibility === 'public' ? 'Public' : 'Private'} · {c.relationshipType}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onStartChat(c)}
                        className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-rose-500 text-xs font-medium text-white flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${c.name}`}
                        onClick={() => onSelectForEdit(c)}
                        className="min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-white flex items-center justify-center"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplicate ${c.name}`}
                        onClick={() => void onDuplicateCharacter(c)}
                        className="min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-white flex items-center justify-center"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${c.name}`}
                        onClick={() => void onDeleteCharacter(c.id)}
                        className="min-h-[36px] min-w-[36px] rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-rose-300 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
