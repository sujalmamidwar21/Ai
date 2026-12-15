import { ArrowRight, ChevronRight, Heart, MessageCircle, Music, Plus, Sparkles } from 'lucide-react';
import type { Character, Conversation, StoryScenario } from '../types/story';
import { CATEGORY_META, HERO_BANNER_IMAGE } from '../data/characters';
import { CharacterPortrait } from './CharacterPortrait';

interface HomeViewProps {
  characters: Character[];
  stories: StoryScenario[];
  conversations: Conversation[];
  favouriteIds: Set<string>;
  adultModeEnabled: boolean;
  onStartCharacterChat: (character: Character) => void;
  onResumeConversation: (conv: Conversation) => void;
  onStartStory: (story: StoryScenario) => void;
  onToggleFavouriteChar: (character: Character) => void;
  onNavigate: (tab: 'discover' | 'stories' | 'create' | 'chats' | 'profile') => void;
  onOpenMusicStudio: () => void;
  onOpenGeminiBot: () => void;
}

interface ShelfProps {
  title: string;
  subtitle: string;
  items: Character[];
  favouriteIds: Set<string>;
  onSelect: (c: Character) => void;
  onToggleFav: (c: Character) => void;
  onSeeAll?: () => void;
}

function CharacterShelf({
  title,
  subtitle,
  items,
  favouriteIds,
  onSelect,
  onToggleFav,
  onSeeAll,
}: ShelfProps) {
  if (items.length === 0) return null;
  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-white">{title}</h2>
          <p className="text-xs sm:text-sm text-[#A99FB8] mt-0.5">{subtitle}</p>
        </div>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs sm:text-sm text-[#D8B4FE] hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0 min-h-[40px]"
          >
            <span>Explore all</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2">
        {items.map((char) => {
          const isFav = favouriteIds.has(char.id);
          return (
            <div
              key={char.id}
              className="group w-[216px] sm:w-[232px] shrink-0 rounded-2xl bg-[#13111C] border border-white/[0.08] overflow-hidden hover:border-fuchsia-500/40 transition-colors flex flex-col"
            >
              <div className="p-2.5 pb-0">
                <div className="relative aspect-square rounded-xl overflow-hidden bg-[#1A1626]">
                  <CharacterPortrait
                    characterId={char.id}
                    name={char.name}
                    category={char.category}
                    image={char.profileImage}
                    imagineStyle={char.imagineStyle}
                    subtitle={char.title}
                    className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#13111C]/90 via-[#13111C]/35 to-transparent" />
                  <button
                    type="button"
                    aria-label={isFav ? `Remove ${char.name} from favourites` : `Favourite ${char.name}`}
                    onClick={() => onToggleFav(char)}
                    className="absolute top-2 right-2 min-h-[38px] min-w-[38px] rounded-full bg-black/55 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/75 transition-colors"
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500 text-rose-500' : 'text-white/80'}`} />
                  </button>
                  <div className="absolute bottom-2 left-2.5 right-2.5">
                    <p className="text-[11px] text-[#E6D5F4] truncate">
                      {CATEGORY_META[char.category].shortLabel} · Age {char.age}
                    </p>
                  </div>
                </div>
              </div>
              <div className="p-3.5 pt-3 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-semibold text-white truncate">
                    {char.name}
                  </h3>
                  <p className="text-[11px] font-medium text-[#DFC4F2] truncate">{char.title}</p>
                  <p className="text-xs text-[#A99FB8] line-clamp-2 leading-relaxed">
                    {char.personality}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect(char)}
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-gradient-to-r hover:from-fuchsia-600 hover:to-rose-500 text-white text-xs font-medium transition-all flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Start Chat</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function HomeView({
  characters,
  stories,
  conversations,
  favouriteIds,
  adultModeEnabled,
  onStartCharacterChat,
  onResumeConversation,
  onStartStory,
  onToggleFavouriteChar,
  onNavigate,
  onOpenMusicStudio,
  onOpenGeminiBot,
}: HomeViewProps) {
  const popularChars = characters.filter((c) => c.popular).slice(0, 10);
  const trendingChars = characters.filter((c) => c.trending).slice(0, 10);
  const girlfriendChars = characters.filter((c) => c.category === 'romance').slice(0, 10);
  const comedyChars = characters.filter((c) => c.category === 'comedy').slice(0, 10);
  const collegeChars = characters.filter((c) => c.category === 'college').slice(0, 10);
  const fantasyChars = characters.filter((c) => c.category === 'fantasy').slice(0, 10);
  const matureChars = characters.filter((c) => c.category === 'mature');
  const recentlyPlayedChars = conversations
    .map((conv) => characters.find((c) => c.id === conv.characterId))
    .filter((c): c is Character => Boolean(c))
    .filter((c, i, arr) => arr.findIndex((x) => x.id === c.id) === i)
    .slice(0, 8);

  const featuredStory = stories[0];

  return (
    <div className="space-y-12 pb-12">
      {/* Primary Editorial Hero Spotlight */}
      <section className="relative rounded-3xl overflow-hidden bg-[#13111C] border border-white/[0.08]">
        <div className="grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6 relative z-10">
            <div className="space-y-4">
              <p className="text-xs text-[#DFC4F2]">
                Featured Multi-Character Saga · {featuredStory.characterIds.length} Female Leads · 4 Chapters
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-white leading-tight">
                {featuredStory.title}
              </h1>
              <p className="text-sm sm:text-base text-[#C6BCD4] max-w-xl leading-relaxed">
                {featuredStory.summary}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onStartStory(featuredStory)}
                className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-sm font-semibold hover:opacity-95 transition-opacity flex items-center gap-2 whitespace-nowrap"
              >
                <span>Play Interactive Story</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenGeminiBot}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/[0.07] border border-white/15 text-white text-sm font-medium hover:bg-white/[0.12] transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-fuchsia-400" />
                <span>Gemini Chatbot</span>
              </button>
              <button
                type="button"
                onClick={onOpenMusicStudio}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-[#DFD5EA] text-sm font-medium hover:bg-white/[0.09] transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <Music className="w-4 h-4 text-rose-400" />
                <span>AI Soundtracks</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 relative min-h-[240px] lg:min-h-[340px]">
            <img
              src={HERO_BANNER_IMAGE}
              alt="Twilight balcony scene from AI STORY"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#13111C] via-[#13111C]/25 to-transparent" />
          </div>
        </div>
      </section>

      {/* Continue Your Story */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-white">
              Continue Your Story
            </h2>
            <p className="text-xs sm:text-sm text-[#A99FB8] mt-0.5">
              Pick up right where you left off with persistent memory intact.
            </p>
          </div>
          {conversations.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('chats')}
              className="text-xs sm:text-sm text-[#D8B4FE] hover:text-white flex items-center gap-1 whitespace-nowrap min-h-[40px]"
            >
              <span>All chats</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {conversations.length === 0 ? (
          <div className="rounded-2xl bg-[#13111C] border border-white/[0.08] p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white">No active chapters yet</p>
              <p className="text-xs text-[#A99FB8] mt-1">
                Choose any of our 60+ female companions below or launch “My Arranged Marriage” to start your timeline.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onStartStory(stories[1])}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              Begin “My Arranged Marriage”
            </button>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {conversations.slice(0, 3).map((conv) => {
              const char = characters.find((c) => c.id === conv.characterId);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onResumeConversation(conv)}
                  className="text-left rounded-2xl bg-[#13111C] border border-white/[0.08] hover:border-fuchsia-500/40 p-4 flex items-center gap-4 transition-colors"
                >
                  <CharacterPortrait
                    characterId={char?.id || conv.characterId}
                    name={conv.characterName}
                    category={char?.category}
                    image={char?.profileImage}
                    imagineStyle={char?.imagineStyle || 'velvet_noir'}
                    size="sm"
                    className="w-16 h-16 rounded-xl shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-[11px] text-[#B9A7CE] truncate">
                      Chapter {conv.currentChapter} · {conv.relationshipStatus}
                    </p>
                    <p className="font-display text-base font-semibold text-white truncate">
                      {conv.characterName}
                    </p>
                    <p className="text-xs text-[#A99FB8] line-clamp-1">
                      {conv.lastMessagePreview || 'Continue conversation...'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Curated Character Shelves */}
      <CharacterShelf
        title="Popular Female Characters"
        subtitle="Fan-favorite romance, comedy, thriller, and fantasy leads"
        items={popularChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="Girlfriend Roleplay"
        subtitle="First dates, loving partners, arranged marriage, and heartfelt confessions"
        items={girlfriendChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="Comedy Girls"
        subtitle="Crazy roommates, Hinglish & Marathi banter, pranks, and sitcom chaos"
        items={comedyChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="College Stories (18+)"
        subtitle="University toppers, rivals, hostel flatmates, and campus romances"
        items={collegeChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="Fantasy Girls"
        subtitle="Vampire queens, witches, dragon heirs, guardian angels, and time travellers"
        items={fantasyChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="Adult Romance (18+)"
        subtitle={
          adultModeEnabled
            ? 'Mature, consensual 18+ emotional drama and deep adult storytelling'
            : 'Age-verified 18+ mature drama — verify age in Profile or Chat Settings to unlock full mature tone'
        }
        items={matureChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
        onSeeAll={() => onNavigate('discover')}
      />

      <CharacterShelf
        title="Trending Characters"
        subtitle="Most played storylines across romance, comedy, and neo-noir mystery"
        items={trendingChars}
        favouriteIds={favouriteIds}
        onSelect={onStartCharacterChat}
        onToggleFav={onToggleFavouriteChar}
      />

      {recentlyPlayedChars.length > 0 && (
        <CharacterShelf
          title="Recently Played"
          subtitle="Jump back in with your recent companions"
          items={recentlyPlayedChars}
          favouriteIds={favouriteIds}
          onSelect={onStartCharacterChat}
          onToggleFav={onToggleFavouriteChar}
        />
      )}

      {/* Create Your Own Female Character Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-[#231233] via-[#161022] to-[#13111C] border border-white/10 p-6 sm:p-9 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-xl">
          <p className="text-xs text-[#DFC4F2]">Custom Character Studio · Saved Securely to Firestore</p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-white">
            Create Your Own Female AI Character
          </h2>
          <p className="text-sm text-[#C6BCD4] leading-relaxed">
            Design her name, age (18+), personality, background, speaking style, opening dialogue,
            and custom AI instructions—keep her private or publish to Discover.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-sm font-semibold flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Create Character</span>
        </button>
      </section>
    </div>
  );
}
