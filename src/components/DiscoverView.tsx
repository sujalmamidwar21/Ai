import { useMemo, useState } from 'react';
import { Copy, Edit3, Heart, MessageCircle, Plus, Search, Trash2, X } from 'lucide-react';
import type { Character, CharacterCategory } from '../types/story';
import { CATEGORY_META } from '../data/characters';
import { filterAndSearchCharacters } from '../utils/storyLogic';
import { CharacterPortrait } from './CharacterPortrait';

interface DiscoverViewProps {
  characters: Character[];
  customCharacters: Character[];
  currentUserId: string;
  favouriteIds: Set<string>;
  onStartChat: (character: Character) => void;
  onToggleFavourite: (character: Character) => void;
  onCreateCharacter: () => void;
  onEditCharacter: (character: Character) => void;
  onDuplicateCharacter: (character: Character) => void;
  onDeleteCharacter: (characterId: string) => void;
}

const FILTER_TABS: { id: CharacterCategory | 'all' | 'custom'; label: string }[] = [
  { id: 'all', label: 'All (60+)' },
  { id: 'romance', label: 'Romance' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'college', label: 'College 18+' },
  { id: 'fantasy', label: 'Fantasy' },
  { id: 'mystery', label: 'Mystery' },
  { id: 'mature', label: 'Adult 18+' },
  { id: 'custom', label: 'My Characters' },
];

