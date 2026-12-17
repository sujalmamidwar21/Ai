import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Brain,
  Check,
  Edit3,
  Heart,
  Mic,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Character,
  CharacterMemory,
  ChatMessage,
  Conversation,
  MemoryCategory,
  Soundtrack,
  StoryEndingType,
  StoryScenario,
  SupportedLanguage,
  UserPreferences,
  UserProfile,
} from '../types/story';
import { ALL_STORY_ENDINGS } from '../data/stories';
import {
  buildCharacterSystemPrompt,
  computeNextChapter,
  computeRelationshipStatus,
  detectLanguage,
  filterCharacterMemories,
  sanitizeDialogueOnly,
  sanitizeStreamingDialoguePreview,
  selectRelevantMemories,
  shouldTriggerPostTurnMemory,
} from '../utils/storyLogic';
import { isClientTransportDrop, parseSseBuffer } from '../utils/chatTransport';
import { formatClientApiError } from '../utils/geminiResilience';
import { soundtrackSynth } from '../utils/soundtrackEngine';
import { safeId } from '../services/storyStore';
import { CharacterPortrait } from './CharacterPortrait';

class ChatApiError extends Error {
  code?: string;
  adminDetail?: string;

  constructor(message: string, code?: string, adminDetail?: string) {
    super(message);
    this.code = code;
    this.adminDetail = adminDetail;
  }
}

interface ChatViewProps {
  conversation: Conversation;
  participants: Character[];
  story?: StoryScenario;
  messages: ChatMessage[];
  memories: CharacterMemory[];
  soundtracks: Soundtrack[];
  profile: UserProfile;
  preferences: UserPreferences;
  isAdmin?: boolean;
  onBack: () => void;
  onPersistMessage: (msg: ChatMessage) => Promise<void>;
  onUpdateMessageContent: (messageId: string, content: string) => Promise<void>;
  onToggleMessageFavourite: (msg: ChatMessage) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onUpdateConversation: (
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
  ) => Promise<void>;
  onResetStory: (chapterNumber?: number) => Promise<void>;
  onSaveMemory: (mem: CharacterMemory, isEdit?: boolean) => Promise<void>;
  onDeleteMemory: (memoryId: string) => Promise<void>;
  onUpdatePreferences: (prefs: UserPreferences) => Promise<void>;
  onUnlockEnding: (ending: StoryEndingType) => Promise<void>;
}

const MEMORY_CATEGORIES: MemoryCategory[] = [
  'first_meeting',
  'promise',
  'favourite',
  'argument',
  'event',
  'relationship',
  'timeline',
  'summary',
];

