import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  computeRetryDelayMs,
  isTransientError,
  normalizeConversationContents,
  type ChatTurnInput,
} from './src/utils/chatTransport.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Configurable conversational models (NEVER use transcription-only models for chat)
const PRIMARY_CHAT_MODEL = (process.env.GEMINI_CHAT_MODEL || 'gemini-3.5-flash-lite').trim();
const FALLBACK_CHAT_MODEL = (process.env.GEMINI_FALLBACK_MODEL || 'gemini-4-hydrogen').trim();
const TRANSCRIBE_MODEL = (process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-3.5-transcribe').trim();

const FAST_CHAT_MODELS: ReadonlyArray<{ model: string; thinkingLevel: ThinkingLevel }> = [
  { model: PRIMARY_CHAT_MODEL, thinkingLevel: ThinkingLevel.MINIMAL },
  ...(FALLBACK_CHAT_MODEL && FALLBACK_CHAT_MODEL !== PRIMARY_CHAT_MODEL
    ? [{ model: FALLBACK_CHAT_MODEL, thinkingLevel: ThinkingLevel.LOW }]
    : []),
];

// Reuse warm singleton Gemini clients across turns
let cachedClient: GoogleGenAI | null = null;
let cachedAudioClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedApiKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedAudioClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

function getAudioAiClient(): GoogleGenAI {
  getAiClient();
  return cachedAudioClient!;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Rate limit reached on Gemini API. Please retry in a moment or check Settings > Secrets.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key error. Please verify your API key in Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Failed to generate AI response.' };
}

/**
 * Runs a non-streaming Gemini call across fast primary + fallback models with retry on transient errors.
 */
async function runReliableGenerateContent<T>(
  executor: (ai: GoogleGenAI, candidate: { model: string; thinkingLevel: ThinkingLevel }) => Promise<T>,
  models: ReadonlyArray<{ model: string; thinkingLevel: ThinkingLevel }> = FAST_CHAT_MODELS,
): Promise<T> {
  const ai = getAiClient();
  let lastError: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx += 1) {
    const candidate = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        return await executor(ai, candidate);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        // Never retry auth/key errors across models
        if (
          msg.includes('GEMINI_API_KEY') ||
          msg.includes('API_KEY_INVALID') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('403')
        ) {
          throw err;
        }
        const retryable = isTransientError(err) || msg.includes('404') || msg.includes('NOT_FOUND');
        if (!retryable) {
          throw err;
        }
        if (attempt + 1 < maxAttempts) {
          await sleep(computeRetryDelayMs(attempt, 280, 1200));
        }
      }
    }
  }

  throw lastError ?? new Error('Failed to generate AI response.');
}

/**
 * Streams a Gemini conversation over SSE with immediate proxy unbuffering, heartbeat keep-alive,
 * client disconnect awareness, and automatic failover from fast primary to fallback model if no
 * tokens have been emitted yet.
 */
