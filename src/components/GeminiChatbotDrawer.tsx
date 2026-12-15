import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageCircle, Send, Sparkles, Square, X } from 'lucide-react';
import type { Character, SupportedLanguage } from '../types/story';
import { isTransientError, parseSseBuffer } from '../utils/chatTransport';

interface GeminiChatbotDrawerProps {
  open: boolean;
  onClose: () => void;
  characters: Character[];
  preferredLanguage: SupportedLanguage;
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

  const handleSend = async (e?: FormEvent, presetPrompt?: string) => {
    e?.preventDefault();
    const text = (presetPrompt ?? input).trim();
    if (!text || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: BotMsg = { id: `u_${Date.now()}`, role: 'user', text };
    const botId = `m_${Date.now() + 1}`;
    const priorHistory = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages([...messages, userMsg, { id: botId, role: 'model', text: '' }]);
    setInput('');
    setStreaming(true);
    setErrorText(null);

    let assembled = '';

    const runAttempt = async (): Promise<void> => {
      const res = await fetch('/api/chatbot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          history: priorHistory,
          message: text,
          language: preferredLanguage,
          activeCharacterContext: selectedChar
            ? `${selectedChar.name} (${selectedChar.title}, ${selectedChar.category}, personality: ${selectedChar.personality})`
            : undefined,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Gemini Chatbot could not respond right now.');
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
          if (payload.error) throw new Error(payload.error);
          if (payload.chunk) {
            assembled += payload.chunk;
            flush(false);
          }
        }
      }

      if (buffer.trim()) {
        const { events } = parseSseBuffer(`${buffer}\n\n`);
        for (const payload of events) {
          if (payload.error) throw new Error(payload.error);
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
          if (attempt === 0 && !assembled && isTransientError(attemptErr)) {
            await new Promise((r) => setTimeout(r, 320));
            continue;
          }
          throw attemptErr;
        }
      }
      if (!assembled) {
        setMessages((prev) => prev.filter((m) => !(m.id === botId && !m.text)));
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Streaming failed.';
        setErrorText(msg);
      }
      setMessages((prev) => prev.filter((m) => !(m.id === botId && !m.text)));
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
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
            <p role="alert" className="text-xs text-rose-300 bg-rose-950/60 border border-rose-500/30 rounded-xl p-3">
              {errorText}
            </p>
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
