import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  Compass,
  Home,
  MessageCircle,
  Plus,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from './firebase';
import type {
  Character,
  CharacterImageRecord,
  CharacterMemory,
  ChatMessage,
  Conversation,
  FavouriteItem,
  Soundtrack,
  StoryEndingType,
  StoryProgress,
  StoryScenario,
  UserPreferences,
  UserProfile,
} from './types/story';
import { DEFAULT_FEMALE_CHARACTERS } from './data/characters';
import { CURATED_STORIES } from './data/stories';
import { sanitizeDialogueOnly } from './utils/storyLogic';
import {
  addFavourite,
  createConversation,
  deleteConversation,
  deleteCustomCharacter,
  deleteMemory,
  deleteMessage,
  deleteSoundtrack,
  ensureCharacterImageInStorage,
  loadCharacterImages,
  loadConversations,
  loadCustomCharacters,
  loadFavourites,
  loadMemories,
  loadMessages,
  loadOrCreatePreferences,
  loadOrCreateUserProfile,
  loadSoundtracks,
  loadStoryProgress,
  removeFavourite,
  safeId,
  saveCustomCharacter,
  saveMemory,
  saveMessage,
  savePreferences,
  saveSoundtrack,
  saveStoryProgress,
  saveUserProfile,
  toggleMessageFavourite,
  updateConversationMeta,
  updateMessageContent,
} from './services/storyStore';
import { WelcomeScreen } from './components/WelcomeScreen';
import { HomeView } from './components/HomeView';
import { DiscoverView } from './components/DiscoverView';
import { StoriesView } from './components/StoriesView';
import { CharacterCreatorView } from './components/CharacterCreatorView';
import { MyChatsView } from './components/MyChatsView';
import { ProfileView } from './components/ProfileView';
import { ChatView } from './components/ChatView';
import { GeminiChatbotDrawer } from './components/GeminiChatbotDrawer';

type AppTab = 'home' | 'discover' | 'stories' | 'chats' | 'profile' | 'create' | 'chat';