export function DiscoverView({
  characters,
  customCharacters,
  currentUserId,
  favouriteIds,
  onStartChat,
  onToggleFavourite,
  onCreateCharacter,
  onEditCharacter,
  onDuplicateCharacter,
  onDeleteCharacter,
}: DiscoverViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CharacterCategory | 'all' | 'custom'>('all');
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null);

  const filtered = useMemo(() => {
    if (activeCategory === 'custom') {
      return filterAndSearchCharacters(customCharacters, { query: searchQuery, category: 'all' });
    }
    return filterAndSearchCharacters(characters, {
      query: searchQuery,
      category: activeCategory,
    });
  }, [characters, customCharacters, searchQuery, activeCategory]);

  return (
    <div className="space-y-8 pb-12">
      {/* Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">
            Discover Female Characters
          </h1>
          <p className="text-sm text-[#A99FB8] mt-1">
            {characters.length} original female AI personalities across 6 genres · Every character has her own voice and memory
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-72">
            <label htmlFor="discover-search" className="sr-only">
              Search characters
            </label>
            <Search className="w-4 h-4 text-[#8D829E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="discover-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, trope, personality..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#13111C] border border-white/10 text-sm text-white placeholder:text-[#7E7391] focus:outline-none focus:border-fuchsia-500/60"
            />
          </div>
          <button
            type="button"
            onClick={onCreateCharacter}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-sm font-medium flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create New</span>
          </button>
        </div>
      </div>

      {/* Interactive Category Segmented Controls */}
      <div
        className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-2xl bg-[#13111C] border border-white/[0.08]"
        role="tablist"
        aria-label="Character Categories"
      >
        {FILTER_TABS.map((tab) => {
          const active = activeCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveCategory(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-gradient-to-r from-fuchsia-600/90 to-purple-600/90 text-white'
                  : 'text-[#A99FB8] hover:text-white hover:bg-white/[0.05]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Results Count */}
      <p className="text-xs text-[#8D829E] tabular-nums">
        Showing {filtered.length} female {filtered.length === 1 ? 'character' : 'characters'}
      </p>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#13111C] border border-white/[0.08] p-10 text-center space-y-3">
          <p className="font-display text-xl text-white">No matching characters found</p>
          <p className="text-sm text-[#A99FB8]">
            {activeCategory === 'custom'
              ? 'You have not created a custom female character yet. Build your first one in under a minute.'
              : 'Try another search keyword or create your own custom female character.'}
          </p>
          <div className="pt-2 flex justify-center gap-3">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.08] text-sm text-white"
              >
                Clear search
              </button>
            )}
            <button
              type="button"
              onClick={onCreateCharacter}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-sm font-medium text-white"
            >
              Create Female Character
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filtered.map((char) => {
            const isFav = favouriteIds.has(char.id);
            const isOwner = Boolean(char.isCustom && char.ownerId === currentUserId);
            return (
              <article
                key={char.id}
                className="rounded-2xl bg-[#13111C] border border-white/[0.08] hover:border-fuchsia-500/40 overflow-hidden flex flex-col transition-colors"
              >
                <div className="p-3 pb-0">
                  <div className="relative aspect-square rounded-xl overflow-hidden bg-[#1A1626]">
                    <CharacterPortrait
                      characterId={char.id}
                      name={char.name}
                      category={char.category}
                      image={char.profileImage}
                      imagineStyle={char.imagineStyle}
                      subtitle={char.title}
                      className="w-full h-full"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#13111C]/90 via-[#13111C]/35 to-transparent" />
                    <button
                      type="button"
                      aria-label={isFav ? `Remove ${char.name} from favourites` : `Favourite ${char.name}`}
                      onClick={() => onToggleFavourite(char)}
                      className="absolute top-2.5 right-2.5 min-h-[38px] min-w-[38px] rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/75"
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-white/80'}`} />
                    </button>
                    <div className="absolute bottom-2.5 left-3 right-3">
                      <p className="text-[11px] text-[#E6D5F4] truncate">
                        {CATEGORY_META[char.category].shortLabel} · Age {char.age}
                        {char.isCustom ? ` · ${char.visibility === 'public' ? 'Public' : 'Private'}` : ''}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-4 pt-3 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-xl font-semibold text-white truncate">
                      {char.name}
                    </h2>
                    <p className="text-xs font-medium text-[#DFC4F2] truncate">{char.title}</p>
                    <p className="text-xs text-[#A99FB8] line-clamp-2 leading-relaxed">
                      {char.personality}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onStartChat(char)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Start Chat</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedCharacter(char)}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-[#E9E1F2]"
                      >
                        Profile
                      </button>
                    </div>

                    {isOwner && (
                      <div className="flex items-center justify-between pt-2 border-t border-white/[0.07] text-xs text-[#A99FB8]">
                        <button
                          type="button"
                          onClick={() => onEditCharacter(char)}
                          className="min-h-[36px] px-2 hover:text-white flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateCharacter(char)}
                          className="min-h-[36px] px-2 hover:text-white flex items-center gap-1"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCharacter(char.id)}
                          className="min-h-[36px] px-2 text-rose-400 hover:text-rose-300 flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Character Full Profile Drawer/Modal */}
      {selectedCharacter && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedCharacter.name} Profile`}
        >
          <div className="max-w-2xl w-full rounded-3xl bg-[#13111C] border border-white/15 overflow-hidden max-h-[88vh] flex flex-col">
            <div className="p-6 pb-5 border-b border-white/[0.08] flex items-center gap-5 bg-[#161322] relative shrink-0">
              <CharacterPortrait
                characterId={selectedCharacter.id}
                name={selectedCharacter.name}
                category={selectedCharacter.category}
                image={selectedCharacter.profileImage}
                imagineStyle={selectedCharacter.imagineStyle}
                subtitle={selectedCharacter.title}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl shrink-0 border border-white/10"
              />
              <div className="min-w-0 pr-10">
                <p className="text-xs text-[#E6D5F4]">
                  Female · Age {selectedCharacter.age} · {CATEGORY_META[selectedCharacter.category].label}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white mt-0.5 truncate">
                  {selectedCharacter.name}
                </h2>
                <p className="text-sm text-[#D6C7E8] truncate">{selectedCharacter.relationshipType}</p>
              </div>
              <button
                type="button"
                aria-label="Close character profile"
                onClick={() => setSelectedCharacter(null)}
                className="absolute top-4 right-4 min-h-[42px] min-w-[42px] rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm">
              <div>
                <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Personality</h3>
                <p className="text-[#EAE2F3] leading-relaxed">{selectedCharacter.personality}</p>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Background</h3>
                <p className="text-[#D4C9E2] leading-relaxed">{selectedCharacter.background}</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Speaking Style</h3>
                  <p className="text-[#D4C9E2] leading-relaxed">{selectedCharacter.speakingStyle}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Emotional Traits</h3>
                  <p className="text-[#D4C9E2] leading-relaxed">{selectedCharacter.emotionalTraits}</p>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4 pt-2 border-t border-white/[0.08]">
                <div>
                  <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Interests</h3>
                  <p className="text-xs text-[#DDD4EA]">{selectedCharacter.interests.join(' · ') || 'Storytelling'}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Likes</h3>
                  <p className="text-xs text-[#DDD4EA]">{selectedCharacter.likes.join(' · ') || 'Kindness'}</p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-[#A99FB8] mb-1">Dislikes</h3>
                  <p className="text-xs text-[#DDD4EA]">{selectedCharacter.dislikes.join(' · ') || 'Dishonesty'}</p>
                </div>
              </div>
              <div className="rounded-2xl bg-[#1B1726] p-4 border border-white/[0.07]">
                <p className="text-xs font-semibold text-[#D8B4FE] mb-1.5">Opening Dialogue</p>
                <p className="text-xs text-[#DDD4EA] whitespace-pre-line leading-relaxed">
                  {selectedCharacter.firstMessage}
                </p>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 flex items-center justify-end gap-3 bg-[#100E18]">
              <button
                type="button"
                onClick={() => setSelectedCharacter(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-white/[0.07] text-sm text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = selectedCharacter;
                  setSelectedCharacter(null);
                  onStartChat(target);
                }}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-sm font-semibold text-white flex items-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Start Interactive Chat</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
