import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref as storageRef, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase';
import type {
  Character,
  CharacterImageRecord,
  CharacterMemory,
  ChatMessage,
  Conversation,
  FavouriteItem,
  Soundtrack,
  StoryProgress,
  UserPreferences,
  UserProfile,
} from '../types/story';
import { getCharacterPortraitDataUrl, renderPortraitToSquarePngBlob } from '../utils/characterAvatarArt';

const LOCAL_PREFIX = 'aistory_preview_v1_';

function isoFromTimestamp(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function isCloudSyncActive(uid: string | undefined): boolean {
  return Boolean(uid && auth.currentUser && auth.currentUser.uid === uid && auth.currentUser.emailVerified);
}

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PREFIX}${key}`);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(`${LOCAL_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors in preview mode
  }
}

export function safeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

// --- User Profile ---
export async function loadOrCreateUserProfile(
  uid: string,
  defaults: { displayName: string; email?: string; photoUrl?: string },
): Promise<UserProfile> {
  const nowIso = new Date().toISOString();
  const baseProfile: UserProfile = {
    uid,
    displayName: (defaults.displayName || 'Storyteller').slice(0, 80),
    email: defaults.email?.slice(0, 160),
    photoUrl: defaults.photoUrl?.slice(0, 500),
    bio: 'Main character exploring romance, comedy, and cinematic worlds on AI STORY.',
    imaginePersonaTitle: 'Midnight City Protagonist',
    imaginePrompt: 'Confident warm lead overlooking rain-lit skyline at dusk',
    imagineScene:
      'Stepping onto a lantern-lit balcony as monsoon breezes drift over glowing city towers, ready for the next unforgettable chapter.',
    imagineStyle: 'velvet_noir',
    imagineAccent: '#E879F9',
    ageVerified: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (!isCloudSyncActive(uid)) {
    const local = readLocal<UserProfile | null>(`profile_${uid}`, null);
    if (local) return local;
    writeLocal(`profile_${uid}`, baseProfile);
    return baseProfile;
  }

  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const d = snap.data();
      return {
        ...baseProfile,
        ...d,
        createdAt: isoFromTimestamp(d.createdAt),
        updatedAt: isoFromTimestamp(d.updatedAt),
      } as UserProfile;
    }

    const payload: Record<string, unknown> = {
      uid,
      displayName: baseProfile.displayName,
      bio: baseProfile.bio,
      imaginePersonaTitle: baseProfile.imaginePersonaTitle,
      imaginePrompt: baseProfile.imaginePrompt,
      imagineScene: baseProfile.imagineScene,
      imagineStyle: baseProfile.imagineStyle,
      imagineAccent: baseProfile.imagineAccent,
      ageVerified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (baseProfile.email) payload.email = baseProfile.email;
    if (baseProfile.photoUrl) payload.photoUrl = baseProfile.photoUrl;

    await setDoc(doc(db, 'users', uid), payload);
    return baseProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const updated = { ...profile, updatedAt: new Date().toISOString() };
  if (!isCloudSyncActive(profile.uid)) {
    writeLocal(`profile_${profile.uid}`, updated);
    return;
  }
  const path = `users/${profile.uid}`;
  try {
    const payload: Record<string, unknown> = {
      displayName: profile.displayName.slice(0, 80),
      bio: profile.bio.slice(0, 400),
      imaginePersonaTitle: profile.imaginePersonaTitle.slice(0, 100),
      imaginePrompt: profile.imaginePrompt.slice(0, 400),
      imagineScene: profile.imagineScene.slice(0, 600),
      imagineStyle: profile.imagineStyle.slice(0, 40),
      imagineAccent: profile.imagineAccent.slice(0, 40),
      ageVerified: Boolean(profile.ageVerified),
      updatedAt: serverTimestamp(),
    };
    if (profile.email) payload.email = profile.email.slice(0, 160);
    if (profile.photoUrl) payload.photoUrl = profile.photoUrl.slice(0, 500);
    await updateDoc(doc(db, 'users', profile.uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- User Preferences ---
export async function loadOrCreatePreferences(uid: string): Promise<UserPreferences> {
  const defaults: UserPreferences = {
    userId: uid,
    preferredLanguage: 'auto',
    adultModeEnabled: false,
    adultConsentConfirmed: false,
    contentBoundaries: 'Consensual, respectful, emotionally grounded storytelling.',
    narrativeLength: 'balanced',
    updatedAt: new Date().toISOString(),
  };

  if (!isCloudSyncActive(uid)) {
    const local = readLocal<UserPreferences | null>(`prefs_${uid}`, null);
    if (local) return local;
    writeLocal(`prefs_${uid}`, defaults);
    return defaults;
  }

  const path = `userPreferences/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'userPreferences', uid));
    if (snap.exists()) {
      const d = snap.data();
      return { ...defaults, ...d, updatedAt: isoFromTimestamp(d.updatedAt) } as UserPreferences;
    }
    await setDoc(doc(db, 'userPreferences', uid), {
      userId: uid,
      preferredLanguage: defaults.preferredLanguage,
      adultModeEnabled: false,
      adultConsentConfirmed: false,
      contentBoundaries: defaults.contentBoundaries,
      narrativeLength: defaults.narrativeLength,
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  const safeAdult = prefs.adultConsentConfirmed ? prefs.adultModeEnabled : false;
  if (!isCloudSyncActive(prefs.userId)) {
    writeLocal(`prefs_${prefs.userId}`, { ...prefs, adultModeEnabled: safeAdult, updatedAt: new Date().toISOString() });
    return;
  }
  const path = `userPreferences/${prefs.userId}`;
  try {
    await updateDoc(doc(db, 'userPreferences', prefs.userId), {
      preferredLanguage: prefs.preferredLanguage,
      adultModeEnabled: safeAdult,
      adultConsentConfirmed: Boolean(prefs.adultConsentConfirmed),
      contentBoundaries: prefs.contentBoundaries.slice(0, 300),
      narrativeLength: prefs.narrativeLength,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// --- Custom Female Characters ---
export async function loadCustomCharacters(uid: string): Promise<Character[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<Character[]>(`characters_${uid}`, []);
  }
  const path = 'characters';
  try {
    const ownQ = query(collection(db, path), where('ownerId', '==', uid), limit(50));
    const pubQ = query(
      collection(db, path),
      where('visibility', '==', 'public'),
      where('moderationStatus', '==', 'approved'),
      limit(30),
    );
    const [ownSnap, pubSnap] = await Promise.all([getDocs(ownQ), getDocs(pubQ)]);
    const map = new Map<string, Character>();
    for (const s of [...pubSnap.docs, ...ownSnap.docs]) {
      const d = s.data();
      map.set(s.id, {
        id: s.id,
        ownerId: String(d.ownerId),
        name: String(d.name),
        title: String(d.relationshipType || 'Custom Companion'),
        gender: 'female',
        age: Number(d.age || 22),
        category: d.category || 'romance',
        profileImage: d.profileImage || '',
        imagineStyle: d.imagineStyle || 'velvet_noir',
        accentGradient: 'from-fuchsia-600/80 via-purple-700/65 to-black',
        personality: String(d.personality || ''),
        background: String(d.background || ''),
        appearance: String(d.appearance || ''),
        speakingStyle: String(d.speakingStyle || 'Natural & expressive'),
        interests: Array.isArray(d.interests) ? d.interests : [],
        likes: Array.isArray(d.likes) ? d.likes : [],
        dislikes: Array.isArray(d.dislikes) ? d.dislikes : [],
        relationshipType: String(d.relationshipType || 'Companion'),
        emotionalTraits: String(d.personality || '').slice(0, 160),
        storyIntro: String(d.storySetting || d.background || '').slice(0, 220),
        firstMessage: String(d.openingDialogue || ''),
        storySetting: String(d.storySetting || ''),
        aiInstructions: String(d.aiInstructions || ''),
        visibility: d.visibility === 'public' ? 'public' : 'private',
        moderationStatus: d.moderationStatus === 'approved' ? 'approved' : 'pending',
        isCustom: true,
        isAdult: d.category === 'mature',
        createdAt: isoFromTimestamp(d.createdAt),
        updatedAt: isoFromTimestamp(d.updatedAt),
      });
    }
    return Array.from(map.values());
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveCustomCharacter(uid: string, character: Character, isEdit: boolean): Promise<Character> {
  const nowIso = new Date().toISOString();
  const id = character.id || safeId('char');
  const normalized: Character = {
    ...character,
    id,
    ownerId: uid,
    gender: 'female',
    age: Math.max(18, Math.min(1000, Number(character.age) || 22)),
    isCustom: true,
    visibility: character.visibility === 'public' ? 'public' : 'private',
    moderationStatus: character.visibility === 'public' ? 'approved' : 'approved',
    createdAt: character.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (!isCloudSyncActive(uid)) {
    const list = readLocal<Character[]>(`characters_${uid}`, []);
    const next = isEdit ? list.map((c) => (c.id === id ? normalized : c)) : [normalized, ...list];
    writeLocal(`characters_${uid}`, next);
    return normalized;
  }

  const path = `characters/${id}`;
  const commonFields = {
    name: normalized.name.slice(0, 80),
    age: normalized.age,
    category: normalized.category,
    profileImage: (normalized.profileImage || '').slice(0, 500),
    imagineStyle: normalized.imagineStyle.slice(0, 40),
    personality: normalized.personality.slice(0, 600),
    background: normalized.background.slice(0, 1200),
    appearance: (normalized.appearance || '').slice(0, 600),
    relationshipType: normalized.relationshipType.slice(0, 100),
    speakingStyle: (normalized.speakingStyle || '').slice(0, 400),
    interests: normalized.interests.slice(0, 10),
    likes: normalized.likes.slice(0, 10),
    dislikes: normalized.dislikes.slice(0, 10),
    openingDialogue: normalized.firstMessage.slice(0, 800),
    storySetting: (normalized.storySetting || '').slice(0, 600),
    aiInstructions: (normalized.aiInstructions || '').slice(0, 1200),
    visibility: normalized.visibility,
    moderationStatus: normalized.moderationStatus,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'characters', id), commonFields);
    } else {
      await setDoc(doc(db, 'characters', id), {
        id,
        ownerId: uid,
        gender: 'female',
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
    return normalized;
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteCustomCharacter(uid: string, characterId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<Character[]>(`characters_${uid}`, []);
    writeLocal(`characters_${uid}`, list.filter((c) => c.id !== characterId));
    return;
  }
  const path = `characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'characters', characterId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Conversations & Messages ---
export async function loadConversations(uid: string): Promise<Conversation[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<Conversation[]>(`conversations_${uid}`, []);
  }
  const path = 'conversations';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(60));
    const snap = await getDocs(q);
    return snap.docs
      .map((s) => {
        const d = s.data();
        return {
          ...d,
          id: s.id,
          createdAt: isoFromTimestamp(d.createdAt),
          updatedAt: isoFromTimestamp(d.updatedAt),
        } as Conversation;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createConversation(conv: Conversation): Promise<Conversation> {
  if (!isCloudSyncActive(conv.userId)) {
    const list = readLocal<Conversation[]>(`conversations_${conv.userId}`, []);
    writeLocal(`conversations_${conv.userId}`, [conv, ...list.filter((c) => c.id !== conv.id)]);
    return conv;
  }
  const path = `conversations/${conv.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: conv.id,
      userId: conv.userId,
      characterId: conv.characterId.slice(0, 128),
      characterName: conv.characterName.slice(0, 120),
      isMultiCharacter: Boolean(conv.isMultiCharacter),
      participantIds: conv.participantIds.slice(0, 8),
      lastMessagePreview: (conv.lastMessagePreview || '').slice(0, 300),
      messageCount: conv.messageCount,
      relationshipScore: Math.max(0, Math.min(100, conv.relationshipScore)),
      relationshipStatus: conv.relationshipStatus.slice(0, 80),
      currentChapter: Math.max(1, Math.min(100, conv.currentChapter)),
      language: conv.language.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (conv.storyId) payload.storyId = conv.storyId.slice(0, 128);
    if (conv.endingReached) payload.endingReached = conv.endingReached.slice(0, 80);
    await setDoc(doc(db, 'conversations', conv.id), payload);
    return conv;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateConversationMeta(
  uid: string,
  convId: string,
  patch: Partial<
    Pick<
      Conversation,
      | 'lastMessagePreview'
      | 'messageCount'
      | 'relationshipScore'
      | 'relationshipStatus'
      | 'currentChapter'
      | 'language'
      | 'endingReached'
    >
  >,
): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<Conversation[]>(`conversations_${uid}`, []);
    writeLocal(
      `conversations_${uid}`,
      list.map((c) => (c.id === convId ? { ...c, ...patch, updatedAt: new Date().toISOString() } : c)),
    );
    return;
  }
  const path = `conversations/${convId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.lastMessagePreview !== undefined) payload.lastMessagePreview = patch.lastMessagePreview.slice(0, 300);
    if (patch.messageCount !== undefined) payload.messageCount = patch.messageCount;
    if (patch.relationshipScore !== undefined)
      payload.relationshipScore = Math.max(0, Math.min(100, patch.relationshipScore));
    if (patch.relationshipStatus !== undefined) payload.relationshipStatus = patch.relationshipStatus.slice(0, 80);
    if (patch.currentChapter !== undefined) payload.currentChapter = Math.max(1, Math.min(100, patch.currentChapter));
    if (patch.language !== undefined) payload.language = patch.language.slice(0, 40);
    if (patch.endingReached !== undefined) payload.endingReached = patch.endingReached.slice(0, 80);
    await updateDoc(doc(db, 'conversations', convId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteConversation(uid: string, convId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<Conversation[]>(`conversations_${uid}`, []);
    writeLocal(`conversations_${uid}`, list.filter((c) => c.id !== convId));
    writeLocal(`messages_${convId}`, []);
    return;
  }
  const path = `conversations/${convId}`;
  try {
    await deleteDoc(doc(db, 'conversations', convId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function loadMessages(uid: string, conversationId: string): Promise<ChatMessage[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<ChatMessage[]>(`messages_${conversationId}`, []);
  }
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      where('userId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(120),
    );
    const snap = await getDocs(q);
    return snap.docs.map((s) => {
      const d = s.data();
      return {
        ...d,
        id: s.id,
        createdAt: isoFromTimestamp(d.createdAt),
      } as ChatMessage;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMessage(msg: ChatMessage): Promise<void> {
  if (!isCloudSyncActive(msg.userId)) {
    const list = readLocal<ChatMessage[]>(`messages_${msg.conversationId}`, []);
    writeLocal(`messages_${msg.conversationId}`, [...list.filter((m) => m.id !== msg.id), msg]);
    return;
  }
  const path = `conversations/${msg.conversationId}/messages/${msg.id}`;
  try {
    await setDoc(doc(db, 'conversations', msg.conversationId, 'messages', msg.id), {
      id: msg.id,
      conversationId: msg.conversationId,
      userId: msg.userId,
      role: msg.role,
      speakerName: msg.speakerName.slice(0, 80),
      content: msg.content.slice(0, 6000),
      isEdited: Boolean(msg.isEdited),
      isFavourite: Boolean(msg.isFavourite),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMessageContent(
  uid: string,
  conversationId: string,
  messageId: string,
  content: string,
): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<ChatMessage[]>(`messages_${conversationId}`, []);
    writeLocal(
      `messages_${conversationId}`,
      list.map((m) => (m.id === messageId ? { ...m, content, isEdited: true } : m)),
    );
    return;
  }
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      content: content.slice(0, 6000),
      isEdited: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function toggleMessageFavourite(
  uid: string,
  conversationId: string,
  messageId: string,
  isFavourite: boolean,
): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<ChatMessage[]>(`messages_${conversationId}`, []);
    writeLocal(
      `messages_${conversationId}`,
      list.map((m) => (m.id === messageId ? { ...m, isFavourite } : m)),
    );
    return;
  }
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      isFavourite,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMessage(uid: string, conversationId: string, messageId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<ChatMessage[]>(`messages_${conversationId}`, []);
    writeLocal(`messages_${conversationId}`, list.filter((m) => m.id !== messageId));
    return;
  }
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId, 'messages', messageId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Memories ---
export async function loadMemories(uid: string): Promise<CharacterMemory[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<CharacterMemory[]>(`memories_${uid}`, []);
  }
  const path = 'memories';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((s) => {
        const d = s.data();
        return {
          ...d,
          id: s.id,
          createdAt: isoFromTimestamp(d.createdAt),
          updatedAt: isoFromTimestamp(d.updatedAt),
        } as CharacterMemory;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveMemory(mem: CharacterMemory, isEdit = false): Promise<CharacterMemory> {
  const nowIso = new Date().toISOString();
  const normalized: CharacterMemory = {
    ...mem,
    id: mem.id || safeId('mem'),
    title: mem.title.slice(0, 120),
    content: mem.content.slice(0, 800),
    importance: Math.max(1, Math.min(5, Math.round(mem.importance || 3))),
    createdAt: mem.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (!isCloudSyncActive(mem.userId)) {
    const list = readLocal<CharacterMemory[]>(`memories_${mem.userId}`, []);
    const next = isEdit ? list.map((m) => (m.id === normalized.id ? normalized : m)) : [normalized, ...list];
    writeLocal(`memories_${mem.userId}`, next);
    return normalized;
  }

  const path = `memories/${normalized.id}`;
  try {
    if (isEdit) {
      await updateDoc(doc(db, 'memories', normalized.id), {
        category: normalized.category,
        title: normalized.title,
        content: normalized.content,
        importance: normalized.importance,
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload: Record<string, unknown> = {
        id: normalized.id,
        userId: normalized.userId,
        characterId: normalized.characterId.slice(0, 128),
        category: normalized.category,
        title: normalized.title,
        content: normalized.content,
        importance: normalized.importance,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (normalized.conversationId) payload.conversationId = normalized.conversationId.slice(0, 128);
      await setDoc(doc(db, 'memories', normalized.id), payload);
    }
    return normalized;
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteMemory(uid: string, memoryId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<CharacterMemory[]>(`memories_${uid}`, []);
    writeLocal(`memories_${uid}`, list.filter((m) => m.id !== memoryId));
    return;
  }
  const path = `memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Story Progress ---
export async function loadStoryProgress(uid: string): Promise<StoryProgress[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<StoryProgress[]>(`storyProgress_${uid}`, []);
  }
  const path = 'storyProgress';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((s) => {
      const d = s.data();
      return { ...d, id: s.id, updatedAt: isoFromTimestamp(d.updatedAt) } as StoryProgress;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveStoryProgress(progress: StoryProgress): Promise<StoryProgress> {
  const normalized = { ...progress, updatedAt: new Date().toISOString() };
  if (!isCloudSyncActive(progress.userId)) {
    const list = readLocal<StoryProgress[]>(`storyProgress_${progress.userId}`, []);
    writeLocal(`storyProgress_${progress.userId}`, [normalized, ...list.filter((p) => p.id !== progress.id)]);
    return normalized;
  }
  const path = `storyProgress/${progress.id}`;
  try {
    const ref = doc(db, 'storyProgress', progress.id);
    const snap = await getDoc(ref);
    const payload: Record<string, unknown> = {
      currentChapter: Math.max(1, Math.min(100, progress.currentChapter)),
      completedChapters: progress.completedChapters.slice(0, 50),
      unlockedEndings: progress.unlockedEndings.slice(0, 12),
      updatedAt: serverTimestamp(),
    };
    if (progress.conversationId) payload.conversationId = progress.conversationId.slice(0, 128);
    if (progress.activeEnding) payload.activeEnding = progress.activeEnding.slice(0, 80);
    if (progress.branchSummary) payload.branchSummary = progress.branchSummary.slice(0, 600);

    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        id: progress.id,
        userId: progress.userId,
        storyId: progress.storyId.slice(0, 128),
        ...payload,
      });
    }
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// --- Favourites ---
export async function loadFavourites(uid: string): Promise<FavouriteItem[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<FavouriteItem[]>(`favourites_${uid}`, []);
  }
  const path = 'favourites';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(80));
    const snap = await getDocs(q);
    return snap.docs.map((s) => {
      const d = s.data();
      return { ...d, id: s.id, createdAt: isoFromTimestamp(d.createdAt) } as FavouriteItem;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function addFavourite(item: FavouriteItem): Promise<FavouriteItem> {
  if (!isCloudSyncActive(item.userId)) {
    const list = readLocal<FavouriteItem[]>(`favourites_${item.userId}`, []);
    writeLocal(`favourites_${item.userId}`, [item, ...list.filter((f) => f.id !== item.id)]);
    return item;
  }
  const path = `favourites/${item.id}`;
  try {
    const payload: Record<string, unknown> = {
      id: item.id,
      userId: item.userId,
      itemType: item.itemType,
      targetId: item.targetId.slice(0, 128),
      label: item.label.slice(0, 140),
      createdAt: serverTimestamp(),
    };
    if (item.characterId) payload.characterId = item.characterId.slice(0, 128);
    if (item.snippet) payload.snippet = item.snippet.slice(0, 400);
    await setDoc(doc(db, 'favourites', item.id), payload);
    return item;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function removeFavourite(uid: string, favouriteId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<FavouriteItem[]>(`favourites_${uid}`, []);
    writeLocal(`favourites_${uid}`, list.filter((f) => f.id !== favouriteId));
    return;
  }
  const path = `favourites/${favouriteId}`;
  try {
    await deleteDoc(doc(db, 'favourites', favouriteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Soundtracks ---
export async function loadSoundtracks(uid: string): Promise<Soundtrack[]> {
  if (!isCloudSyncActive(uid)) {
    return readLocal<Soundtrack[]>(`soundtracks_${uid}`, []);
  }
  const path = 'soundtracks';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((s) => {
        const d = s.data();
        return { ...d, id: s.id, createdAt: isoFromTimestamp(d.createdAt) } as Soundtrack;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveSoundtrack(track: Soundtrack): Promise<Soundtrack> {
  if (!isCloudSyncActive(track.userId)) {
    const list = readLocal<Soundtrack[]>(`soundtracks_${track.userId}`, []);
    writeLocal(`soundtracks_${track.userId}`, [track, ...list.filter((t) => t.id !== track.id)]);
    return track;
  }
  const path = `soundtracks/${track.id}`;
  try {
    await setDoc(doc(db, 'soundtracks', track.id), {
      id: track.id,
      userId: track.userId,
      title: track.title.slice(0, 120),
      prompt: track.prompt.slice(0, 400),
      mood: track.mood.slice(0, 60),
      tempo: Math.max(40, Math.min(220, Math.round(track.tempo))),
      keySignature: track.keySignature.slice(0, 40),
      chords: track.chords.slice(0, 16),
      melody: track.melody.slice(0, 64),
      createdAt: serverTimestamp(),
    });
    return track;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSoundtrack(uid: string, soundtrackId: string): Promise<void> {
  if (!isCloudSyncActive(uid)) {
    const list = readLocal<Soundtrack[]>(`soundtracks_${uid}`, []);
    writeLocal(`soundtracks_${uid}`, list.filter((t) => t.id !== soundtrackId));
    return;
  }
  const path = `soundtracks/${soundtrackId}`;
  try {
    await deleteDoc(doc(db, 'soundtracks', soundtrackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// --- Character Images Registry (Firebase Storage + Firestore) ---
export async function loadCharacterImages(uid: string): Promise<Record<string, CharacterImageRecord>> {
  const localMap = readLocal<Record<string, CharacterImageRecord>>('characterImages_map', {});
  if (!isCloudSyncActive(uid)) {
    return localMap;
  }
  const path = 'characterImages';
  try {
    const q = query(
      collection(db, path),
      where('imageStatus', 'in', ['ready', 'fallback']),
      limit(120),
    );
    const snap = await getDocs(q);
    const merged: Record<string, CharacterImageRecord> = { ...localMap };
    for (const s of snap.docs) {
      const d = s.data();
      merged[s.id] = {
        characterId: s.id,
        characterName: String(d.characterName || ''),
        profileImageUrl: String(d.profileImageUrl || ''),
        imageStatus: (d.imageStatus as CharacterImageRecord['imageStatus']) || 'ready',
        updatedBy: d.updatedBy ? String(d.updatedBy) : undefined,
        updatedAt: isoFromTimestamp(d.updatedAt),
      };
    }
    writeLocal('characterImages_map', merged);
    return merged;
  } catch {
    // Fall back safely to local cache without blocking app startup
    return localMap;
  }
}

export async function ensureCharacterImageInStorage(
  uid: string,
  character: Character,
  existingRecord?: CharacterImageRecord,
): Promise<CharacterImageRecord | null> {
  // Reuse already permanently stored Firebase Storage URL — never regenerate unnecessarily
  if (
    existingRecord &&
    existingRecord.imageStatus === 'ready' &&
    existingRecord.profileImageUrl.startsWith('https://')
  ) {
    return existingRecord;
  }

  const localSource =
    character.profileImage ||
    getCharacterPortraitDataUrl({
      id: character.id,
      name: character.name,
      category: character.category,
      imagineStyle: character.imagineStyle,
    });

  const nowIso = new Date().toISOString();

  if (!isCloudSyncActive(uid)) {
    const record: CharacterImageRecord = {
      characterId: character.id,
      characterName: character.name.slice(0, 80),
      profileImageUrl: localSource,
      imageStatus: 'ready',
      updatedBy: uid,
      updatedAt: nowIso,
    };
    const current = readLocal<Record<string, CharacterImageRecord>>('characterImages_map', {});
    writeLocal('characterImages_map', { ...current, [character.id]: record });
    return record;
  }

  try {
    const pngBlob = await renderPortraitToSquarePngBlob(localSource);
    const fileRef = storageRef(storage, `character-portraits/${character.id}.png`);
    await uploadBytes(fileRef, pngBlob, {
      contentType: 'image/png',
      cacheControl: 'public, max-age=31536000',
    });
    const downloadUrl = await getDownloadURL(fileRef);

    const record: CharacterImageRecord = {
      characterId: character.id,
      characterName: character.name.slice(0, 80),
      profileImageUrl: downloadUrl.slice(0, 1500),
      imageStatus: 'ready',
      updatedBy: uid,
      updatedAt: nowIso,
    };

    await setDoc(doc(db, 'characterImages', character.id), {
      characterId: record.characterId,
      characterName: record.characterName,
      profileImageUrl: record.profileImageUrl,
      imageStatus: record.imageStatus,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });

    const current = readLocal<Record<string, CharacterImageRecord>>('characterImages_map', {});
    writeLocal('characterImages_map', { ...current, [character.id]: record });
    return record;
  } catch {
    // Reliable fallback: never break images if Storage bucket rules or network block upload
    return {
      characterId: character.id,
      characterName: character.name.slice(0, 80),
      profileImageUrl: localSource,
      imageStatus: 'fallback',
      updatedBy: uid,
      updatedAt: nowIso,
    };
  }
}

export async function uploadCustomCharacterPortraitFile(
  uid: string,
  characterId: string,
  file: File,
): Promise<string> {
  const safeCharId = characterId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || safeId('charimg');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read portrait file.'));
    reader.readAsDataURL(file);
  });

  if (!isCloudSyncActive(uid)) {
    return dataUrl;
  }

  try {
    const pngBlob = await renderPortraitToSquarePngBlob(dataUrl);
    const fileRef = storageRef(storage, `character-portraits/${uid}_${safeCharId}.png`);
    await uploadBytes(fileRef, pngBlob, {
      contentType: 'image/png',
      cacheControl: 'public, max-age=31536000',
    });
    return await getDownloadURL(fileRef);
  } catch {
    return dataUrl;
  }
}

