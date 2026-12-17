import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  computeRetryDelayMs,
  normalizeConversationContents,
  type ChatTurnInput,
} from './src/utils/chatTransport.ts';
import {
  classifyGeminiError,
  extractStreamChunkDetails,
  GeminiRequestManager,
  resolveSupportedChatModels,
  resolveThinkingLevelName,
  type ClassifiedGeminiError,
  type TokenUsageInfo,
} from './src/utils/geminiResilience.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load Firebase public config for verifying Admin Firebase Auth ID tokens
let firebaseWebApiKey = '';
try {
  const fbConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(fbConfigPath)) {
    const rawFb = JSON.parse(fs.readFileSync(fbConfigPath, 'utf8')) as { apiKey?: string };
    firebaseWebApiKey = (rawFb.apiKey || '').trim();
  }
} catch {
  firebaseWebApiKey = '';
}

const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || 'sujalmamidwar19@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

// Validate and resolve supported Gemini models (auto-guards against deprecated/non-chat IDs)
const resolvedModels = resolveSupportedChatModels(
  process.env.GEMINI_CHAT_MODEL,
  process.env.GEMINI_FALLBACK_MODEL,
);
const PRIMARY_CHAT_MODEL = resolvedModels.primaryModel;
const FALLBACK_CHAT_MODEL = resolvedModels.fallbackModel;
const TRANSCRIBE_MODEL = (process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-3.5-transcribe').trim();

interface ModelCandidate {
  model: string;
  thinkingLevel: ThinkingLevel;
}

function toThinkingEnum(model: string): ThinkingLevel {
  return resolveThinkingLevelName(model) === 'MINIMAL'
    ? ThinkingLevel.MINIMAL
    : ThinkingLevel.LOW;
}

const CHAT_MODEL_CANDIDATES: ReadonlyArray<ModelCandidate> = [
  { model: PRIMARY_CHAT_MODEL, thinkingLevel: toThinkingEnum(PRIMARY_CHAT_MODEL) },
  ...(FALLBACK_CHAT_MODEL && FALLBACK_CHAT_MODEL !== PRIMARY_CHAT_MODEL
    ? [{ model: FALLBACK_CHAT_MODEL, thinkingLevel: toThinkingEnum(FALLBACK_CHAT_MODEL) }]
    : []),
];

function isGeminiKeyConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY' && apiKey.length > 10);
}

const requestManager = new GeminiRequestManager({
  primaryModel: PRIMARY_CHAT_MODEL,
  fallbackModel: FALLBACK_CHAT_MODEL,
  transcribeModel: TRANSCRIBE_MODEL,
  apiKeyConfigured: isGeminiKeyConfigured(),
  modelConfigWarning: resolvedModels.warning,
  maxConcurrent: 3,
  minSpacingMs: 110,
});

// Reuse warm singleton Gemini clients across turns
let cachedClient: GoogleGenAI | null = null;
let cachedAudioClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const configured = isGeminiKeyConfigured();
  requestManager.updateConfigStatus(configured, PRIMARY_CHAT_MODEL, FALLBACK_CHAT_MODEL);

  if (!configured || !apiKey) {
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

async function verifyAdminBearerToken(authHeader?: string): Promise<{ ok: boolean; email?: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || !firebaseWebApiKey) {
    return { ok: false };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseWebApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!resp.ok) return { ok: false };
    const data = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean; disabled?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user || user.disabled || !user.emailVerified || !user.email) {
      return { ok: false };
    }
    const normalizedEmail = user.email.trim().toLowerCase();
    return { ok: ADMIN_EMAILS.has(normalizedEmail), email: normalizedEmail };
  } catch {
    return { ok: false };
  }
}

