import { useState } from 'react';
import { MessageCircle, Search, Trash2 } from 'lucide-react';
import type { Character, Conversation } from '../types/story';
import { CharacterPortrait } from './CharacterPortrait';

interface MyChatsViewProps {
  conversations: Conversation[];
  characters: Character[];
  onResumeConversation: (conv: Conversation) => void;
  onDeleteConversation: (convId: string) => Promise<void>;
  onExploreCharacters: () => void;
}

export function MyChatsView({
  conversations,
  characters,
  onResumeConversation,
  onDeleteConversation,
  onExploreCharacters,
}: MyChatsViewProps) {
  const [queryText, setQueryText] = useState('');

  const filtered = conversations.filter((c) => {
    const q = queryText.trim().toLowerCase();
    if (!q) return true;
    return (
      c.characterName.toLowerCase().includes(q) ||
      (c.lastMessagePreview || '').toLowerCase().includes(q) ||
      c.relationshipStatus.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-white">My Chats</h1>
          <p className="text-sm text-[#A99FB8] mt-1">
            Resume any romantic, comedy, or multi-character storyline with full memory continuity.
          </p>
        </div>

        <div className="relative sm:w-72">
          <label htmlFor="chats-search" className="sr-only">
            Search conversations
          </label>
          <Search className="w-4 h-4 text-[#8D829E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            id="chats-search"
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search your stories..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#13111C] border border-white/10 text-sm text-white placeholder:text-[#7A6F8C] focus:outline-none focus:border-fuchsia-500/60"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-[#13111C] border border-white/[0.08] p-10 text-center space-y-4">
          <p className="font-display text-2xl text-white">Your story timeline is waiting</p>
          <p className="text-sm text-[#A99FB8] max-w-md mx-auto">
            Start chatting with any of our 60+ female characters or launch a multi-character saga to build your history.
          </p>
          <button
            type="button"
            onClick={onExploreCharacters}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white text-sm font-semibold"
          >
            Discover Female Characters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((conv) => {
            const char = characters.find((c) => c.id === conv.characterId);
            const updatedDate = new Date(conv.updatedAt).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <div
                key={conv.id}
                className="rounded-2xl bg-[#13111C] border border-white/[0.08] hover:border-fuchsia-500/35 p-4 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onResumeConversation(conv)}
                  className="flex items-center gap-3.5 sm:gap-4 flex-1 min-w-0 text-left"
                >
                  <CharacterPortrait
                    characterId={char?.id || conv.characterId}
                    name={conv.characterName}
                    category={char?.category}
                    image={char?.profileImage}
                    imagineStyle={char?.imagineStyle || 'velvet_noir'}
                    size="sm"
                    className="w-16 h-16 rounded-2xl shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#C4B2DC]">
                      <span>Chapter {conv.currentChapter}</span>
                      <span aria-hidden="true">·</span>
                      <span>{conv.relationshipStatus}</span>
                      {conv.isMultiCharacter && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{conv.participantIds.length} Characters</span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-lg font-semibold text-white truncate">
                      {conv.characterName}
                    </h2>
                    <p className="text-xs text-[#A99FB8] line-clamp-1">
                      {conv.lastMessagePreview || 'Tap to continue story...'}
                    </p>
                  </div>
                </button>

                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 shrink-0 pt-2.5 sm:pt-0 border-t border-white/[0.06] sm:border-t-0">
                  <span className="text-[11px] font-mono tabular-nums text-[#8D829E]">
                    {updatedDate}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onResumeConversation(conv)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.07] hover:bg-fuchsia-600/80 text-xs font-medium text-white flex items-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete conversation with ${conv.characterName}`}
                      onClick={() => void onDeleteConversation(conv.id)}
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.05] hover:bg-rose-500/20 text-rose-300 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
