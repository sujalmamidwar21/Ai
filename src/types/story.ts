export type CharacterCategory =
  | 'romance'
  | 'comedy'
  | 'college'
  | 'fantasy'
  | 'mystery'
  | 'mature';

export type SupportedLanguage = 'auto' | 'English' | 'Hindi' | 'Marathi' | 'Hinglish';

export type NarrativeLength = 'concise' | 'balanced' | 'cinematic';

export type MemoryCategory =
  | 'first_meeting'
  | 'promise'
  | 'favourite'
  | 'argument'
  | 'event'
  | 'relationship'
  | 'timeline'
  | 'summary';

export type StoryEndingType =
  | 'Happy Ending'
  | 'Romantic Ending'
  | 'Marriage Ending'
  | 'Friendship Ending'
  | 'Comedy Ending'
  | 'Sad Ending'
  | 'Breakup Ending'
  | 'Mystery Ending'
  | 'Unexpected Ending'
  | 'Open Ending';

export type ImagineStyle =
  | 'velvet_noir'
  | 'golden_dusk'
  | 'monsoon_cinema'
  | 'celestial_plum'
  | 'crimson_editorial'
  | 'emerald_twilight';

export interface Character {
  id: string;
  name: string;
  title: string;
  gender: 'female';
  age: number;
  category: CharacterCategory;
  profileImage?: string;
  imagineStyle: ImagineStyle;
  accentGradient: string;
  personality: string;
  background: string;
  appearance: string;
  speakingStyle: string;
  interests: string[];
  likes: string[];
  dislikes: string[];
  relationshipType: string;
  emotionalTraits: string;
  storyIntro: string;
  firstMessage: string;
  storySetting: string;
  aiInstructions: string;
  trending?: boolean;
  popular?: boolean;
  isAdult?: boolean;
  isCustom?: boolean;
  ownerId?: string;
  visibility?: 'private' | 'public';
  moderationStatus?: 'approved' | 'pending';
  createdAt?: string;
  updatedAt?: string;
}

export type CharacterImageStatus = 'ready' | 'fallback' | 'generating';

export interface CharacterImageRecord {
  characterId: string;
  characterName: string;
  profileImageUrl: string;
  imageStatus: CharacterImageStatus;
  updatedBy?: string;
  updatedAt: string;
}

export interface StoryScenario {
  id: string;
  title: string;
  subtitle: string;
  summary: string;
  category: CharacterCategory;
  setting: string;
  coverImage?: string;
  imagineStyle: ImagineStyle;
  characterIds: string[];
  isMultiCharacter: boolean;
  chapters: {
    number: number;
    title: string;
    premise: string;
  }[];
  openingScene: string;
  openingSpeaker: string;
  openingDialogue: string;
  recommendedEndings: StoryEndingType[];
  isAdult?: boolean;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  userId: string;
  role: 'user' | 'assistant' | 'system';
  speakerName: string;
  content: string;
  isEdited: boolean;
  isFavourite: boolean;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  characterId: string;
  characterName: string;
  storyId?: string;
  isMultiCharacter: boolean;
  participantIds: string[];
  lastMessagePreview: string;
  messageCount: number;
  relationshipScore: number;
  relationshipStatus: string;
  currentChapter: number;
  language: SupportedLanguage;
  endingReached?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterMemory {
  id: string;
  userId: string;
  characterId: string;
  conversationId?: string;
  category: MemoryCategory;
  title: string;
  content: string;
  importance: number;
  createdAt: string;
  updatedAt: string;
}

export interface StoryProgress {
  id: string;
  userId: string;
  storyId: string;
  conversationId?: string;
  currentChapter: number;
  completedChapters: number[];
  unlockedEndings: string[];
  activeEnding?: string;
  branchSummary?: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  photoUrl?: string;
  bio: string;
  imaginePersonaTitle: string;
  imaginePrompt: string;
  imagineScene: string;
  imagineStyle: ImagineStyle;
  imagineAccent: string;
  ageVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPreferences {
  userId: string;
  preferredLanguage: SupportedLanguage;
  adultModeEnabled: boolean;
  adultConsentConfirmed: boolean;
  contentBoundaries: string;
  narrativeLength: NarrativeLength;
  updatedAt: string;
}

export interface FavouriteItem {
  id: string;
  userId: string;
  itemType: 'character' | 'message' | 'story';
  targetId: string;
  characterId?: string;
  label: string;
  snippet?: string;
  createdAt: string;
}

export interface Soundtrack {
  id: string;
  userId: string;
  title: string;
  prompt: string;
  mood: string;
  tempo: number;
  keySignature: string;
  chords: string[];
  melody: string[];
  description?: string;
  createdAt: string;
}

export interface CustomCharacterFormInput {
  name: string;
  age: number;
  category: CharacterCategory;
  profileImage: string;
  imagineStyle: ImagineStyle;
  personality: string;
  background: string;
  appearance: string;
  relationshipType: string;
  speakingStyle: string;
  interestsText: string;
  likesText: string;
  dislikesText: string;
  openingDialogue: string;
  storySetting: string;
  aiInstructions: string;
  visibility: 'private' | 'public';
}