const PREVIEW_UID = 'preview_guest_storyteller';
const ADMIN_EMAIL = 'sujalmamidwar19@gmail.com';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [previewMode, setPreviewMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1';
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [storiesInitialTab, setStoriesInitialTab] = useState<'stories' | 'music'>('stories');
  const [geminiBotOpen, setGeminiBotOpen] = useState(false);

  // User data
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [customCharacters, setCustomCharacters] = useState<Character[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [memories, setMemories] = useState<CharacterMemory[]>([]);
  const [storyProgress, setStoryProgress] = useState<StoryProgress[]>([]);
  const [favourites, setFavourites] = useState<FavouriteItem[]>([]);
  const [soundtracks, setSoundtracks] = useState<Soundtrack[]>([]);
  const [characterImages, setCharacterImages] = useState<Record<string, CharacterImageRecord>>({});

  // Active Chat & Edit states
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [activeMessages, setActiveMessages] = useState<ChatMessage[]>([]);
  const [editingCharacter, setEditingCharacter] = useState<Character | null>(null);
  const [dataLoading, setDataLoading] = useState(false);

  const activeUid = firebaseUser?.uid || (previewMode ? PREVIEW_UID : null);
  const isAdmin = Boolean(
    firebaseUser?.email && firebaseUser.email.toLowerCase() === ADMIN_EMAIL,
  );
  const getAdminToken = useCallback(async () => {
    if (!firebaseUser || !isAdmin) return null;
    return firebaseUser.getIdToken();
  }, [firebaseUser, isAdmin]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user) {
        setPreviewMode(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user cloud or preview data whenever signed in
  useEffect(() => {
    if (!authReady || !activeUid) return;
    let cancelled = false;
    setDataLoading(true);

    const hydrate = async () => {
      try {
        const [prof, prefs, chars, convs, mems, prog, favs, tracks, imgMap] = await Promise.all([
          loadOrCreateUserProfile(activeUid, {
            displayName: firebaseUser?.displayName || 'Aarav',
            email: firebaseUser?.email || undefined,
            photoUrl: firebaseUser?.photoURL || undefined,
          }),
          loadOrCreatePreferences(activeUid),
          loadCustomCharacters(activeUid),
          loadConversations(activeUid),
          loadMemories(activeUid),
          loadStoryProgress(activeUid),
          loadFavourites(activeUid),
          loadSoundtracks(activeUid),
          loadCharacterImages(activeUid),
        ]);
        if (cancelled) return;
        setProfile(prof);
        setPreferences(prefs);
        setCustomCharacters(chars);
        setConversations(convs);
        setMemories(mems);
        setStoryProgress(prog);
        setFavourites(favs);
        setSoundtracks(tracks);
        setCharacterImages(imgMap);
      } catch (err) {
        console.error('Failed to load AI STORY data:', err);
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    };

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [authReady, activeUid, firebaseUser]);

  const allCharacters = useMemo(() => {
    const merged = [...customCharacters, ...DEFAULT_FEMALE_CHARACTERS];
    const seen = new Set<string>();
    return merged
      .filter((c) => {
        if (seen.has(c.id)) return false;
        seen.add(c.id);
        return c.gender === 'female' && c.age >= 18;
      })
      .map((c) => {
        const stored = characterImages[c.id];
        if (stored && stored.imageStatus === 'ready' && stored.profileImageUrl.startsWith('https://')) {
          return { ...c, profileImage: stored.profileImageUrl };
        }
        return c;
      });
  }, [customCharacters, characterImages]);

  const favouriteCharacterIds = useMemo(
    () =>
      new Set(
        favourites.filter((f) => f.itemType === 'character').map((f) => f.targetId),
      ),
    [favourites],
  );

  const handleGoogleSignIn = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setActiveTab('home');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setPreviewMode(false);
    setActiveConversation(null);
    setActiveMessages([]);
    setProfile(null);
    setActiveTab('home');
  }, [firebaseUser]);

  const syncCharacterImageOnce = useCallback(
    (character: Character) => {
      if (!activeUid) return;
      const existing = characterImages[character.id];
      if (existing?.imageStatus === 'ready' && existing.profileImageUrl.startsWith('https://')) {
        return;
      }
      void ensureCharacterImageInStorage(activeUid, character, existing).then((record) => {
        if (record) {
          setCharacterImages((prev) => ({ ...prev, [record.characterId]: record }));
        }
      });
    },
    [activeUid, characterImages],
  );

  const handleStartCharacterChat = useCallback(
    async (character: Character) => {
      if (!activeUid) return;
      syncCharacterImageOnce(character);

      const existing = conversations.find(
        (c) => !c.isMultiCharacter && c.characterId === character.id,
      );
      if (existing) {
        const msgs = await loadMessages(activeUid, existing.id);
        setActiveConversation(existing);
        setActiveMessages(msgs);
        setActiveTab('chat');
        return;
      }

      const convId = safeId('conv');
      const nowIso = new Date().toISOString();
      const shortName = character.name.replace(/\s*—.*$/, '').trim();
      const cleanFirstMessage = sanitizeDialogueOnly(character.firstMessage, [shortName, character.name]);

      const newConv: Conversation = {
        id: convId,
        userId: activeUid,
        characterId: character.id,
        characterName: character.name,
        isMultiCharacter: false,
        participantIds: [character.id],
        lastMessagePreview: cleanFirstMessage.slice(0, 180),
        messageCount: 1,
        relationshipScore: 25,
        relationshipStatus: 'Warm Connection',
        currentChapter: 1,
        language: preferences?.preferredLanguage || 'auto',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const introMsg: ChatMessage = {
        id: safeId('msg'),
        conversationId: convId,
        userId: activeUid,
        role: 'assistant',
        speakerName: shortName,
        content: cleanFirstMessage,
        isEdited: false,
        isFavourite: false,
        createdAt: nowIso,
      };

      await createConversation(newConv);
      await saveMessage(introMsg);
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversation(newConv);
      setActiveMessages([introMsg]);
      setActiveTab('chat');
    },
    [activeUid, conversations, preferences, syncCharacterImageOnce],
  );

  const handleStartStory = useCallback(
    async (story: StoryScenario, chapterNumber?: number) => {
      if (!activeUid) return;
      const storyParticipants = story.characterIds
        .map((id) => allCharacters.find((c) => c.id === id))
        .filter((c): c is Character => Boolean(c));
      for (const participant of storyParticipants) {
        syncCharacterImageOnce(participant);
      }

      const existing = conversations.find((c) => c.storyId === story.id);
      if (existing) {
        const msgs = await loadMessages(activeUid, existing.id);
        const targetChapter =
          typeof chapterNumber === 'number' && chapterNumber > 0
            ? chapterNumber
            : existing.currentChapter;

        let resolvedConv = existing;
        if (targetChapter !== existing.currentChapter) {
          const nowIso = new Date().toISOString();
          resolvedConv = { ...existing, currentChapter: targetChapter, updatedAt: nowIso };
          await updateConversationMeta(activeUid, existing.id, { currentChapter: targetChapter });
          setConversations((prev) =>
            prev.map((c) => (c.id === existing.id ? resolvedConv : c)),
          );
          const existingProg = storyProgress.find((p) => p.storyId === story.id);
          const nextProg: StoryProgress = {
            id: existingProg?.id || safeId(`prog_${story.id}`),
            userId: activeUid,
            storyId: story.id,
            conversationId: existing.id,
            currentChapter: targetChapter,
            completedChapters: existingProg?.completedChapters || [],
            unlockedEndings: existingProg?.unlockedEndings || [],
            activeEnding: existingProg?.activeEnding,
            updatedAt: nowIso,
          };
          await saveStoryProgress(nextProg);
          setStoryProgress((prev) => [nextProg, ...prev.filter((p) => p.id !== nextProg.id)]);
        }

        setActiveConversation(resolvedConv);
        setActiveMessages(msgs);
        setActiveTab('chat');
        return;
      }

      const initialChapter = chapterNumber && chapterNumber > 0 ? chapterNumber : 1;
      const convId = safeId('storyconv');
      const nowIso = new Date().toISOString();

      const speakerNames = storyParticipants.map((p) => p.name.replace(/\s*—.*$/, '').trim());
      // Strict conversation-only mode: open with pure character dialogue only, zero scene narration
      const openingText = sanitizeDialogueOnly(story.openingDialogue, [
        story.openingSpeaker,
        ...speakerNames,
      ]);

      const newConv: Conversation = {
        id: convId,
        userId: activeUid,
        characterId: story.characterIds[0],
        characterName: story.title,
        storyId: story.id,
        isMultiCharacter: story.isMultiCharacter,
        participantIds: story.characterIds,
        lastMessagePreview: openingText.slice(0, 180),
        messageCount: 1,
        relationshipScore: 30,
        relationshipStatus: 'Warm Connection',
        currentChapter: initialChapter,
        language: preferences?.preferredLanguage || 'auto',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const introMsg: ChatMessage = {
        id: safeId('msg'),
        conversationId: convId,
        userId: activeUid,
        role: 'assistant',
        speakerName: story.openingSpeaker,
        content: openingText,
        isEdited: false,
        isFavourite: false,
        createdAt: nowIso,
      };

      await createConversation(newConv);
      await saveMessage(introMsg);

      const progId = `prog_${story.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      const existingProg = storyProgress.find((p) => p.storyId === story.id);
      const nextProg: StoryProgress = {
        id: existingProg?.id || safeId(progId),
        userId: activeUid,
        storyId: story.id,
        conversationId: convId,
        currentChapter: initialChapter,
        completedChapters: existingProg?.completedChapters || [],
        unlockedEndings: existingProg?.unlockedEndings || [],
        updatedAt: nowIso,
      };
      await saveStoryProgress(nextProg);

      setStoryProgress((prev) => [nextProg, ...prev.filter((p) => p.id !== nextProg.id)]);
      setConversations((prev) => [newConv, ...prev]);
      setActiveConversation(newConv);
      setActiveMessages([introMsg]);
      setActiveTab('chat');
    },
    [activeUid, allCharacters, conversations, preferences, storyProgress, syncCharacterImageOnce],
  );

  const handleResumeConversation = useCallback(
    async (conv: Conversation) => {
      if (!activeUid) return;
      const msgs = await loadMessages(activeUid, conv.id);
      setActiveConversation(conv);
      setActiveMessages(msgs);
      setActiveTab('chat');
    },
    [activeUid],
  );

  const handleToggleFavouriteChar = useCallback(
    async (character: Character) => {
      if (!activeUid) return;
      const existing = favourites.find(
        (f) => f.itemType === 'character' && f.targetId === character.id,
      );
      if (existing) {
        await removeFavourite(activeUid, existing.id);
        setFavourites((prev) => prev.filter((f) => f.id !== existing.id));
      } else {
        const item: FavouriteItem = {
          id: safeId('fav'),
          userId: activeUid,
          itemType: 'character',
          targetId: character.id,
          characterId: character.id,
          label: character.name,
          snippet: character.title,
          createdAt: new Date().toISOString(),
        };
        await addFavourite(item);
        setFavourites((prev) => [item, ...prev]);
      }
    },
    [activeUid, favourites],
  );

  const handleSaveCustomCharacter = useCallback(
    async (char: Character, isEdit: boolean) => {
      if (!activeUid) return;
      const saved = await saveCustomCharacter(activeUid, char, isEdit);
      setCustomCharacters((prev) =>
        isEdit ? prev.map((c) => (c.id === saved.id ? saved : c)) : [saved, ...prev],
      );
      syncCharacterImageOnce(saved);
    },
    [activeUid, syncCharacterImageOnce],
  );

  const handleDuplicateCharacter = useCallback(
    async (char: Character) => {
      if (!activeUid) return;
      const copy: Character = {
        ...char,
        id: '',
        name: `${char.name} (Copy)`.slice(0, 80),
        createdAt: undefined,
      };
      const saved = await saveCustomCharacter(activeUid, copy, false);
      setCustomCharacters((prev) => [saved, ...prev]);
    },
    [activeUid],
  );

  const handleDeleteCustomCharacter = useCallback(
    async (charId: string) => {
      if (!activeUid) return;
      await deleteCustomCharacter(activeUid, charId);
      setCustomCharacters((prev) => prev.filter((c) => c.id !== charId));
    },
    [activeUid],
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09080D] text-[#F7F4FA] flex items-center justify-center">
        <p className="font-display text-2xl tracking-wide text-white/90">AI STORY</p>
      </div>
    );
  }

  if (!activeUid) {
    return (
      <WelcomeScreen
        onGoogleSignIn={handleGoogleSignIn}
        onPreviewContinue={() => {
          setPreviewMode(true);
          setActiveTab('home');
        }}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  const navItems: { id: Exclude<AppTab, 'create' | 'chat'>; label: string; icon: typeof Home }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'discover', label: 'Discover', icon: Compass },
    { id: 'stories', label: 'Stories', icon: BookOpen },
    { id: 'chats', label: 'My Chats', icon: MessageCircle },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const activeStory = activeConversation?.storyId
    ? CURATED_STORIES.find((s) => s.id === activeConversation.storyId)
    : undefined;

  const activeParticipants = activeConversation
    ? activeConversation.participantIds
        .map((id) => allCharacters.find((c) => c.id === id))
        .filter((c): c is Character => Boolean(c))
    : [];

  return (
    <div
      className={
        activeTab === 'chat'
          ? 'h-[100dvh] max-h-[100dvh] overflow-hidden bg-[#09080D] text-[#F7F4FA] flex flex-col'
          : 'min-h-[100dvh] bg-[#09080D] text-[#F7F4FA] flex flex-col'
      }
    >
      {/* Desktop Top Bar (Strict 3-Zone Contract) & Compact Mobile Header */}
      <header className="sticky top-0 z-30 h-[56px] lg:h-[68px] shrink-0 bg-[#09080D]/90 backdrop-blur-md border-b border-white/[0.07]">
        <div className="max-w-7xl h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-display text-xl lg:text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AI STORY
          </button>

          {/* Zone 2: 5 concise single-line text nav links (Desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'stories') setStoriesInitialTab('stories');
                    setActiveTab(item.id);
                  }}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'text-white border-fuchsia-500'
                      : 'text-[#A99FB8] border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingCharacter(null);
                setActiveTab('create');
              }}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-xs sm:text-sm font-semibold hover:opacity-95 transition-opacity flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Create Character</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={`flex-1 max-w-7xl w-full mx-auto ${
          activeTab === 'chat'
            ? 'min-h-0 flex flex-col px-0 sm:px-6 pt-0 sm:pt-3 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] lg:pb-5 overflow-hidden'
            : 'px-4 sm:px-6 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-10'
        }`}
      >
        {dataLoading && !profile ? (
          <div className="py-24 text-center text-sm text-[#A99FB8]">Loading your AI STORY world...</div>
        ) : (
          <>
            {activeTab === 'home' && (
              <HomeView
                characters={allCharacters}
                stories={CURATED_STORIES}
                conversations={conversations}
                favouriteIds={favouriteCharacterIds}
                adultModeEnabled={Boolean(preferences?.adultModeEnabled)}
                onStartCharacterChat={(c) => void handleStartCharacterChat(c)}
                onResumeConversation={(conv) => void handleResumeConversation(conv)}
                onStartStory={(st) => void handleStartStory(st)}
                onToggleFavouriteChar={(c) => void handleToggleFavouriteChar(c)}
                onNavigate={(tab) => {
                  if (tab === 'stories') setStoriesInitialTab('stories');
                  setActiveTab(tab);
                }}
                onOpenMusicStudio={() => {
                  setStoriesInitialTab('music');
                  setActiveTab('stories');
                }}
                onOpenGeminiBot={() => setGeminiBotOpen(true)}
              />
            )}

            {activeTab === 'discover' && (
              <DiscoverView
                characters={allCharacters}
                customCharacters={customCharacters}
                currentUserId={activeUid}
                favouriteIds={favouriteCharacterIds}
                onStartChat={(c) => void handleStartCharacterChat(c)}
                onToggleFavourite={(c) => void handleToggleFavouriteChar(c)}
                onCreateCharacter={() => {
                  setEditingCharacter(null);
                  setActiveTab('create');
                }}
                onEditCharacter={(c) => {
                  setEditingCharacter(c);
                  setActiveTab('create');
                }}
                onDuplicateCharacter={(c) => void handleDuplicateCharacter(c)}
                onDeleteCharacter={(id) => void handleDeleteCustomCharacter(id)}
              />
            )}

            {activeTab === 'stories' && (
              <StoriesView
                stories={CURATED_STORIES}
                characters={allCharacters}
                storyProgress={storyProgress}
                soundtracks={soundtracks}
                currentUserId={activeUid}
                initialSubTab={storiesInitialTab}
                isAdmin={isAdmin}
                onStartStory={(st, ch) => void handleStartStory(st, ch)}
                onSaveSoundtrack={async (track) => {
                  await saveSoundtrack(track);
                  setSoundtracks((prev) => [track, ...prev]);
                }}
                onDeleteSoundtrack={async (trackId) => {
                  await deleteSoundtrack(activeUid, trackId);
                  setSoundtracks((prev) => prev.filter((t) => t.id !== trackId));
                }}
              />
            )}

            {activeTab === 'create' && (
              <CharacterCreatorView
                customCharacters={customCharacters}
                currentUserId={activeUid}
                editingCharacter={editingCharacter}
                onSaveCharacter={handleSaveCustomCharacter}
                onDeleteCharacter={handleDeleteCustomCharacter}
                onDuplicateCharacter={handleDuplicateCharacter}
                onSelectForEdit={setEditingCharacter}
                onStartChat={(c) => void handleStartCharacterChat(c)}
              />
            )}

            {activeTab === 'chats' && (
              <MyChatsView
                conversations={conversations}
                characters={allCharacters}
                onResumeConversation={(conv) => void handleResumeConversation(conv)}
                onDeleteConversation={async (convId) => {
                  await deleteConversation(activeUid, convId);
                  setConversations((prev) => prev.filter((c) => c.id !== convId));
                }}
                onExploreCharacters={() => setActiveTab('discover')}
              />
            )}

            {activeTab === 'profile' && profile && preferences && (
              <ProfileView
                profile={profile}
                preferences={preferences}
                memories={memories}
                favourites={favourites}
                characters={allCharacters}
                isCloudSignedIn={Boolean(firebaseUser)}
                isAdmin={isAdmin}
                getAdminToken={getAdminToken}
                onSaveProfile={async (next) => {
                  await saveUserProfile(next);
                  setProfile(next);
                }}
                onSavePreferences={async (next) => {
                  await savePreferences(next);
                  setPreferences(next);
                }}
                onDeleteMemory={async (memId) => {
                  await deleteMemory(activeUid, memId);
                  setMemories((prev) => prev.filter((m) => m.id !== memId));
                }}
                onRemoveFavourite={async (favId) => {
                  await removeFavourite(activeUid, favId);
                  setFavourites((prev) => prev.filter((f) => f.id !== favId));
                }}
                onStartCharacterChat={(c) => void handleStartCharacterChat(c)}
                onGoogleSignIn={handleGoogleSignIn}
                onSignOut={handleSignOut}
              />
            )}

            {activeTab === 'chat' && activeConversation && profile && preferences && (
              <ChatView
                conversation={activeConversation}
                participants={
                  activeParticipants.length > 0
                    ? activeParticipants
                    : [DEFAULT_FEMALE_CHARACTERS[0]]
                }
                story={activeStory}
                messages={activeMessages}
                memories={memories}
                soundtracks={soundtracks}
                profile={profile}
                preferences={preferences}
                isAdmin={isAdmin}
                onBack={() => setActiveTab('chats')}
                onPersistMessage={async (msg) => {
                  await saveMessage(msg);
                  setActiveMessages((prev) => [...prev.filter((m) => m.id !== msg.id), msg]);
                }}
                onUpdateMessageContent={async (msgId, content) => {
                  await updateMessageContent(activeUid, activeConversation.id, msgId, content);
                  setActiveMessages((prev) =>
                    prev.map((m) => (m.id === msgId ? { ...m, content, isEdited: true } : m)),
                  );
                }}
                onToggleMessageFavourite={async (msg) => {
                  const nextFav = !msg.isFavourite;
                  await toggleMessageFavourite(activeUid, activeConversation.id, msg.id, nextFav);
                  setActiveMessages((prev) =>
                    prev.map((m) => (m.id === msg.id ? { ...m, isFavourite: nextFav } : m)),
                  );
                  if (nextFav) {
                    const favItem: FavouriteItem = {
                      id: safeId('favmsg'),
                      userId: activeUid,
                      itemType: 'message',
                      targetId: msg.id,
                      characterId: activeConversation.characterId,
                      label: msg.speakerName,
                      snippet: msg.content.slice(0, 260),
                      createdAt: new Date().toISOString(),
                    };
                    await addFavourite(favItem);
                    setFavourites((prev) => [favItem, ...prev]);
                  }
                }}
                onDeleteMessage={async (msgId) => {
                  await deleteMessage(activeUid, activeConversation.id, msgId);
                  setActiveMessages((prev) => prev.filter((m) => m.id !== msgId));
                }}
                onUpdateConversation={async (patch) => {
                  const convId = activeConversation.id;
                  const storyId = activeConversation.storyId;
                  const nowIso = new Date().toISOString();
                  await updateConversationMeta(activeUid, convId, patch);
                  setActiveConversation((prev) =>
                    prev && prev.id === convId ? { ...prev, ...patch, updatedAt: nowIso } : prev,
                  );
                  setConversations((prev) =>
                    prev.map((c) => (c.id === convId ? { ...c, ...patch, updatedAt: nowIso } : c)),
                  );
                  if (storyId && typeof patch.currentChapter === 'number') {
                    const nextChapter = patch.currentChapter;
                    const existingProg = storyProgress.find((p) => p.storyId === storyId);
                    const updatedProg: StoryProgress = {
                      id: existingProg?.id || safeId(`prog_${storyId}`),
                      userId: activeUid,
                      storyId,
                      conversationId: convId,
                      currentChapter: nextChapter,
                      completedChapters: Array.from(
                        new Set([
                          ...(existingProg?.completedChapters || []),
                          ...(nextChapter > 1 ? [nextChapter - 1] : []),
                        ]),
                      ),
                      unlockedEndings: existingProg?.unlockedEndings || [],
                      activeEnding: existingProg?.activeEnding,
                      updatedAt: nowIso,
                    };
                    await saveStoryProgress(updatedProg);
                    setStoryProgress((prev) => [
                      updatedProg,
                      ...prev.filter((p) => p.id !== updatedProg.id),
                    ]);
                  }
                }}
                onResetStory={async (chapterNumber = 1) => {
                  if (activeStory) {
                    await deleteConversation(activeUid, activeConversation.id);
                    setConversations((prev) =>
                      prev.filter((c) => c.id !== activeConversation.id),
                    );
                    await handleStartStory(activeStory, chapterNumber);
                  } else if (activeParticipants[0]) {
                    await deleteConversation(activeUid, activeConversation.id);
                    setConversations((prev) =>
                      prev.filter((c) => c.id !== activeConversation.id),
                    );
                    await handleStartCharacterChat(activeParticipants[0]);
                  }
                }}
                onSaveMemory={async (mem, isEdit) => {
                  const saved = await saveMemory(mem, isEdit);
                  setMemories((prev) =>
                    isEdit ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev],
                  );
                }}
                onDeleteMemory={async (memId) => {
                  await deleteMemory(activeUid, memId);
                  setMemories((prev) => prev.filter((m) => m.id !== memId));
                }}
                onUpdatePreferences={async (next) => {
                  await savePreferences(next);
                  setPreferences(next);
                }}
                onUnlockEnding={async (ending: StoryEndingType) => {
                  if (!activeStory) return;
                  const existing = storyProgress.find((p) => p.storyId === activeStory.id);
                  const unlocked = Array.from(
                    new Set([...(existing?.unlockedEndings || []), ending]),
                  );
                  const updatedProg: StoryProgress = {
                    id: existing?.id || safeId(`prog_${activeStory.id}`),
                    userId: activeUid,
                    storyId: activeStory.id,
                    conversationId: activeConversation.id,
                    currentChapter: activeConversation.currentChapter,
                    completedChapters: Array.from(
                      new Set([
                        ...(existing?.completedChapters || []),
                        activeConversation.currentChapter,
                      ]),
                    ),
                    unlockedEndings: unlocked,
                    activeEnding: ending,
                    updatedAt: new Date().toISOString(),
                  };
                  await saveStoryProgress(updatedProg);
                  setStoryProgress((prev) => [
                    updatedProg,
                    ...prev.filter((p) => p.id !== updatedProg.id),
                  ]);
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Floating Gemini Companion Chatbot Launcher (hidden inside active chat to keep composer clear) */}
      {activeTab !== 'chat' && (
        <button
          type="button"
          onClick={() => setGeminiBotOpen(true)}
          aria-label="Open Gemini Chatbot"
          className="fixed right-4 bottom-20 lg:bottom-6 z-40 min-h-[48px] min-w-[48px] sm:px-4 py-2.5 rounded-full bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-xs sm:text-sm font-semibold shadow-xl shadow-fuchsia-950/60 hover:opacity-95 flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Gemini Chat</span>
        </button>
      )}

      {/* Mobile Fixed 5-Tab Bottom Navigation (< 1024px, compact 64px + safe-area inset) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[calc(4rem+env(safe-area-inset-bottom,0px))] pb-[env(safe-area-inset-bottom,0px)] bg-[#0E0C15]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'stories') setStoriesInitialTab('stories');
                setActiveTab(item.id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-fuchsia-400' : 'text-[#9A8FB0] hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Universal Gemini Chatbot Slide-Over */}
      <GeminiChatbotDrawer
        open={geminiBotOpen}
        onClose={() => setGeminiBotOpen(false)}
        characters={allCharacters}
        preferredLanguage={preferences?.preferredLanguage || 'auto'}
        isAdmin={isAdmin}
        onStartCharacterChat={(c) => void handleStartCharacterChat(c)}
      />
    </div>
  );
}