async function streamReliableChat(params: {
  req: express.Request;
  res: Response;
  systemInstruction: string;
  history?: ChatTurnInput[];
  message: string;
  maxTurns?: number;
}) {
  const { req, res, systemInstruction, history, message, maxTurns = 14 } = params;
  const ai = getAiClient();
  const contents = normalizeConversationContents(history, message, {
    maxTurns,
    maxCharsPerTurn: 3600,
  });

  if (contents.length === 0) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }

  // Configure unbuffered SSE headers for immediate token-by-token delivery
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  // Send immediate SSE preamble so proxies/browsers open the stream right away
  res.write(': stream-open\n\n');

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });

  // Keep proxies from timing out idle SSE streams while waiting for first token
  const heartbeat = setInterval(() => {
    if (!clientClosed && !res.writableEnded) {
      res.write(': keep-alive\n\n');
    }
  }, 10000);

  let emittedAnyChunk = false;
  let lastError: unknown;

  try {
    for (let mIdx = 0; mIdx < FAST_CHAT_MODELS.length; mIdx += 1) {
      if (clientClosed) return;
      const candidate = FAST_CHAT_MODELS[mIdx];
      const maxAttempts = mIdx === 0 ? 2 : 1;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        if (clientClosed) return;
        const streamAbort = new AbortController();
        const firstTokenTimer = setTimeout(() => {
          if (!emittedAnyChunk) {
            streamAbort.abort(new Error(`Upstream timeout on ${candidate.model}`));
          }
        }, 12000);

        try {
          const stream = await ai.models.generateContentStream({
            model: candidate.model,
            contents,
            config: {
              systemInstruction,
              maxOutputTokens: 360,
              thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
              abortSignal: streamAbort.signal,
            },
          });

          for await (const chunk of stream) {
            if (clientClosed) {
              streamAbort.abort();
              return;
            }
            const text = chunk.text;
            if (text) {
              if (!emittedAnyChunk) {
                clearTimeout(firstTokenTimer);
                emittedAnyChunk = true;
              }
              res.write(`data: ${JSON.stringify({ chunk: text })}\n\n`);
            }
          }

          clearTimeout(firstTokenTimer);

          if (emittedAnyChunk) {
            if (!clientClosed && !res.writableEnded) {
              res.write(`data: ${JSON.stringify({ done: true, model: candidate.model })}\n\n`);
              res.end();
            }
            return;
          }

          // Stream ended empty — treat as transient and try next attempt / fallback model
          lastError = new Error(`Empty response stream from ${candidate.model}`);
        } catch (err) {
          clearTimeout(firstTokenTimer);
          lastError = err;
          // If partial tokens were already sent to the client, stop cleanly and notify client
          if (emittedAnyChunk) {
            throw err;
          }
          const msg = err instanceof Error ? err.message : String(err);
          if (
            msg.includes('GEMINI_API_KEY') ||
            msg.includes('API_KEY_INVALID') ||
            msg.includes('PERMISSION_DENIED') ||
            msg.includes('403')
          ) {
            throw err;
          }
          const canRecover =
            isTransientError(err) ||
            msg.includes('404') ||
            msg.includes('NOT_FOUND') ||
            msg.includes('Upstream timeout');
          if (!canRecover) {
            throw err;
          }
          if (attempt + 1 < maxAttempts) {
            await sleep(computeRetryDelayMs(attempt, 260, 1000));
          }
        }
      }
    }

    throw lastError ?? new Error('Unable to generate response right now. Please try again.');
  } catch (err) {
    if (!clientClosed && !res.writableEnded) {
      const formatted = formatApiError(err);
      res.write(`data: ${JSON.stringify({ error: formatted.message })}\n\n`);
      res.end();
    }
  } finally {
    clearInterval(heartbeat);
    if (!res.writableEnded) {
      res.end();
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      app: 'AI STORY',
      primaryModel: PRIMARY_CHAT_MODEL,
      fallbackModel: FALLBACK_CHAT_MODEL,
      transcribeModel: TRANSCRIBE_MODEL,
    });
  });

  // 1. Streaming Roleplay & Interactive Story Chat (SSE — Ultra-Fast + Fallback)
  app.post('/api/chat/stream', async (req, res) => {
    const { systemInstruction, history, message } = req.body as {
      systemInstruction: string;
      history?: ChatTurnInput[];
      message: string;
    };

    if (!systemInstruction || !message || !message.trim()) {
      res.status(400).json({ error: 'systemInstruction and message are required.' });
      return;
    }

    // Server-side non-negotiable enforcement: compact 45-65 word single dialogue paragraph, name ONLY ONCE at start
    const serverDialogueGuard = `\n\n[SERVER ENFORCEMENT — COMPACT 45–65 WORD SINGLE DIALOGUE PARAGRAPH, NAME ONLY ONCE]\nKeep the entire reply short and engaging at strictly 45 to 65 words (~8–10 short visual lines on mobile). NEVER write excessively long paragraphs.\nWrite the character's name ONLY ONCE at the very beginning, followed by ONE continuous, natural, flowing quoted dialogue paragraph (CharacterName: "Short, romantic/funny spoken reply...").\nNEVER repeat "Aanya:", "Kiara:", or any character name before every sentence, and NEVER split one character's reply into separate lines.\nIn multi-character group chats, keep the combined reply around 45–65 words total with each speaking character's name written only once at the start of their turn.\nNEVER generate narration, actions, gestures, background descriptions, facial expressions, internal thoughts, asterisks (*...*), underscores (_..._), or italic text.`;
    const enforcedSystemInstruction = systemInstruction.includes('[SERVER ENFORCEMENT — COMPACT 45–65 WORD SINGLE DIALOGUE PARAGRAPH, NAME ONLY ONCE]')
      ? systemInstruction
      : `${systemInstruction}${serverDialogueGuard}`;

    try {
      await streamReliableChat({
        req,
        res,
        systemInstruction: enforcedSystemInstruction,
        history,
        message,
        maxTurns: 14,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  });

  // 2. Combined Post-Turn Helper (Suggestions + Optional Memory in ONE fast call to save latency & quota)
  app.post('/api/chat/post-turn', async (req, res) => {
    try {
      const {
        characterName,
        userMessage,
        lastAssistantMessage,
        language,
        includeMemory,
        currentRelationshipScore,
      } = req.body as {
        characterName: string;
        userMessage: string;
        lastAssistantMessage: string;
        language?: string;
        includeMemory?: boolean;
        currentRelationshipScore?: number;
      };

      if (!lastAssistantMessage) {
        res.status(400).json({ error: 'lastAssistantMessage is required.' });
        return;
      }

      const memoryDirective = includeMemory
        ? `Also evaluate if this exchange has a lasting story memory (promise, favourite, argument, confession, milestone). Set memory.shouldSave=true only if meaningful, and provide relationshipDelta (-5 to +8). Current score: ${currentRelationshipScore ?? 25}.`
        : 'Set memory.shouldSave=false and memory.relationshipDelta=1.';

      const response = await runReliableGenerateContent((ai, candidate) =>
        ai.models.generateContent({
          model: candidate.model,
          contents: `Character "${characterName || 'Partner'}" exchange:
User: """${(userMessage || '').slice(0, 500)}"""
${characterName || 'Partner'}: """${lastAssistantMessage.slice(0, 900)}"""

1) Generate 3 natural, direct spoken user replies in ${language || 'English'} (one warm/romantic, one playful/funny, one curious/conversational). Speak strictly in first-person dialogue — NO narration, NO third-person actions, NO asterisks. Each under 75 characters.
2) ${memoryDirective}`,
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                memory: {
                  type: Type.OBJECT,
                  properties: {
                    shouldSave: { type: Type.BOOLEAN },
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    content: { type: Type.STRING },
                    importance: { type: Type.INTEGER },
                    relationshipDelta: { type: Type.INTEGER },
                  },
                  required: ['shouldSave', 'relationshipDelta'],
                },
              },
              required: ['suggestions', 'memory'],
            },
          },
        }),
      );

      const parsed = JSON.parse(
        (response.text ?? '{"suggestions":[],"memory":{"shouldSave":false,"relationshipDelta":1}}').trim(),
      ) as {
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

      res.json({
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
        memory: parsed.memory ?? { shouldSave: false, relationshipDelta: 1 },
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2b. Standalone Context-Aware Suggested Replies (kept for compatibility)
  app.post('/api/chat/suggestions', async (req, res) => {
    try {
      const { characterName, lastAssistantMessage, language } = req.body as {
        characterName: string;
        lastAssistantMessage: string;
        language?: string;
      };

      if (!lastAssistantMessage) {
        res.status(400).json({ error: 'lastAssistantMessage is required.' });
        return;
      }

      const response = await runReliableGenerateContent((ai, candidate) =>
        ai.models.generateContent({
          model: candidate.model,
          contents: `Character "${characterName || 'Partner'}" just said:\n"""${lastAssistantMessage.slice(0, 900)}"""\n\nGenerate 3 distinct, natural first-person spoken replies the user could say in ${language || 'English'} (one romantic/warm, one witty/playful, one curious/conversational). Direct spoken words ONLY — no narration, no physical actions, no asterisks. Each under 75 characters.`,
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                suggestions: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['suggestions'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{"suggestions":[]}').trim()) as {
        suggestions?: string[];
      };
      res.json({
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Long-Term Memory Extractor & Relationship Progression
  app.post('/api/chat/memory', async (req, res) => {
    try {
      const { characterName, recentExchange, currentRelationshipScore } = req.body as {
        characterName: string;
        recentExchange: string;
        currentRelationshipScore?: number;
      };

      if (!recentExchange) {
        res.status(400).json({ error: 'recentExchange is required.' });
        return;
      }

      const response = await runReliableGenerateContent((ai, candidate) =>
        ai.models.generateContent({
          model: candidate.model,
          contents: `Analyze this recent storytelling exchange with ${characterName}. Extract 1 concise, lasting memory ONLY if something meaningful happened (a promise, favourite thing, argument, confession, shared event, or chapter milestone). Also suggest a relationshipDelta between -5 and +8 based on emotional warmth.\n\nExchange:\n${recentExchange.slice(0, 2000)}\nCurrent relationship score: ${currentRelationshipScore ?? 25}`,
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                shouldSave: { type: Type.BOOLEAN },
                category: { type: Type.STRING },
                title: { type: Type.STRING },
                content: { type: Type.STRING },
                importance: { type: Type.INTEGER },
                relationshipDelta: { type: Type.INTEGER },
              },
              required: ['shouldSave', 'relationshipDelta'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{"shouldSave":false,"relationshipDelta":2}').trim());
      res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Universal Gemini Companion Chatbot (SSE — Ultra-Fast + Fallback)
  app.post('/api/chatbot', async (req, res) => {
    const { history, message, activeCharacterContext, language } = req.body as {
      history?: ChatTurnInput[];
      message: string;
      activeCharacterContext?: string;
      language?: string;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Message is required.' });
      return;
    }

    const systemInstruction = `You are the AI STORY Gemini Companion — a warm, creative, quick-witted conversational assistant built into AI STORY.
You help users:
- Chat freely in English, Hindi, Marathi, or Hinglish (match the user's language automatically; preference: ${language || 'auto'}).
- Recommend female characters from AI STORY's 60-character roster.
- Write custom female character personalities, backgrounds, and spoken opening lines.
- Craft clever, natural spoken replies for any conversation.
${activeCharacterContext ? `\nCurrent character context the user is viewing: ${activeCharacterContext}\nIf you roleplay or write lines as this character, output ONLY direct spoken dialogue (CharacterName: "Dialogue") with ZERO narration, ZERO scene descriptions, ZERO physical actions, ZERO facial expressions (never "She smiles", "She looks at you", "her eyes shine"), and ZERO asterisks or italics.` : ''}
Never use asterisks or italic stage directions. Keep replies direct, natural, and conversational.`;

    try {
      await streamReliableChat({
        req,
        res,
        systemInstruction,
        history,
        message,
        maxTurns: 12,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      if (!res.headersSent) {
        res.status(formatted.status).json({ error: formatted.message });
      }
    }
  });

  // 5. Audio Transcription via Gemini 3.5 Transcribe (v1beta Interactions API + graceful multimodal fallback)
  app.post('/api/audio/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType, languageHint } = req.body as {
        audioBase64: string;
        mimeType?: string;
        languageHint?: string;
      };

      if (!audioBase64) {
        res.status(400).json({ error: 'audioBase64 is required.' });
        return;
      }

      const safeMime = mimeType && mimeType.startsWith('audio/') ? mimeType : 'audio/webm';
      const prompt =
        languageHint && languageHint !== 'auto'
          ? `Transcribe this audio accurately in ${languageHint}. Return only the clean transcript text without extra commentary.`
          : 'Transcribe this audio accurately (supports English, Hindi, Marathi, and Hinglish). Return only the clean transcript text without extra commentary.';

      let transcript = '';
      let usedModel = TRANSCRIBE_MODEL;

      try {
        const audioAi = getAudioAiClient();
        const interaction = await audioAi.interactions.create({
          model: TRANSCRIBE_MODEL,
          input: [
            { type: 'audio', data: audioBase64, mime_type: safeMime },
            { type: 'text', text: prompt },
          ],
          store: false,
        });
        transcript = (interaction.output_text ?? '').trim();
      } catch {
        // Fallback to conversational multimodal model if v1beta transcribe interaction is unavailable
        usedModel = PRIMARY_CHAT_MODEL;
        const fallbackResp = await runReliableGenerateContent((ai, candidate) =>
          ai.models.generateContent({
            model: candidate.model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: safeMime,
                    data: audioBase64,
                  },
                },
                { text: prompt },
              ],
            },
          }),
        );
        transcript = (fallbackResp.text ?? '').trim();
      }

      res.json({ transcript, model: usedModel });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 6. AI Music / Soundtrack & Jingle Composer (Text + Optional Image Input)
  app.post('/api/music/compose', async (req, res) => {
    try {
      const { prompt, mood, imageBase64, imageMimeType } = req.body as {
        prompt: string;
        mood?: string;
        imageBase64?: string;
        imageMimeType?: string;
      };

      if (!prompt && !imageBase64) {
        res.status(400).json({ error: 'Provide a text prompt or reference image to compose music.' });
        return;
      }

      const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      if (imageBase64) {
        parts.push({
          inlineData: {
            mimeType: imageMimeType && imageMimeType.startsWith('image/') ? imageMimeType : 'image/jpeg',
            data: imageBase64,
          },
        });
      }
      parts.push({
        text: `Compose an expressive, loopable cinematic soundtrack or jingle for an interactive storytelling scene.
Prompt: "${prompt || 'Atmospheric visual scene inspired by the image'}"
Preferred mood: "${mood || 'Romantic & Cinematic'}"

Return a valid JSON musical composition with:
- title: evocative soundtrack title
- mood: short musical mood label
- tempo: BPM integer between 64 and 148
- keySignature: e.g. "A minor", "D major", "F# minor"
- chords: array of 8 chord names (like "Am", "F", "C", "G", "Dm", "Em", "Bm", "D", "E7")
- melody: array of 16 to 32 playable note tokens strictly from C3..B5 (e.g. "A4", "C5", "E5", "F#4", "Bb4") or "REST"
- description: 1-2 sentence composer note describing the mood and instrumentation.`,
      });

      const response = await runReliableGenerateContent((ai, candidate) =>
        ai.models.generateContent({
          model: candidate.model,
          contents: { parts },
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                mood: { type: Type.STRING },
                tempo: { type: Type.INTEGER },
                keySignature: { type: Type.STRING },
                chords: { type: Type.ARRAY, items: { type: Type.STRING } },
                melody: { type: Type.ARRAY, items: { type: Type.STRING } },
                description: { type: Type.STRING },
              },
              required: ['title', 'mood', 'tempo', 'keySignature', 'chords', 'melody', 'description'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ composition: parsed });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 7. Profile Imagine Studio ("Make every person imagine in their profile")
  app.post('/api/profile/imagine', async (req, res) => {
    try {
      const { name, prompt, style } = req.body as {
        name?: string;
        prompt: string;
        style?: string;
      };

      if (!prompt || !prompt.trim()) {
        res.status(400).json({ error: 'Imagine prompt is required.' });
        return;
      }

      const response = await runReliableGenerateContent((ai, candidate) =>
        ai.models.generateContent({
          model: candidate.model,
          contents: `Transform this personal profile imagination prompt for "${name || 'Storyteller'}" into a cinematic story persona & visual portrait card.
User imagination: "${prompt.slice(0, 400)}"
Visual mood style: "${style || 'velvet_noir'}"

Return JSON with:
- personaTitle: evocative 3-6 word main-character title
- sceneDescription: rich 2-3 sentence cinematic description of how they appear in every story
- bioLine: crisp 1-sentence profile bio
- recommendedStyle: one of "velvet_noir", "golden_dusk", "monsoon_cinema", "celestial_plum", "crimson_editorial", "emerald_twilight"
- accentColor: hex color matching the aesthetic (e.g. "#E879F9", "#FB7185", "#F59E0B")`,
          config: {
            thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                personaTitle: { type: Type.STRING },
                sceneDescription: { type: Type.STRING },
                bioLine: { type: Type.STRING },
                recommendedStyle: { type: Type.STRING },
                accentColor: { type: Type.STRING },
              },
              required: ['personaTitle', 'sceneDescription', 'bioLine', 'recommendedStyle', 'accentColor'],
            },
          },
        }),
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ imagined: parsed });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Frontend serving (Vite middleware in dev, static dist in production)
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI STORY server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