function renderFormattedMessage(content: string, allowedSpeakers: string[], isStreaming = false) {
  const displayContent = isStreaming
    ? sanitizeStreamingDialoguePreview(content, allowedSpeakers)
    : sanitizeDialogueOnly(content, allowedSpeakers);

  const paragraphs = displayContent
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5">
      {paragraphs.map((p, idx) => {
        const speakerMatch = p.match(/^([A-Za-z][A-Za-z\s—.'-]{0,36}):\s*(.+)$/);
        if (speakerMatch) {
          return (
            <p
              key={idx}
              className="text-[17px] sm:text-[18px] leading-[1.55] text-[#F5EFFC] break-words"
            >
              <span className="font-semibold text-[#F0ABFC]">{speakerMatch[1]}:</span>{' '}
              <span>{speakerMatch[2]}</span>
            </p>
          );
        }
        return (
          <p
            key={idx}
            className="text-[17px] sm:text-[18px] leading-[1.55] text-[#F5EFFC] break-words"
          >
            {p}
          </p>
        );
      })}
    </div>
  );
}

export function ChatView({
  conversation,
  participants,
  story,
  messages,
  memories,
  soundtracks,
  profile,
  preferences,
  isAdmin = false,
  onBack,
  onPersistMessage,
  onUpdateMessageContent,
  onToggleMessageFavourite,
  onDeleteMessage,
  onUpdateConversation,
  onResetStory,
  onSaveMemory,
  onDeleteMemory,
  onUpdatePreferences,
  onUnlockEnding,
}: ChatViewProps) {
  const lead = participants[0];
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>(messages);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([
    'Hey! Kya kar rahe ho?',
    'Tell me what is on your mind right now.',
    'You always know how to make me smile.',
  ]);

  // Inline message editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  // Side drawers
  const [sidePanel, setSidePanel] = useState<'none' | 'memory' | 'settings' | 'info'>('none');

  // Memory manual create/edit
  const [memTitle, setMemTitle] = useState('');
  const [memContent, setMemContent] = useState('');
  const [memCategory, setMemCategory] = useState<MemoryCategory>('event');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);

  // Story chapter & target ending
  const [targetEnding, setTargetEnding] = useState<StoryEndingType | ''>(
    (conversation.endingReached as StoryEndingType) || '',
  );

  // Audio transcription state (Live Mic + Upload via Gemini 3.5 Transcribe)
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Ambient soundtrack
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const postTurnAbortRef = useRef<AbortController | null>(null);
  const inFlightLockRef = useRef(false);
  const deletedIdsRef = useRef<Set<string>>(new Set());
  const latestConvRef = useRef(conversation);
  latestConvRef.current = conversation;

  const activeConvIdRef = useRef(conversation.id);

  useEffect(() => {
    if (activeConvIdRef.current !== conversation.id) {
      activeConvIdRef.current = conversation.id;
      streamAbortRef.current?.abort();
      postTurnAbortRef.current?.abort();
      inFlightLockRef.current = false;
      deletedIdsRef.current.clear();
      setLocalMessages(messages);
      setStreamError(null);
      return;
    }
    if (!streamAbortRef.current && !inFlightLockRef.current) {
      setLocalMessages((prev) => {
        const filteredProps = messages.filter((m) => !deletedIdsRef.current.has(m.id));
        if (filteredProps.length === 0 && prev.length > 0) return filteredProps;
        // Keep optimistic messages that haven't finished persisting yet
        const propIds = new Set(filteredProps.map((m) => m.id));
        const pendingLocal = prev.filter(
          (m) => !propIds.has(m.id) && !deletedIdsRef.current.has(m.id) && Boolean(m.content?.trim()),
        );
        return pendingLocal.length > 0 ? [...filteredProps, ...pendingLocal] : filteredProps;
      });
    }
  }, [conversation.id, messages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' });
  }, [localMessages.length, streaming]);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      postTurnAbortRef.current?.abort();
      soundtrackSynth.stop();
    };
  }, []);

  const relevantMemories = filterCharacterMemories(memories, conversation);

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  const runPostTurnSync = async (params: {
    charName: string;
    userText: string;
    assistantText: string;
    lang: string;
    includeMemory: boolean;
  }) => {
    // Skip redundant low-value background call for trivial acks when memory extraction isn't needed
    if (!params.includeMemory && params.userText.trim().length < 4) {
      return;
    }

    postTurnAbortRef.current?.abort();
    const controller = new AbortController();
    postTurnAbortRef.current = controller;

    try {
      const convSnapshot = latestConvRef.current;
      const res = await fetch('/api/chat/post-turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: convSnapshot.id,
          characterName: params.charName,
          userMessage: params.userText,
          lastAssistantMessage: params.assistantText,
          language: params.lang,
          includeMemory: params.includeMemory,
          currentRelationshipScore: convSnapshot.relationshipScore,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        suggestions?: string[];
        memory?: {
          shouldSave?: boolean;
          category?: string;
          title?: string;
          content?: string;
          importance?: number;
          relationshipDelta?: number;
        };
      };

      if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
        setSuggestions(data.suggestions.slice(0, 3));
      }

      const mem = data.memory;
      if (!mem) return;

      const delta = Number(mem.relationshipDelta || 0);
      if (delta !== 0) {
        const nextScore = Math.max(0, Math.min(100, latestConvRef.current.relationshipScore + delta));
        void onUpdateConversation({
          relationshipScore: nextScore,
          relationshipStatus: computeRelationshipStatus(nextScore),
        });
      }

      if (params.includeMemory && mem.shouldSave && mem.title && mem.content) {
        const validCat = MEMORY_CATEGORIES.includes(mem.category as MemoryCategory)
          ? (mem.category as MemoryCategory)
          : 'event';
        void onSaveMemory({
          id: safeId('mem'),
          userId: profile.uid,
          characterId: conversation.characterId,
          conversationId: conversation.id,
          category: validCat,
          title: mem.title.slice(0, 120),
          content: mem.content.slice(0, 800),
          importance: Math.max(1, Math.min(5, Number(mem.importance) || 3)),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Optional background enhancement; safely ignored on abort or rate limit
    }
  };

  const runAssistantReply = async (
    historyMsgs: ChatMessage[],
    userText: string,
    detectedLang: Exclude<SupportedLanguage, 'auto'>,
  ) => {
    if (inFlightLockRef.current) return;
    inFlightLockRef.current = true;

    // Cancel any older background post-turn call so active reply has full priority
    postTurnAbortRef.current?.abort();
    streamAbortRef.current?.abort();

    const controller = new AbortController();
    streamAbortRef.current = controller;

    setStreaming(true);
    setStreamError(null);

    const assistantId = safeId('msg');
    const requestId = safeId('req');
    const placeholder: ChatMessage = {
      id: assistantId,
      conversationId: conversation.id,
      userId: profile.uid,
      role: 'assistant',
      speakerName: lead?.name || conversation.characterName,
      content: '',
      isEdited: false,
      isFavourite: false,
      createdAt: new Date().toISOString(),
    };

    setLocalMessages([...historyMsgs, placeholder]);

    const pickedMemories = selectRelevantMemories(relevantMemories, userText, 6);
    const systemInstruction = buildCharacterSystemPrompt({
      characters: participants,
      userName: profile.displayName || 'You',
      userImaginePersona: profile.imaginePersonaTitle
        ? `${profile.imaginePersonaTitle} — ${profile.imagineScene}`
        : undefined,
      memories: pickedMemories,
      relationshipStatus: conversation.relationshipStatus,
      currentChapter: conversation.currentChapter,
      language: preferences.preferredLanguage,
      detectedLanguage: detectedLang,
      narrativeLength: preferences.narrativeLength,
      adultModeEnabled: preferences.adultModeEnabled && preferences.adultConsentConfirmed,
      contentBoundaries: preferences.contentBoundaries,
      storyTitle: story?.title,
      storySetting: story?.setting || lead?.storySetting,
      targetEnding: targetEnding || undefined,
    });

    // Exclude trailing duplicate user turn if already present in historyMsgs
    const priorTurns =
      historyMsgs.length > 0 &&
      historyMsgs[historyMsgs.length - 1].role === 'user' &&
      historyMsgs[historyMsgs.length - 1].content.trim() === userText.trim()
        ? historyMsgs.slice(0, -1)
        : historyMsgs;

    const historyPayload = priorTurns.slice(-12).map((m) => ({
      role: m.role === 'user' ? ('user' as const) : ('model' as const),
      text: m.content,
    }));

    let assembled = '';
    let abortedByUser = false;

    const executeStreamAttempt = async (): Promise<string> => {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId: conversation.id,
          requestId,
          systemInstruction,
          history: historyPayload,
          message: userText,
        }),
      });

      if (!res.ok || !res.body) {
        const errObj = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          adminDetail?: string;
        };
        throw new ChatApiError(
          errObj.error || `HTTP ${res.status} error from AI service.`,
          errObj.code,
          errObj.adminDetail,
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let localAssembled = '';
      let lastPaint = 0;

      const flushToUi = (force = false) => {
        const now = performance.now();
        if (!force && now - lastPaint < 28) return;
        lastPaint = now;
        const snapshot = localAssembled;
        setLocalMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: snapshot } : m)),
        );
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { events, remainder } = parseSseBuffer(buffer);
        buffer = remainder;
        for (const payload of events) {
          if (payload.error) {
            throw new ChatApiError(payload.error, payload.code, payload.adminDetail);
          }
          if (payload.chunk) {
            localAssembled += payload.chunk;
            assembled = localAssembled;
            flushToUi(false);
          }
        }
      }

      // Process any final buffered frame
      if (buffer.trim()) {
        const { events } = parseSseBuffer(`${buffer}\n\n`);
        for (const payload of events) {
          if (payload.error) {
            throw new ChatApiError(payload.error, payload.code, payload.adminDetail);
          }
          if (payload.chunk) {
            localAssembled += payload.chunk;
            assembled = localAssembled;
          }
        }
      }

      flushToUi(true);
      return localAssembled.trim();
    };

    try {
      let finalText = '';
      // Client retries ONLY once on pure browser network drops before any chunks arrive;
      // server-side manager handles Gemini 429/503 retries cleanly without amplifying load.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          finalText = await executeStreamAttempt();
          break;
        } catch (attemptErr) {
          if (controller.signal.aborted) {
            abortedByUser = true;
            break;
          }
          if (attempt === 0 && !assembled && isClientTransportDrop(attemptErr)) {
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          throw attemptErr;
        }
      }

      const allowedSpeakers = participants.map((p) => p.name.replace(/\s*—.*$/, '').trim());

      if (abortedByUser) {
        const partial = sanitizeDialogueOnly(assembled.trim(), allowedSpeakers);
        if (partial) {
          const partialMsg: ChatMessage = { ...placeholder, content: partial };
          setLocalMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? partialMsg : m)),
          );
          void onPersistMessage(partialMsg);
        } else {
          setLocalMessages(historyMsgs);
        }
        return;
      }

      const cleanedFinalText = sanitizeDialogueOnly(finalText, allowedSpeakers);
      if (!cleanedFinalText) {
        throw new ChatApiError('No response received. Please try again.', 'EMPTY_RESPONSE');
      }

      // Unlock composer immediately so the user can keep chatting with zero lag
      inFlightLockRef.current = false;
      setStreaming(false);

      const finalMsg: ChatMessage = { ...placeholder, content: cleanedFinalText };
      setLocalMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? finalMsg : m)),
      );
      const nextCount = historyMsgs.length + 1;
      const nextChapter = computeNextChapter(
        conversation.currentChapter,
        story?.chapters.length || 10,
        nextCount,
      );

      // Persist message & conversation metadata in parallel without blocking the UI
      void Promise.allSettled([
        onPersistMessage(finalMsg),
        onUpdateConversation({
          lastMessagePreview: cleanedFinalText.slice(0, 160),
          messageCount: nextCount,
          currentChapter: nextChapter,
          language: detectedLang,
          endingReached: targetEnding || conversation.endingReached,
        }),
        ...(targetEnding ? [onUnlockEnding(targetEnding)] : []),
      ]);

      // Single combined background post-turn call for suggestions + periodic memory
      void runPostTurnSync({
        charName: lead?.name || conversation.characterName,
        userText,
        assistantText: cleanedFinalText,
        lang: detectedLang,
        includeMemory: shouldTriggerPostTurnMemory(historyMsgs),
      });
    } catch (err) {
      if (controller.signal.aborted) {
        const partial = sanitizeDialogueOnly(
          assembled.trim(),
          participants.map((p) => p.name.replace(/\s*—.*$/, '').trim()),
        );
        if (partial) {
          const partialMsg: ChatMessage = { ...placeholder, content: partial };
          setLocalMessages([...historyMsgs, partialMsg]);
          void onPersistMessage(partialMsg);
        } else {
          setLocalMessages(historyMsgs);
        }
      } else {
        const apiErr = err as ChatApiError;
        setStreamError(
          formatClientApiError(err, {
            isAdmin,
            code: apiErr?.code,
            adminDetail: apiErr?.adminDetail,
          }),
        );
        // Preserve user messages cleanly while removing empty assistant placeholder
        setLocalMessages(historyMsgs);
      }
    } finally {
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      inFlightLockRef.current = false;
      setStreaming(false);
    }
  };

  const handleSend = async (e?: FormEvent, overrideText?: string) => {
    e?.preventDefault();
    const text = (overrideText ?? input).trim();
    if (!text || streaming || inFlightLockRef.current) return;

    const detected =
      preferences.preferredLanguage === 'auto'
        ? detectLanguage(text)
        : preferences.preferredLanguage;

    const userMsg: ChatMessage = {
      id: safeId('msg'),
      conversationId: conversation.id,
      userId: profile.uid,
      role: 'user',
      speakerName: profile.displayName || 'You',
      content: text,
      isEdited: false,
      isFavourite: false,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...localMessages, userMsg];
    setLocalMessages(nextHistory);
    setInput('');

    // Fire Firestore persistence in parallel so Gemini streaming begins at millisecond 0
    void onPersistMessage(userMsg).catch((err) => {
      console.error('Background user message save failed:', err);
    });
    await runAssistantReply(nextHistory, text, detected);
  };

  const handleRegenerate = async () => {
    if (streaming || inFlightLockRef.current) return;
    const lastUserIdx = [...localMessages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = localMessages.length - 1 - lastUserIdx;
    const lastUserMsg = localMessages[actualUserIdx];
    const lastMsg = localMessages[localMessages.length - 1];

    const trimmed =
      lastMsg.role === 'assistant' ? localMessages.slice(0, -1) : [...localMessages];
    if (lastMsg.role === 'assistant') {
      deletedIdsRef.current.add(lastMsg.id);
      void onDeleteMessage(lastMsg.id).catch(() => {});
    }
    const detected =
      preferences.preferredLanguage === 'auto'
        ? detectLanguage(lastUserMsg.content)
        : preferences.preferredLanguage;
    await runAssistantReply(trimmed, lastUserMsg.content, detected);
  };

  // --- Audio Transcription (Live Mic & File Upload via Gemini 3.5 Transcribe) ---
  const sendAudioForTranscription = async (blob: Blob, mimeType: string) => {
    setTranscribing(true);
    setAudioNotice(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          resolve(dataUrl.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Could not read audio data.'));
        reader.readAsDataURL(blob);
      });

      const res = await fetch('/api/audio/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType,
          languageHint: preferences.preferredLanguage,
        }),
      });
      const data = (await res.json()) as {
        transcript?: string;
        error?: string;
        code?: string;
        adminDetail?: string;
      };
      if (!res.ok) {
        throw new ChatApiError(data.error || 'Audio transcription failed.', data.code, data.adminDetail);
      }
      if (data.transcript) {
        setInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript || ''));
        setAudioNotice('Transcribed with Gemini 3.5 Transcribe');
      } else {
        setAudioNotice('No speech detected in audio.');
      }
    } catch (err) {
      const apiErr = err as ChatApiError;
      setAudioNotice(
        formatClientApiError(err, {
          isAdmin,
          code: apiErr?.code,
          adminDetail: apiErr?.adminDetail,
        }),
      );
    } finally {
      setTranscribing(false);
    }
  };

  const toggleLiveMic = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setAudioNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size > 0) {
          void sendAudioForTranscription(blob, mimeType);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setAudioNotice('Microphone permission unavailable—you can upload an audio recording instead.');
    }
  };

  const handleAudioFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setAudioNotice('Please upload an audio clip smaller than 10 MB.');
      return;
    }
    void sendAudioForTranscription(file, file.type || 'audio/mp3');
    e.target.value = '';
  };

  const handleSaveManualMemory = async (e: FormEvent) => {
    e.preventDefault();
    if (!memTitle.trim() || !memContent.trim()) return;
    await onSaveMemory(
      {
        id: editingMemId || safeId('mem'),
        userId: profile.uid,
        characterId: conversation.characterId,
        conversationId: conversation.id,
        category: memCategory,
        title: memTitle.trim().slice(0, 120),
        content: memContent.trim().slice(0, 800),
        importance: 4,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      Boolean(editingMemId),
    );
    setMemTitle('');
    setMemContent('');
    setEditingMemId(null);
  };

  const handleToggleAmbientTrack = (track: Soundtrack) => {
    if (playingTrackId === track.id) {
      soundtrackSynth.stop();
      setPlayingTrackId(null);
    } else {
      setPlayingTrackId(track.id);
      soundtrackSynth.play(track, () => setPlayingTrackId(null));
    }
  };

  return (
    <div
      data-testid="chat-root"
      className="flex-1 min-h-0 w-full flex flex-col rounded-none sm:rounded-3xl bg-[#110F19] border-t border-b-0 sm:border border-white/[0.08] overflow-hidden"
    >
      {/* Top Chat Header */}
      <header className="px-3.5 sm:px-6 py-2.5 sm:py-3.5 border-b border-white/[0.08] bg-[#14111E] flex items-center justify-between gap-2.5 sm:gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            aria-label="Back to previous screen"
            onClick={onBack}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-white flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSidePanel(sidePanel === 'info' ? 'none' : 'info')}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            <CharacterPortrait
              characterId={lead?.id}
              name={lead?.name || conversation.characterName}
              category={lead?.category}
              image={lead?.profileImage}
              imagineStyle={lead?.imagineStyle || 'velvet_noir'}
              size="sm"
              className="w-11 h-11 rounded-xl shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg font-semibold text-white truncate group-hover:text-fuchsia-300 transition-colors">
                {story ? story.title : lead?.name || conversation.characterName}
              </h1>
              <p className="text-[11px] text-[#B8A7CE] truncate tabular-nums">
                Chapter {conversation.currentChapter} · {conversation.relationshipStatus} ({conversation.relationshipScore}%) ·{' '}
                {relevantMemories.length} {relevantMemories.length === 1 ? 'memory' : 'memories'}
              </p>
            </div>
          </button>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label="Open long-term memories"
            onClick={() => setSidePanel(sidePanel === 'memory' ? 'none' : 'memory')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
              sidePanel === 'memory'
                ? 'bg-fuchsia-600 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.11] text-[#E6DCF2]'
            }`}
          >
            <Brain className="w-4 h-4" />
            <span className="hidden sm:inline">Memories</span>
          </button>

          <button
            type="button"
            aria-label="Open story & character settings"
            onClick={() => setSidePanel(sidePanel === 'settings' ? 'none' : 'settings')}
            className={`min-h-[42px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
              sidePanel === 'settings'
                ? 'bg-fuchsia-600 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.11] text-[#E6DCF2]'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Story Controls</span>
          </button>
        </div>
      </header>

      {/* Multi-Character Cast Bar (if multi-character story) */}
      {participants.length > 1 && (
        <div className="px-4 sm:px-6 py-2 bg-[#161322] border-b border-white/[0.06] flex items-center gap-3 overflow-x-auto no-scrollbar text-xs text-[#C8BCD8] shrink-0">
          <span className="text-[#9E92B2] shrink-0">In Chat:</span>
          {participants.map((p, i) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <CharacterPortrait
                characterId={p.id}
                name={p.name}
                category={p.category}
                image={p.profileImage}
                imagineStyle={p.imagineStyle}
                size="sm"
                className="w-6 h-6 rounded-md shrink-0"
              />
              <span className="text-white font-medium">{p.name}</span>
              <span className="text-[#8D829E]">({p.title.replace(/^Your\s+/i, '')})</span>
              {i < participants.length - 1 ? <span className="ml-2 text-[#5E5470]">·</span> : null}
            </span>
          ))}
        </div>
      )}

      {/* Main Chat Body + Optional Side Panel */}
      <div className="relative flex-1 flex min-h-0 overflow-hidden">
        {/* Conversation Feed */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <div
            data-testid="chat-scroll-area"
            className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-3 sm:py-4 space-y-3.5"
          >
            {localMessages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLastAssistant = !isUser && idx === localMessages.length - 1;
              const timeStr = new Date(msg.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    data-testid="chat-bubble"
                    className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 text-[17px] sm:text-[18px] leading-[1.55] ${
                      isUser
                        ? 'bg-gradient-to-r from-fuchsia-600/90 via-purple-600/90 to-rose-500/85 text-white shadow-md shadow-fuchsia-950/25'
                        : 'bg-[#191625] border border-white/[0.08] text-[#F2EBF9]'
                    }`}
                  >
                    {editingId === msg.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full rounded-xl bg-black/40 border border-white/20 p-2.5 text-[17px] leading-[1.55] text-white"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-3 py-1 rounded-lg bg-white/10 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const cleaned = editingText.trim();
                              if (!cleaned) return;
                              await onUpdateMessageContent(msg.id, cleaned);
                              setLocalMessages((prev) =>
                                prev.map((m) =>
                                  m.id === msg.id ? { ...m, content: cleaned, isEdited: true } : m,
                                ),
                              );
                              setEditingId(null);
                            }}
                            className="px-3 py-1 rounded-lg bg-white text-black text-xs font-semibold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : isUser ? (
                      <p className="text-[17px] sm:text-[18px] leading-[1.55] whitespace-pre-line break-words">
                        {msg.content}
                      </p>
                    ) : msg.content ? (
                      renderFormattedMessage(
                        msg.content,
                        participants.map((p) => p.name.replace(/\s*—.*$/, '').trim()),
                        streaming && isLastAssistant,
                      )
                    ) : (
                      <div className="flex items-center gap-2 text-sm text-[#C8BCD8]">
                        <span className="inline-flex gap-1" aria-hidden="true">
                          <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-bounce [animation-delay:-0.2s]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-bounce [animation-delay:-0.1s]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-bounce" />
                        </span>
                        <span>{lead?.name || 'Character'} is replying...</span>
                      </div>
                    )}
                  </div>

                  {/* Message Footer: Timestamp & Actions */}
                  <div className="mt-1.5 px-1 flex items-center gap-3 text-[11px] text-[#8D829E]">
                    <span className="font-mono tabular-nums">{timeStr}</span>
                    {msg.isEdited && <span>Edited</span>}

                    <button
                      type="button"
                      aria-label={msg.isFavourite ? 'Remove message from favourites' : 'Favourite message'}
                      onClick={() => {
                        setLocalMessages((prev) =>
                          prev.map((m) =>
                            m.id === msg.id ? { ...m, isFavourite: !m.isFavourite } : m,
                          ),
                        );
                        void onToggleMessageFavourite(msg).catch(() => {});
                      }}
                      className="hover:text-rose-400 transition-colors"
                    >
                      <Heart
                        className={`w-3.5 h-3.5 ${
                          msg.isFavourite ? 'fill-rose-500 text-rose-500' : ''
                        }`}
                      />
                    </button>

                    {isUser && (
                      <button
                        type="button"
                        aria-label="Edit message"
                        onClick={() => {
                          setEditingId(msg.id);
                          setEditingText(msg.content);
                        }}
                        className="hover:text-white transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isLastAssistant && !streaming && (
                      <button
                        type="button"
                        aria-label="Regenerate response"
                        onClick={() => void handleRegenerate()}
                        className="hover:text-white transition-colors flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate</span>
                      </button>
                    )}

                    {idx > 0 && !streaming && (
                      <button
                        type="button"
                        aria-label="Delete message"
                        onClick={() => {
                          deletedIdsRef.current.add(msg.id);
                          setLocalMessages((prev) => prev.filter((m) => m.id !== msg.id));
                          void onDeleteMessage(msg.id).catch(() => {});
                        }}
                        className="hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {streamError && (
              <div
                role="alert"
                data-testid="chat-error-banner"
                className="rounded-2xl bg-rose-950/60 border border-rose-500/35 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3"
              >
                <span>{streamError}</span>
                <button
                  type="button"
                  data-testid="chat-retry-button"
                  onClick={() => void handleRegenerate()}
                  className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Suggested Replies (directly above message input) */}
          <div
            data-testid="chat-suggestions-bar"
            className="shrink-0 px-3 sm:px-6 py-2 border-t border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar bg-[#13101D]"
          >
            {suggestions.map((sug, i) => (
              <button
                key={`${sug}-${i}`}
                type="button"
                disabled={streaming}
                onClick={() => void handleSend(undefined, sug)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-sm text-[#E7DDF2] whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
              >
                {sug}
              </button>
            ))}
          </div>

          {/* Audio Transcribe Notice */}
          {(recording || transcribing || audioNotice) && (
            <div className="shrink-0 px-3.5 sm:px-6 py-2 bg-[#191529] text-sm text-[#E3C8F2] flex items-center justify-between">
              <span>
                {recording
                  ? 'Listening via microphone... Click Stop to transcribe with Gemini 3.5 Transcribe.'
                  : transcribing
                    ? 'Transcribing audio with Gemini 3.5 Transcribe...'
                    : audioNotice}
              </span>
              {audioNotice && !recording && !transcribing && (
                <button type="button" onClick={() => setAudioNotice(null)} className="text-white/70 hover:text-white">
                  Dismiss
                </button>
              )}
            </div>
          )}

          {/* Message Input Bar + Live Mic + Audio Upload */}
          <form
            data-testid="chat-input-form"
            onSubmit={(e) => void handleSend(e)}
            className="px-3 py-2.5 sm:p-3.5 border-t border-white/[0.08] bg-[#14111E] flex items-center gap-2 shrink-0"
          >
            <button
              type="button"
              onClick={() => void toggleLiveMic()}
              disabled={transcribing}
              aria-label={recording ? 'Stop microphone recording' : 'Record voice message to transcribe'}
              className={`min-h-[48px] min-w-[44px] sm:min-w-[48px] rounded-xl flex items-center justify-center transition-colors shrink-0 ${
                recording
                  ? 'bg-rose-600 text-white'
                  : 'bg-white/[0.06] hover:bg-white/[0.12] text-[#DFD5EA]'
              }`}
            >
              {recording ? <Square className="w-4 h-4" /> : <Mic className="w-5 h-5" />}
            </button>

            <label
              htmlFor="chat-audio-upload"
              aria-label="Upload audio recording to transcribe"
              title="Upload audio file for Gemini 3.5 Transcribe"
              className="min-h-[48px] min-w-[44px] sm:min-w-[48px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-[#DFD5EA] flex items-center justify-center cursor-pointer shrink-0"
            >
              <Upload className="w-5 h-5" />
              <input
                id="chat-audio-upload"
                type="file"
                accept="audio/*"
                onChange={handleAudioFileUpload}
                className="sr-only"
              />
            </label>

            <label htmlFor="chat-message-input" className="sr-only">
              Write your spoken message
            </label>
            <input
              id="chat-message-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Say something in English, Hindi, Marathi, or Hinglish..."
              className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-[#0B0912] border border-white/12 px-4 text-[16px] sm:text-[17px] text-white placeholder:text-[#7D7291] focus:outline-none focus:border-fuchsia-500/60"
            />

            {streaming ? (
              <button
                type="button"
                onClick={handleStopStreaming}
                aria-label="Stop response"
                className="min-h-[48px] px-4 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-sm font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Square className="w-4 h-4 fill-current" />
                <span className="hidden sm:inline">Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || streaming}
                aria-label="Send message"
                className="min-h-[48px] px-4 sm:px-5 rounded-xl bg-gradient-to-r from-fuchsia-600 via-purple-600 to-rose-500 text-white text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50 shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            )}
          </form>
        </div>

        {/* Contextual Side Panel: Memories / Story Controls / Character Info */}
        {sidePanel !== 'none' && (
          <aside className="w-full sm:w-80 lg:w-96 border-l border-white/[0.08] bg-[#13111C] flex flex-col overflow-hidden shrink-0 absolute inset-0 sm:static z-30">
            <div className="p-4 border-b border-white/[0.08] flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                {sidePanel === 'memory'
                  ? 'Long-Term Memories'
                  : sidePanel === 'settings'
                    ? 'Story & Chat Settings'
                    : `${lead?.name || conversation.characterName} Details`}
              </h2>
              <button
                type="button"
                aria-label="Close side panel"
                onClick={() => setSidePanel('none')}
                className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-white/10 text-[#C6BCD4] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5 text-sm">
              {sidePanel === 'memory' && (
                <>
                  <p className="text-xs text-[#A99FB8] leading-relaxed">
                    Relevant memories are automatically retrieved before every reply so{' '}
                    {lead?.name || 'she'} remembers your promises, arguments, and milestones.
                  </p>

                  {/* Add / Edit Memory Form */}
                  <form onSubmit={(e) => void handleSaveManualMemory(e)} className="space-y-2.5 p-3.5 rounded-2xl bg-[#191625] border border-white/[0.07]">
                    <p className="text-xs font-semibold text-[#E6D5F4]">
                      {editingMemId ? 'Edit Saved Memory' : 'Add Important Memory'}
                    </p>
                    <input
                      type="text"
                      value={memTitle}
                      onChange={(e) => setMemTitle(e.target.value)}
                      placeholder="Memory title (e.g. First Monsoon Promise)"
                      className="w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white"
                    />
                    <select
                      value={memCategory}
                      onChange={(e) => setMemCategory(e.target.value as MemoryCategory)}
                      className="w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white"
                    >
                      {MEMORY_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat.replace('_', ' ')}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={memContent}
                      onChange={(e) => setMemContent(e.target.value)}
                      placeholder="What should she always remember?"
                      className="w-full rounded-xl bg-[#0D0B14] border border-white/10 p-2.5 text-xs text-white"
                    />
                    <div className="flex justify-end gap-2">
                      {editingMemId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMemId(null);
                            setMemTitle('');
                            setMemContent('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white"
                        >
                          Cancel
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-fuchsia-600 to-rose-500 text-xs font-semibold text-white flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{editingMemId ? 'Update' : 'Save Memory'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Memories List */}
                  <div className="space-y-2.5">
                    {relevantMemories.length === 0 ? (
                      <p className="text-xs text-[#8D829E]">No memories saved yet for this story.</p>
                    ) : (
                      relevantMemories.map((mem) => (
                        <div
                          key={mem.id}
                          className="rounded-2xl bg-[#191625] border border-white/[0.06] p-3 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-[10px] text-[#D8B4FE] capitalize">
                                {mem.category.replace('_', ' ')}
                              </p>
                              <p className="text-xs font-semibold text-white">{mem.title}</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Edit memory ${mem.title}`}
                                onClick={() => {
                                  setEditingMemId(mem.id);
                                  setMemTitle(mem.title);
                                  setMemContent(mem.content);
                                  setMemCategory(mem.category);
                                }}
                                className="p-1.5 rounded-lg hover:bg-white/10 text-[#C6BCD4]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete memory ${mem.title}`}
                                onClick={() => void onDeleteMemory(mem.id)}
                                className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-[#B6AAC6] leading-relaxed">{mem.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}

              {sidePanel === 'settings' && (
                <>
                  {/* Chapter & Story Ending Steer */}
                  <div className="space-y-3 p-3.5 rounded-2xl bg-[#191625] border border-white/[0.07]">
                    <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-fuchsia-400" />
                      <span>Chapter &amp; Ending Direction</span>
                    </p>
                    <div className="space-y-1.5">
                      <label htmlFor="chat-chapter-select" className="block text-[11px] text-[#A99FB8]">
                        Current Chapter (Replay any chapter)
                      </label>
                      <select
                        id="chat-chapter-select"
                        value={conversation.currentChapter}
                        onChange={(e) =>
                          void onUpdateConversation({ currentChapter: Number(e.target.value) })
                        }
                        className="w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white"
                      >
                        {(story?.chapters || [
                          { number: 1, title: 'First Spark' },
                          { number: 2, title: 'Growing Closer' },
                          { number: 3, title: 'Turning Point' },
                          { number: 4, title: 'Climax & Ending' },
                        ]).map((ch) => (
                          <option key={ch.number} value={ch.number}>
                            Chapter {ch.number} — {ch.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label htmlFor="chat-ending-select" className="block text-[11px] text-[#A99FB8]">
                        Guide Toward Ending (Optional)
                      </label>
                      <select
                        id="chat-ending-select"
                        value={targetEnding}
                        onChange={(e) => setTargetEnding(e.target.value as StoryEndingType | '')}
                        className="w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white"
                      >
                        <option value="">Open Dynamic Storyline (No fixed ending)</option>
                        {ALL_STORY_ENDINGS.map((end) => (
                          <option key={end.type} value={end.type}>
                            {end.type}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Language & Adult 18+ Mode */}
                  <div className="space-y-3 p-3.5 rounded-2xl bg-[#191625] border border-white/[0.07]">
                    <label htmlFor="chat-lang-select" className="block text-xs font-semibold text-white">
                      Language Mode
                    </label>
                    <select
                      id="chat-lang-select"
                      value={preferences.preferredLanguage}
                      onChange={(e) =>
                        void onUpdatePreferences({
                          ...preferences,
                          preferredLanguage: e.target.value as SupportedLanguage,
                        })
                      }
                      className="w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white"
                    >
                      <option value="auto">Auto-Detect (English / Hindi / Marathi / Hinglish)</option>
                      <option value="English">English</option>
                      <option value="Hindi">Hindi</option>
                      <option value="Marathi">Marathi</option>
                      <option value="Hinglish">Hinglish</option>
                    </select>

                    <label className="flex items-start gap-2.5 pt-2 cursor-pointer text-xs text-[#DFD5EA]">
                      <input
                        type="checkbox"
                        checked={preferences.adultModeEnabled && preferences.adultConsentConfirmed}
                        onChange={(e) =>
                          void onUpdatePreferences({
                            ...preferences,
                            adultConsentConfirmed: e.target.checked
                              ? true
                              : preferences.adultConsentConfirmed,
                            adultModeEnabled: e.target.checked,
                          })
                        }
                        className="mt-0.5 accent-rose-500"
                      />
                      <span>
                        18+ Consensual Adult Romance Mode (I verify I am 18+ and consent to mature storytelling)
                      </span>
                    </label>
                  </div>

                  {/* Ambient Soundtrack Picker */}
                  <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#191625] border border-white/[0.07]">
                    <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Music className="w-4 h-4 text-rose-400" />
                      <span>Background Soundtrack</span>
                    </p>
                    {soundtracks.length === 0 ? (
                      <p className="text-xs text-[#A99FB8]">
                        Compose custom soundtracks in Stories → AI Music Studio to play them during scenes.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {soundtracks.slice(0, 5).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleToggleAmbientTrack(t)}
                            className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between ${
                              playingTrackId === t.id
                                ? 'bg-fuchsia-600/30 border border-fuchsia-500/40 text-white'
                                : 'bg-white/[0.04] hover:bg-white/[0.09] text-[#D8CEE5]'
                            }`}
                          >
                            <span className="truncate">{t.title}</span>
                            <span className="text-[11px] shrink-0 ml-2">
                              {playingTrackId === t.id ? 'Stop' : 'Play'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Reset Story */}
                  <button
                    type="button"
                    onClick={() => void onResetStory(1)}
                    className="w-full min-h-[44px] rounded-xl bg-rose-950/60 border border-rose-500/35 hover:bg-rose-950 text-xs font-semibold text-rose-200 flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Reset Story to Chapter 1</span>
                  </button>
                </>
              )}

              {sidePanel === 'info' && lead && (
                <div className="space-y-4">
                  <CharacterPortrait
                    characterId={lead.id}
                    name={lead.name}
                    image={lead.profileImage}
                    category={lead.category}
                    imagineStyle={lead.imagineStyle}
                    className="w-full aspect-square rounded-2xl"
                  />
                  <div>
                    <p className="text-xs text-[#D8B4FE]">Female · Age {lead.age}</p>
                    <h3 className="font-display text-2xl font-semibold text-white">{lead.name}</h3>
                    <p className="text-xs text-[#A99FB8]">{lead.relationshipType}</p>
                  </div>
                  <div className="space-y-2 text-xs text-[#D4C9E2] leading-relaxed">
                    <p>
                      <strong className="text-white">Personality:</strong> {lead.personality}
                    </p>
                    <p>
                      <strong className="text-white">Background:</strong> {lead.background}
                    </p>
                    <p>
                      <strong className="text-white">Speaking Style:</strong> {lead.speakingStyle}
                    </p>
                    <p>
                      <strong className="text-white">Interests:</strong> {lead.interests.join(' · ')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