async function requireAdminMiddleware(req: Request, res: Response, next: NextFunction) {
  const verified = await verifyAdminBearerToken(req.headers.authorization);
  if (!verified.ok) {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

/**
 * Executes a non-streaming Gemini request through the intelligent queue, retry manager (max 3 retries),
 * Retry-After & exponential backoff handler, quota circuit breaker, and diagnostics tracker.
 */
async function executeManagedGeminiCall<T>(params: {
  endpoint: string;
  priority?: 'high' | 'low';
  dedupeKey?: string;
  skipOnCooldown?: boolean;
  maxRetries?: number;
  models?: ReadonlyArray<ModelCandidate>;
  executor: (ai: GoogleGenAI, candidate: ModelCandidate) => Promise<T>;
  extractUsage?: (result: T) => TokenUsageInfo | undefined;
}): Promise<{ result: T; model: string; retryCount: number }> {
  const startedAt = Date.now();
  const candidates = params.models ?? CHAT_MODEL_CANDIDATES;
  const maxRetries = params.maxRetries ?? 3;
  let retriesUsed = 0;
  let lastModel = candidates[0]?.model || PRIMARY_CHAT_MODEL;
  let lastErr: unknown;

  try {
    return await requestManager.schedule(
      {
        priority: params.priority ?? 'high',
        dedupeKey: params.dedupeKey,
        skipOnCooldown: params.skipOnCooldown,
      },
      async () => {
        const ai = getAiClient();
        let attemptCount = 0;
        const totalMaxAttempts = 1 + maxRetries;

        for (let mIdx = 0; mIdx < candidates.length && attemptCount < totalMaxAttempts; mIdx += 1) {
          const candidate = candidates[mIdx];
          lastModel = candidate.model;
          const perModelLimit = mIdx === 0 ? Math.min(2, totalMaxAttempts - attemptCount) : totalMaxAttempts - attemptCount;

          for (let localTry = 0; localTry < perModelLimit && attemptCount < totalMaxAttempts; localTry += 1) {
            attemptCount += 1;
            try {
              const result = await params.executor(ai, candidate);
              const usage = params.extractUsage?.(result);
              requestManager.recordSuccess({
                endpoint: params.endpoint,
                model: candidate.model,
                durationMs: Date.now() - startedAt,
                retryCount: retriesUsed,
                usage,
                usedFallback: mIdx > 0,
              });
              return { result, model: candidate.model, retryCount: retriesUsed };
            } catch (err) {
              lastErr = err;
              const classified = classifyGeminiError(err);

              // Hard stop on bad key, safety block, or bad request; allow immediate failover ONLY on INVALID_MODEL or model-level QUOTA_EXHAUSTED if fallback candidate exists
              const canModelFailoverOnFatal =
                (classified.code === 'INVALID_MODEL' || classified.isQuotaExhausted) &&
                mIdx + 1 < candidates.length;

              if (
                !canModelFailoverOnFatal &&
                (classified.isQuotaExhausted ||
                  classified.code === 'INVALID_API_KEY' ||
                  classified.code === 'SAFETY_BLOCKED' ||
                  classified.code === 'BAD_REQUEST')
              ) {
                requestManager.recordFailure({
                  endpoint: params.endpoint,
                  model: candidate.model,
                  durationMs: Date.now() - startedAt,
                  retryCount: retriesUsed,
                  classified,
                });
                throw err;
              }

              if (canModelFailoverOnFatal) {
                break;
              }

              const canRetry = classified.retryable && attemptCount < totalMaxAttempts;
              if (!canRetry) {
                requestManager.recordFailure({
                  endpoint: params.endpoint,
                  model: candidate.model,
                  durationMs: Date.now() - startedAt,
                  retryCount: retriesUsed,
                  classified,
                });
                throw err;
              }

              retriesUsed += 1;
              const expDelay = computeRetryDelayMs(retriesUsed - 1, 550, 5000);
              const waitMs = classified.retryAfterMs
                ? Math.min(8000, Math.max(classified.retryAfterMs, expDelay))
                : expDelay;
              await sleep(waitMs);
            }
          }
        }

        const fallbackClassified = classifyGeminiError(lastErr);
        requestManager.recordFailure({
          endpoint: params.endpoint,
          model: lastModel,
          durationMs: Date.now() - startedAt,
          retryCount: retriesUsed,
          classified: fallbackClassified,
        });
        throw lastErr ?? new Error('Failed to generate AI response.');
      },
    );
  } catch (err) {
    const classified = classifyGeminiError(err);
    if (requestManager.getDiagnostics().lastErrorCode !== classified.code) {
      requestManager.recordFailure({
        endpoint: params.endpoint,
        model: lastModel,
        durationMs: Date.now() - startedAt,
        retryCount: retriesUsed,
        classified,
      });
    }
    throw err;
  }
}

function sendFormattedJsonError(res: Response, err: unknown) {
  const classified: ClassifiedGeminiError = classifyGeminiError(err);
  res.status(classified.httpStatus).json({
    error: classified.userMessage,
    code: classified.code,
    adminDetail: classified.adminMessage,
    retryAfterMs: classified.retryAfterMs,
  });
}

/**
 * Streams a Gemini conversation over SSE with:
 * - Intelligent queue, throttling, and duplicate in-flight protection
 * - Up to 3 retries with exponential backoff + Retry-After respect
 * - Zero quota-exhaustion retry loops
 * - Proper candidate/safety/finishReason/token-usage extraction
 * - Generous output ceiling so thinking tokens never starve gemini-4-hydrogen text output
 * - Automatic 1-shot safe non-streaming fallback when streaming fails/empties before emitting any tokens
 */
async function streamReliableChat(params: {
  req: Request;
  res: Response;
  endpoint: string;
  systemInstruction: string;
  history?: ChatTurnInput[];
  message: string;
  maxTurns?: number;
  dedupeKey?: string;
}) {
  const { req, res, endpoint, systemInstruction, history, message, maxTurns = 12, dedupeKey } = params;
  const startedAt = Date.now();
  const contents = normalizeConversationContents(history, message, {
    maxTurns,
    maxCharsPerTurn: 2800,
  });

  if (contents.length === 0) {
    res.status(400).json({ error: 'Message content cannot be empty.', code: 'BAD_REQUEST' });
    return;
  }

  // Reject duplicate concurrent requests for the same conversation/turn before opening SSE
  if (dedupeKey && requestManager.hasInFlightKey(dedupeKey)) {
    res.status(409).json({
      error: 'Please wait for the current reply to finish.',
      code: 'DUPLICATE_IN_FLIGHT',
    });
    return;
  }

  // Fail fast before opening SSE if API key is missing or quota circuit breaker is open
  let ai: GoogleGenAI;
  try {
    ai = getAiClient();
  } catch (err) {
    const classified = classifyGeminiError(err);
    requestManager.recordFailure({
      endpoint,
      model: PRIMARY_CHAT_MODEL,
      durationMs: Date.now() - startedAt,
      retryCount: 0,
      classified,
    });
    sendFormattedJsonError(res, err);
    return;
  }

  if (requestManager.isQuotaBreakerOpen()) {
    const quotaErr = new Error('Gemini API quota exhausted. Please try again later.');
    const classified = classifyGeminiError(quotaErr);
    sendFormattedJsonError(res, quotaErr);
    void classified;
    return;
  }

  // Configure unbuffered SSE headers for immediate token-by-token delivery
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write(': stream-open\n\n');

  let clientClosed = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      clientClosed = true;
    }
  });
  req.on('aborted', () => {
    clientClosed = true;
  });

  const heartbeat = setInterval(() => {
    if (!clientClosed && !res.writableEnded) {
      res.write(': keep-alive\n\n');
    }
  }, 9000);

  let emittedAnyChunk = false;
  let assembledText = '';
  let retriesUsed = 0;
  let lastModel = PRIMARY_CHAT_MODEL;
  let lastUsage: TokenUsageInfo | undefined;
  let lastError: unknown;

  try {
    await requestManager.schedule(
      { priority: 'high', dedupeKey },
      async () => {
        const maxAttemptsTotal = 4; // 1 initial + up to 3 automatic retries
        let attemptsTaken = 0;

        for (let mIdx = 0; mIdx < CHAT_MODEL_CANDIDATES.length && attemptsTaken < maxAttemptsTotal; mIdx += 1) {
          if (clientClosed) return;
          const candidate = CHAT_MODEL_CANDIDATES[mIdx];
          lastModel = candidate.model;
          const perModelLimit = mIdx === 0 ? Math.min(2, maxAttemptsTotal - attemptsTaken) : maxAttemptsTotal - attemptsTaken;

          for (let attempt = 0; attempt < perModelLimit && attemptsTaken < maxAttemptsTotal; attempt += 1) {
            if (clientClosed) return;
            attemptsTaken += 1;

            const streamAbort = new AbortController();
            let gotChunkThisAttempt = false;

            const firstTokenTimer = setTimeout(() => {
              if (!gotChunkThisAttempt) {
                streamAbort.abort(new Error(`Upstream timeout on ${candidate.model}`));
              }
            }, 14000);

            let interChunkTimer: ReturnType<typeof setTimeout> | null = null;
            const armInterChunkTimeout = () => {
              if (interChunkTimer) clearTimeout(interChunkTimer);
              interChunkTimer = setTimeout(() => {
                streamAbort.abort(new Error(`Stream idle timeout on ${candidate.model}`));
              }, 16000);
            };
            const overallTimer = setTimeout(() => {
              streamAbort.abort(new Error(`Stream overall deadline exceeded on ${candidate.model}`));
            }, 45000);

            try {
              const stream = await ai.models.generateContentStream({
                model: candidate.model,
                contents,
                config: {
                  systemInstruction,
                  // Generous ceiling ensures thinking tokens never starve spoken text output
                  maxOutputTokens: 1536,
                  thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
                  abortSignal: streamAbort.signal,
                },
              });

              let safetyBlockedReason: string | null = null;
              let lastFinishReason: string | undefined;

              for await (const chunk of stream) {
                if (clientClosed) {
                  streamAbort.abort();
                  return;
                }

                const details = extractStreamChunkDetails(chunk);
                if (details.usage) {
                  lastUsage = details.usage;
                }
                if (details.finishReason) {
                  lastFinishReason = details.finishReason;
                }
                if (details.isSafetyBlocked) {
                  safetyBlockedReason = details.blockReason || details.finishReason || 'SAFETY';
                }

                if (details.text) {
                  if (!gotChunkThisAttempt) {
                    clearTimeout(firstTokenTimer);
                    gotChunkThisAttempt = true;
                  }
                  armInterChunkTimeout();
                  emittedAnyChunk = true;
                  assembledText += details.text;
                  res.write(`data: ${JSON.stringify({ chunk: details.text })}\n\n`);
                }
              }

              if (emittedAnyChunk) {
                requestManager.recordSuccess({
                  endpoint,
                  model: candidate.model,
                  durationMs: Date.now() - startedAt,
                  retryCount: retriesUsed,
                  usage: lastUsage,
                  usedFallback: mIdx > 0,
                });
                if (!clientClosed && !res.writableEnded) {
                  res.write(
                    `data: ${JSON.stringify({
                      done: true,
                      model: candidate.model,
                      fallbackMode: 'streaming',
                    })}\n\n`,
                  );
                  res.end();
                }
                return;
              }

              if (safetyBlockedReason) {
                throw new Error(`Blocked by safety policy: ${safetyBlockedReason}`);
              }

              lastError = new Error(
                `Empty response stream from ${candidate.model}${lastFinishReason ? ` (finishReason: ${lastFinishReason})` : ''}`,
              );
            } catch (err) {
              lastError = err;
              // Never duplicate partial responses if tokens already streamed to client
              if (emittedAnyChunk) {
                throw err;
              }

              const classified = classifyGeminiError(err);
              const canFailoverModel =
                (classified.code === 'INVALID_MODEL' || classified.isQuotaExhausted) &&
                mIdx + 1 < CHAT_MODEL_CANDIDATES.length;

              if (
                !canFailoverModel &&
                (classified.isQuotaExhausted ||
                  classified.code === 'INVALID_API_KEY' ||
                  classified.code === 'SAFETY_BLOCKED' ||
                  classified.code === 'BAD_REQUEST')
              ) {
                throw err;
              }

              if (canFailoverModel) {
                break;
              }

              const canRetry = classified.retryable && attemptsTaken < maxAttemptsTotal;
              if (!canRetry) {
                break;
              }

              retriesUsed += 1;
              const expDelay = computeRetryDelayMs(retriesUsed - 1, 500, 4500);
              const waitMs = classified.retryAfterMs
                ? Math.min(7000, Math.max(classified.retryAfterMs, expDelay))
                : expDelay;
              await sleep(waitMs);
            } finally {
              clearTimeout(firstTokenTimer);
              if (interChunkTimer) clearTimeout(interChunkTimer);
              clearTimeout(overallTimer);
            }
          }
        }

        // Safe non-streaming fallback ONLY when zero partial tokens were sent to client
        if (!emittedAnyChunk && !clientClosed) {
          const lastClassified = classifyGeminiError(lastError);
          if (
            !lastClassified.isQuotaExhausted &&
            lastClassified.code !== 'INVALID_API_KEY' &&
            lastClassified.code !== 'SAFETY_BLOCKED' &&
            lastClassified.code !== 'BAD_REQUEST'
          ) {
            const fallbackCandidate =
              CHAT_MODEL_CANDIDATES.find((c) => c.model !== lastModel) || CHAT_MODEL_CANDIDATES[0];
            if (fallbackCandidate) {
              try {
                retriesUsed += 1;
                const nonStreamResp = await ai.models.generateContent({
                  model: fallbackCandidate.model,
                  contents,
                  config: {
                    systemInstruction,
                    maxOutputTokens: 1536,
                    thinkingConfig: { thinkingLevel: fallbackCandidate.thinkingLevel },
                  },
                });
                const details = extractStreamChunkDetails(nonStreamResp);
                if (details.usage) {
                  lastUsage = details.usage;
                }
                if (details.isSafetyBlocked) {
                  throw new Error(`Blocked by safety policy: ${details.blockReason || details.finishReason || 'SAFETY'}`);
                }
                if (details.text && details.text.trim()) {
                  emittedAnyChunk = true;
                  assembledText = details.text;
                  requestManager.recordSuccess({
                    endpoint,
                    model: fallbackCandidate.model,
                    durationMs: Date.now() - startedAt,
                    retryCount: retriesUsed,
                    usage: lastUsage,
                    usedFallback: true,
                  });
                  if (!clientClosed && !res.writableEnded) {
                    res.write(`data: ${JSON.stringify({ chunk: details.text })}\n\n`);
                    res.write(
                      `data: ${JSON.stringify({
                        done: true,
                        model: fallbackCandidate.model,
                        fallbackMode: 'non-streaming',
                      })}\n\n`,
                    );
                    res.end();
                  }
                  return;
                }
                lastError = new Error(`Empty response from ${fallbackCandidate.model}`);
              } catch (fallbackErr) {
                lastError = fallbackErr;
              }
            }
          }
        }

        throw lastError ?? new Error('No response received from Gemini.');
      },
    );
  } catch (err) {
    const classified = classifyGeminiError(err);
    requestManager.recordFailure({
      endpoint,
      model: lastModel,
      durationMs: Date.now() - startedAt,
      retryCount: retriesUsed,
      classified,
    });

    if (!clientClosed && !res.writableEnded) {
      // If meaningful partial text was already streamed, finalize cleanly instead of throwing away tokens
      if (emittedAnyChunk && assembledText.trim().length >= 24) {
        res.write(
          `data: ${JSON.stringify({
            done: true,
            partial: true,
            model: lastModel,
          })}\n\n`,
        );
        res.end();
      } else {
        res.write(
          `data: ${JSON.stringify({
            error: classified.userMessage,
            code: classified.code,
            adminDetail: classified.adminMessage,
            retryAfterMs: classified.retryAfterMs,
          })}\n\n`,
        );
        res.end();
      }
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
    const diag = requestManager.getDiagnostics();
    res.json({
      ok: true,
      app: 'AI STORY',
      apiKeyConfigured: isGeminiKeyConfigured(),
      connectionStatus: diag.connectionStatus,
      primaryModel: PRIMARY_CHAT_MODEL,
      fallbackModel: FALLBACK_CHAT_MODEL,
      transcribeModel: TRANSCRIBE_MODEL,
    });
  });

  // Administrator-only API Diagnostics (never exposes GEMINI_API_KEY)
  app.get('/api/admin/diagnostics', requireAdminMiddleware, (_req, res) => {
    requestManager.updateConfigStatus(isGeminiKeyConfigured(), PRIMARY_CHAT_MODEL, FALLBACK_CHAT_MODEL);
    res.json({ diagnostics: requestManager.getDiagnostics() });
  });

  app.post('/api/admin/diagnostics/test', requireAdminMiddleware, async (_req, res) => {
    try {
      const { result, model, retryCount } = await executeManagedGeminiCall({
        endpoint: '/api/admin/diagnostics/test',
        priority: 'high',
        maxRetries: 1,
        executor: (ai, candidate) =>
          ai.models.generateContent({
            model: candidate.model,
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK.' }] }],
            config: {
              thinkingConfig: { thinkingLevel: candidate.thinkingLevel },
              maxOutputTokens: 256,
            },
          }),
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });
      const details = extractStreamChunkDetails(result);
      res.json({
        ok: Boolean(details.text),
        testedModel: model,
        retryCount,
        replyPreview: details.text.slice(0, 60),
        diagnostics: requestManager.getDiagnostics(),
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.httpStatus).json({
        ok: false,
        error: classified.adminMessage,
        code: classified.code,
        diagnostics: requestManager.getDiagnostics(),
      });
    }
  });

  // 1. Streaming Roleplay & Interactive Story Chat (SSE — Reliable Queue + Non-Stream Fallback)
  app.post('/api/chat/stream', async (req, res) => {
    const { systemInstruction, history, message, conversationId, requestId } = req.body as {
      systemInstruction: string;
      history?: ChatTurnInput[];
      message: string;
      conversationId?: string;
      requestId?: string;
    };

    if (!systemInstruction || !message || !message.trim()) {
      res.status(400).json({ error: 'systemInstruction and message are required.', code: 'BAD_REQUEST' });
      return;
    }

    const serverDialogueGuard = `\n\n[SERVER ENFORCEMENT — COMPACT 45–65 WORD SINGLE DIALOGUE PARAGRAPH, NAME ONLY ONCE]\nKeep the entire reply short and engaging at strictly 45 to 65 words (~8–10 short visual lines on mobile). NEVER write excessively long paragraphs.\nWrite the character's name ONLY ONCE at the very beginning, followed by ONE continuous, natural, flowing quoted dialogue paragraph (CharacterName: "Short, romantic/funny spoken reply...").\nNEVER repeat "Aanya:", "Kiara:", or any character name before every sentence, and NEVER split one character's reply into separate lines.\nIn multi-character group chats, keep the combined reply around 45–65 words total with each speaking character's name written only once at the start of their turn.\nNEVER generate narration, actions, gestures, background descriptions, facial expressions, internal thoughts, asterisks (*...*), underscores (_..._), or italic text.`;
    const enforcedSystemInstruction = systemInstruction.includes('[SERVER ENFORCEMENT — COMPACT 45–65 WORD SINGLE DIALOGUE PARAGRAPH, NAME ONLY ONCE]')
      ? systemInstruction
      : `${systemInstruction}${serverDialogueGuard}`;

    const dedupeKey = conversationId
      ? `chat_stream_${conversationId}`
      : requestId
        ? `chat_stream_${requestId}`
        : undefined;

    await streamReliableChat({
      req,
      res,
      endpoint: '/api/chat/stream',
      systemInstruction: enforcedSystemInstruction,
      history,
      message,
      maxTurns: 12,
      dedupeKey,
    });
  });

  // 2. Low-priority Post-Turn Helper (Skipped automatically during rate-limit cooldowns to protect user chat quota)
  app.post('/api/chat/post-turn', async (req, res) => {
    try {
      const {
        characterName,
        userMessage,
        lastAssistantMessage,
        language,
        includeMemory,
        currentRelationshipScore,
        conversationId,
      } = req.body as {
        characterName: string;
        userMessage: string;
        lastAssistantMessage: string;
        language?: string;
        includeMemory?: boolean;
        currentRelationshipScore?: number;
        conversationId?: string;
      };

      if (!lastAssistantMessage) {
        res.status(400).json({ error: 'lastAssistantMessage is required.' });
        return;
      }

      const memoryDirective = includeMemory
        ? `Also evaluate if this exchange has a lasting story memory (promise, favourite, argument, confession, milestone). Set memory.shouldSave=true only if meaningful, and provide relationshipDelta (-5 to +8). Current score: ${currentRelationshipScore ?? 25}.`
        : 'Set memory.shouldSave=false and memory.relationshipDelta=1.';

      const { result: response } = await executeManagedGeminiCall({
        endpoint: '/api/chat/post-turn',
        priority: 'low',
        skipOnCooldown: true,
        maxRetries: 0,
        dedupeKey: conversationId ? `post_turn_${conversationId}` : undefined,
        executor: (ai, candidate) =>
          ai.models.generateContent({
            model: candidate.model,
            contents: `Character "${characterName || 'Partner'}" exchange:
User: """${(userMessage || '').slice(0, 450)}"""
${characterName || 'Partner'}: """${lastAssistantMessage.slice(0, 800)}"""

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
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });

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
      sendFormattedJsonError(res, err);
    }
  });

  // 2b. Standalone Context-Aware Suggested Replies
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

      const { result: response } = await executeManagedGeminiCall({
        endpoint: '/api/chat/suggestions',
        priority: 'low',
        skipOnCooldown: true,
        maxRetries: 1,
        executor: (ai, candidate) =>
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
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });

      const parsed = JSON.parse((response.text ?? '{"suggestions":[]}').trim()) as {
        suggestions?: string[];
      };
      res.json({
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions.slice(0, 3) : [],
      });
    } catch (err) {
      sendFormattedJsonError(res, err);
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

      const { result: response } = await executeManagedGeminiCall({
        endpoint: '/api/chat/memory',
        priority: 'low',
        skipOnCooldown: true,
        maxRetries: 1,
        executor: (ai, candidate) =>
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
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });

      const parsed = JSON.parse((response.text ?? '{"shouldSave":false,"relationshipDelta":2}').trim());
      res.json(parsed);
    } catch (err) {
      sendFormattedJsonError(res, err);
    }
  });

  // 4. Universal Gemini Companion Chatbot (SSE — Reliable Queue + Non-Stream Fallback)
  app.post('/api/chatbot', async (req, res) => {
    const { history, message, activeCharacterContext, language, requestId } = req.body as {
      history?: ChatTurnInput[];
      message: string;
      activeCharacterContext?: string;
      language?: string;
      requestId?: string;
    };

    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Message is required.', code: 'BAD_REQUEST' });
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

    await streamReliableChat({
      req,
      res,
      endpoint: '/api/chatbot',
      systemInstruction,
      history,
      message,
      maxTurns: 10,
      dedupeKey: requestId ? `chatbot_${requestId}` : 'chatbot_active',
    });
  });

  // 5. Audio Transcription via Gemini 3.5 Transcribe (v1beta Interactions API + managed fallback)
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
      const startedAt = Date.now();

      try {
        const audioAi = getAudioAiClient();
        const interaction = await requestManager.schedule({ priority: 'high' }, () =>
          audioAi.interactions.create({
            model: TRANSCRIBE_MODEL,
            input: [
              { type: 'audio', data: audioBase64, mime_type: safeMime },
              { type: 'text', text: prompt },
            ],
            store: false,
          }),
        );
        transcript = (interaction.output_text ?? '').trim();
        requestManager.recordSuccess({
          endpoint: '/api/audio/transcribe',
          model: TRANSCRIBE_MODEL,
          durationMs: Date.now() - startedAt,
          retryCount: 0,
        });
      } catch (primaryErr) {
        const primaryClassified = classifyGeminiError(primaryErr);
        if (primaryClassified.isQuotaExhausted || primaryClassified.code === 'INVALID_API_KEY') {
          throw primaryErr;
        }
        usedModel = PRIMARY_CHAT_MODEL;
        const { result: fallbackResp, model } = await executeManagedGeminiCall({
          endpoint: '/api/audio/transcribe',
          priority: 'high',
          maxRetries: 2,
          executor: (ai, candidate) =>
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
          extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
        });
        usedModel = model;
        transcript = (fallbackResp.text ?? '').trim();
      }

      res.json({ transcript, model: usedModel });
    } catch (err) {
      sendFormattedJsonError(res, err);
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

      const { result: response } = await executeManagedGeminiCall({
        endpoint: '/api/music/compose',
        priority: 'high',
        maxRetries: 2,
        executor: (ai, candidate) =>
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
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ composition: parsed });
    } catch (err) {
      sendFormattedJsonError(res, err);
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

      const { result: response } = await executeManagedGeminiCall({
        endpoint: '/api/profile/imagine',
        priority: 'high',
        maxRetries: 2,
        executor: (ai, candidate) =>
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
        extractUsage: (resp) => extractStreamChunkDetails(resp).usage,
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json({ imagined: parsed });
    } catch (err) {
      sendFormattedJsonError(res, err);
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
