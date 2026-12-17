import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, Sparkles, Square, X } from 'lucide-react';
import type { Character, SupportedLanguage } from '../types/story';
import { isClientTransportDrop, parseSseBuffer } from '../utils/chatTransport';
import { formatClientApiError } from '../utils/geminiResilience';

class BotApiError extends Error {
  code?: string;
  adminDetail?: string;

  constructor(message: string, code?: string, adminDetail?: string) {
    super(message);
    this.code = code;
    this.adminDetail = adminDetail;
  }
}

interface GeminiChatbotDrawerProps {
  open: boolean;
  onClose: () => void;
  characters: Character[];
  preferredLanguage: SupportedLanguage;
  isAdmin?: boolean;
  onStartCharacterChat: (character: Character) => void;
}

interface BotMsg {
  id: string;
  role: 'user' | 'model';
  text: string;
}

export function GeminiChatbotDrawer({
  open,
  onClose,
  characters,
  preferredLanguage,
  isAdmin = false,
  onStartCharacterChat,
}: GeminiChatbotDrawerProps) {
  const [messages, setMessages] = useState<BotMsg[]>([
    {
      id: 'welcome',
      role: 'model',
      text: 'Hello! I am your Gemini Companion on AI STORY. Ask me to recommend any of our 60+ female characters, brainstorm a romantic or Hinglish comedy plot twist, write a custom character bio, or chat freely in English, Hindi, Marathi, or Hinglish!',
    },
  ]);
  const [input, setInput] = useState('');
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [streaming, setStreaming] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lockRef = useRef(false);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const selectedChar = characters.find((c) => c.id === selectedCharId);

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const runBotReply = async (historySnapshot: BotMsg[], userText: string) => {
    if (lockRef.current) return;
    lockRef.current = true;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const botId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const requestId = `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const priorTurns =
      historySnapshot.length > 0 &&
      historySnapshot[historySnapshot.length - 1].role === 'user' &&
      historySnapshot[historySnapshot.length - 1].text.trim() === userText.trim()
        ? historySnapshot.slice(0, -1)
        : historySnapshot;

    const priorHistory = priorTurns.slice(-10).map((m) => ({ role: m.role, text: m.text }));
    setMessages([...historySnapshot, { id: botId, role: 'model', text: '' }]);
    setStreaming(true);
    setErrorText(null);

    let assembled = '';

    const runAttempt = async (): Promise<void> => {
      const res = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          requestId,
          history: priorHistory,
          message: userText,
          language: preferredLanguage,
          activeCharacterContext: selectedChar
            ? `${selectedChar.name} (${selectedChar.title}, ${selectedChar.category}, personality: ${selectedChar.personality})`
            : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          adminDetail?: string;
        };
        throw new BotApiError(
          errData.error || `HTTP ${res.status} error from Gemini Chatbot.`,
          errData.code,
          errData.adminDetail,
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let lastPaint = 0;

      const flush = (force = false) => {
        const now = performance.now();
        if (!force && now - lastPaint < 28) return;
        lastPaint = now;
        const snap = assembled;
        setMessages((prev) => prev.map((m) => (m.id === botId ? { ...m, text: snap } : m)));
        endRef.current?.scrollIntoView({ behavior: 'auto' });
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { events, remainder } = parseSseBuffer(buffer);
        buffer = remainder;
        for (const payload of events) {
          if (payload.error) {
            throw new BotApiError(payload.error, payload.code, payload.adminDetail);
          }
          if (payload.chunk) {
            assembled += payload.chunk;
            flush(false);
          }
        }
      }

      if (buffer.trim()) {
        const { events } = parseSseBuffer(`${buffer}\n\n`);
        for (const payload of events) {
          if (payload.error) {
            throw new BotApiError(payload.error, payload.code, payload.adminDetail);
          }
          if (payload.chunk) assembled += payload.chunk;
        }
      }

      flush(true);
    };

    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          await runAttempt();
          break;
        } catch (attemptErr) {
          if (controller.signal.aborted) break;
          if (attempt === 0 && !assembled && isClientTransportDrop(attemptErr)) {
            await new Promise((r) => setTimeout(r, 350));
            continue;
          }
          throw attemptErr;
        }
      }
      if (!assembled.trim()) {
        throw new BotApiError('No response received. Please try again.', 'EMPTY_RESPONSE');
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const apiErr = err as BotApiError;
        setErrorText(
          formatClientApiError(err, {
            isAdmin,
            code: apiErr?.code,
            adminDetail: apiErr?.adminDetail,
          }),
        );
      }
      setMessages((prev) => prev.filter((m) => !(m.id === botId && !m.text.trim())));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      lockRef.current = false;
      setStreaming(false);
    }
  };

  const handleSend = async (e?: FormEvent, presetPrompt?: string) => {
    e?.preventDefault();
    const text = (presetPrompt ?? input).trim();
    if (!text || streaming || lockRef.current) return;

    const userMsg: BotMsg = { id: `u_${Date.now()}`, role: 'user', text };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    await runBotReply(nextHistory, text);
  };

  const handleRetryLast = async () => {
    if (streaming || lockRef.current) return;
    const lastUserIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualIdx = messages.length - 1 - lastUserIdx;
    const lastUserMsg = messages[actualIdx];
    const trimmed =
      messages[messages.length - 1].role === 'model' ? messages.slice(0, -1) : [...messages];
    await runBotReply(trimmed, lastUserMsg.text);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Gemini Chatbot"
    >
      <div className="w-full max-w-md bg-[#110F19] border-l border-white/10 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-fuchsia-600 to-rose-500 flex items-center justify-center text-white">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Gemini Chatbot</h2>
              <p className="text-[11px] text-[#A99FB8]">Chat freely or focus on any character</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Gemini Chatbot"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-white/10 text-[#C6BCD4] flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Character Selector Strip */}
        <div className="px-4 py-3 border-b border-white/[0.07] bg-[#161322] flex items-center gap-2 min-w-0">
          <label htmlFor="bot-char-focus" className="sr-only">
            Focus on a character
          </label>
          <select
            id="bot-char-focus"
            value={selectedCharId}
            onChange={(e) => setSelectedCharId(e.target.value)}
            className="flex-1 min-w-0 w-full min-h-[40px] rounded-xl bg-[#0D0B14] border border-white/10 px-3 text-xs text-white truncate"
          >
            <option value="">General Story Companion (All 60+ Characters)</option>
            {characters.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.title}
              </option>
            ))}
          </select>
          {selectedChar && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartCharacterChat(selectedChar);
              }}
              className="min-h-[40px] px-3 rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-xs font-medium text-white flex items-center gap-1 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Chat Directly</span>
            </button>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-4 py-4 space-y-3.5">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-[17px] leading-[1.55] whitespace-pre-line break-words ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-fuchsia-600 to-purple-600 text-white'
                    : 'bg-[#1B1726] border border-white/[0.08] text-[#EDE6F5]'
                }`}
              >
                {m.text
                  ? m.text.replace(/\*[^*\n]{1,180}\*/g, ' ').replace(/\s{2,}/g, ' ').trim()
                  : streaming
                    ? 'Thinking...'
                    : ''}
              </div>
            </div>
          ))}
          {errorText && (
            <div
              role="alert"
              data-testid="chatbot-error-banner"
              className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/35 rounded-xl p-3 flex items-center justify-between gap-2.5"
            >
              <span>{errorText}</span>
              <button
                type="button"
                data-testid="chatbot-retry-button"
                onClick={() => void handleRetryLast()}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium shrink-0"
              >
                Retry
              </button>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Quick prompts */}
        <div className="px-4 py-2.5 flex flex-wrap gap-1.5 border-t border-white/[0.06]">
          {[
            'Recommend a romantic Hinglish story',
            'Give me a funny comeback for Pooja',
            'Pitch a custom fantasy queen character',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={streaming}
              onClick={() => void handleSend(undefined, prompt)}
              className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] text-[11px] text-[#D8CEE5] text-left transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Composer */}
        <form onSubmit={(e) => void handleSend(e)} className="p-4 border-t border-white/10 flex gap-2">
          <label htmlFor="gemini-bot-input" className="sr-only">
            Message Gemini Chatbot
          </label>
          <input
            id="gemini-bot-input"
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Gemini anything or talk about any character..."
            className="flex-1 min-h-[48px] rounded-xl bg-[#0D0B14] border border-white/10 px-4 text-[16px] text-white placeholder:text-[#7A6F8C] focus:outline-none focus:border-fuchsia-500/60"
          />
          {streaming ? (
            <button
              type="button"
              onClick={handleStop}
              aria-label="Stop Gemini Chatbot response"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Send message to Gemini Chatbot"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-gradient-to-r from-fuchsia-600 to-rose-500 text-white flex items-center justify-center disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
