export type GeminiErrorCode =
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMIT'
  | 'INVALID_API_KEY'
  | 'INVALID_MODEL'
  | 'SAFETY_BLOCKED'
  | 'EMPTY_RESPONSE'
  | 'TIMEOUT'
  | 'UPSTREAM_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'BAD_REQUEST'
  | 'DUPLICATE_IN_FLIGHT'
  | 'UNKNOWN';

export interface ClassifiedGeminiError {
  code: GeminiErrorCode;
  httpStatus: number;
  retryable: boolean;
  isQuotaExhausted: boolean;
  retryAfterMs: number | null;
  userMessage: string;
  adminMessage: string;
}

export interface TokenUsageInfo {
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface ExtractedChunkDetails {
  text: string;
  finishReason?: string;
  blockReason?: string;
  isSafetyBlocked: boolean;
  usage?: TokenUsageInfo;
}

export interface DiagnosticEvent {
  id: string;
  timestamp: string;
  endpoint: string;
  model: string;
  status: 'success' | 'error';
  httpStatus: number;
  durationMs: number;
  retryCount: number;
  errorCode?: GeminiErrorCode;
  message?: string;
  usedFallback?: boolean;
}

export interface ApiDiagnosticsSnapshot {
  currentModel: string;
  fallbackModel: string;
  transcribeModel: string;
  apiKeyConfigured: boolean;
  apiKeyStatusLabel: string;
  connectionStatus:
    | 'idle'
    | 'healthy'
    | 'degraded'
    | 'rate_limited'
    | 'quota_exhausted'
    | 'config_error';
  lastRequestStatus: 'idle' | 'success' | 'error';
  lastHttpStatus: number | null;
  lastErrorCode: GeminiErrorCode | null;
  lastErrorMessage: string | null;
  lastDurationMs: number | null;
  lastRetryCount: number;
  lastTokenUsage: TokenUsageInfo | null;
  quotaErrorsCount: number;
  rateLimitErrorsCount: number;
  totalRequests: number;
  failedRequests: number;
  activeRequests: number;
  queuedRequests: number;
  cooldownUntil: string | null;
  quotaExhausted: boolean;
  modelConfigWarning: string | null;
  recentEvents: DiagnosticEvent[];
}

export const DEPRECATED_OR_INVALID_CHAT_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-3.5-transcribe',
  'gemini-3.5-transcribe-live',
  'gemini-3.8-flash-lite-tts',
  'gemini-3.8-flash-tts',
  'gemini-embedding-2',
]);

export const SUPPORTED_DEFAULT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
export const SUPPORTED_DEFAULT_FALLBACK_MODEL = 'gemini-4-hydrogen';

export function resolveSupportedChatModels(
  requestedPrimary?: string,
  requestedFallback?: string,
): {
  primaryModel: string;
  fallbackModel: string;
  warning: string | null;
} {
  const cleanPrimary = (requestedPrimary || '').replace(/^models\//, '').trim();
  const cleanFallback = (requestedFallback || '').replace(/^models\//, '').trim();
  const warnings: string[] = [];

  let primaryModel = cleanPrimary || SUPPORTED_DEFAULT_PRIMARY_MODEL;
  if (DEPRECATED_OR_INVALID_CHAT_MODELS.has(primaryModel)) {
    warnings.push(
      `Configured primary model "${primaryModel}" is unsupported for chat; switched to "${SUPPORTED_DEFAULT_PRIMARY_MODEL}".`,
    );
    primaryModel = SUPPORTED_DEFAULT_PRIMARY_MODEL;
  }

  let fallbackModel = cleanFallback || SUPPORTED_DEFAULT_FALLBACK_MODEL;
  if (DEPRECATED_OR_INVALID_CHAT_MODELS.has(fallbackModel)) {
    warnings.push(
      `Configured fallback model "${fallbackModel}" is unsupported for chat; switched to "${SUPPORTED_DEFAULT_FALLBACK_MODEL}".`,
    );
    fallbackModel = SUPPORTED_DEFAULT_FALLBACK_MODEL;
  }

  if (fallbackModel === primaryModel) {
    fallbackModel =
      primaryModel === SUPPORTED_DEFAULT_FALLBACK_MODEL
        ? SUPPORTED_DEFAULT_PRIMARY_MODEL
        : SUPPORTED_DEFAULT_FALLBACK_MODEL;
  }

  return {
    primaryModel,
    fallbackModel,
    warning: warnings.length > 0 ? warnings.join(' ') : null,
  };
}

/**
 * Gemini 3.5 Flash Lite supports MINIMAL thinking for ultra-fast responses, while
 * Gemini 4 series (gemini-4-hydrogen) requires LOW/MEDIUM/HIGH/XHIGH (MINIMAL returns 400).
 */
export function resolveThinkingLevelName(model: string): 'MINIMAL' | 'LOW' {
  return model.includes('flash-lite') ? 'MINIMAL' : 'LOW';
}

/**
 * Parses Retry-After HTTP header values (integer seconds or HTTP date) or inline error retry delays.
 */
export function parseRetryAfterMs(
  retryAfterHeader?: string | null,
  errorText?: string,
  nowMs = Date.now(),
): number | null {
  if (retryAfterHeader) {
    const trimmed = retryAfterHeader.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const secs = Number(trimmed);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(60_000, Math.round(secs * 1000));
      }
    } else {
      const parsedDate = Date.parse(trimmed);
      if (Number.isFinite(parsedDate) && parsedDate > nowMs) {
        return Math.min(60_000, parsedDate - nowMs);
      }
    }
  }

  if (errorText) {
    const retryInMatch = errorText.match(/retry\s+(?:in|after)\s+(\d+(?:\.\d+)?)\s*s/i);
    if (retryInMatch) {
      const secs = Number(retryInMatch[1]);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(60_000, Math.round(secs * 1000));
      }
    }
    const retryDelayMatch = errorText.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
    if (retryDelayMatch) {
      const secs = Number(retryDelayMatch[1]);
      if (Number.isFinite(secs) && secs > 0) {
        return Math.min(60_000, Math.round(secs * 1000));
      }
    }
  }

  return null;
}

function extractHttpStatusFromError(err: unknown): number | null {
  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    if (typeof obj.status === 'number' && obj.status >= 100) return obj.status;
    if (typeof obj.code === 'number' && obj.code >= 400 && obj.code <= 599) return obj.code;
    if (obj.response && typeof obj.response === 'object') {
      const resp = obj.response as Record<string, unknown>;
      if (typeof resp.status === 'number') return resp.status;
    }
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const codeMatch = msg.match(/\b(400|401|403|404|408|409|429|500|502|503|504)\b/);
  return codeMatch ? Number(codeMatch[1]) : null;
}

function extractRetryAfterHeader(err: unknown): string | null {
  if (!err || typeof err !== 'object') return null;
  const obj = err as Record<string, unknown>;
  const headers = (obj.headers || (obj.response as Record<string, unknown> | undefined)?.headers) as
    | Record<string, unknown>
    | { get?: (k: string) => string | null }
    | undefined;
  if (!headers) return null;
  if (typeof headers.get === 'function') {
    return headers.get('retry-after');
  }
  const val = (headers as Record<string, unknown>)['retry-after'] ?? (headers as Record<string, unknown>)['Retry-After'];
  return typeof val === 'string' ? val : null;
}

export function classifyGeminiError(err: unknown): ClassifiedGeminiError {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = raw.toLowerCase();
  const statusFromErr = extractHttpStatusFromError(err);
  const retryAfterMs = parseRetryAfterMs(extractRetryAfterHeader(err), raw);

  if (
    lower.includes('gemini_api_key is not configured') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied') ||
    statusFromErr === 401 ||
    statusFromErr === 403
  ) {
    return {
      code: 'INVALID_API_KEY',
      httpStatus: statusFromErr === 401 || statusFromErr === 403 ? statusFromErr : 403,
      retryable: false,
      isQuotaExhausted: false,
      retryAfterMs: null,
      userMessage: 'AI service configuration needs attention. Please contact the administrator.',
      adminMessage: 'Invalid or missing GEMINI_API_KEY. Verify your key in Settings > Secrets.',
    };
  }

  if (
    statusFromErr === 404 ||
    lower.includes('not_found') ||
    lower.includes('model is not found') ||
    lower.includes('unsupported model') ||
    lower.includes('is not supported for generatecontent')
  ) {
    return {
      code: 'INVALID_MODEL',
      httpStatus: 404,
      retryable: false,
      isQuotaExhausted: false,
      retryAfterMs: null,
      userMessage: 'AI service configuration needs attention. Please contact the administrator.',
      adminMessage: `Requested Gemini model is unavailable or unsupported (HTTP 404): ${raw.slice(0, 180)}`,
    };
  }

  const isPerMinuteRateLimit =
    (lower.includes('per minute') ||
      lower.includes('per_minute') ||
      lower.includes('requests_per_minute') ||
      lower.includes('tokens_per_minute')) &&
    !lower.includes('per day') &&
    !lower.includes('per_day') &&
    !lower.includes('daily') &&
    !lower.includes('monthly') &&
    !lower.includes('limit: 0');

  const looksQuotaExhausted =
    !isPerMinuteRateLimit &&
    (lower.includes('exceeded your current quota') ||
      lower.includes('quota exhausted') ||
      lower.includes('daily limit') ||
      lower.includes('per day') ||
      lower.includes('per_day') ||
      lower.includes('monthly') ||
      lower.includes('billing') ||
      lower.includes('limit: 0') ||
      lower.includes('usage limit reached'));

  if (looksQuotaExhausted) {
    return {
      code: 'QUOTA_EXHAUSTED',
      httpStatus: 429,
      retryable: false,
      isQuotaExhausted: true,
      retryAfterMs,
      userMessage: 'AI service usage limit reached. Please try again later.',
      adminMessage: 'Gemini API quota exhausted (daily/monthly or billing limit reached). Automatic retries halted.',
    };
  }

  if (
    statusFromErr === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('too many requests') ||
    lower.includes('currently busy')
  ) {
    return {
      code: 'RATE_LIMIT',
      httpStatus: 429,
      retryable: true,
      isQuotaExhausted: false,
      retryAfterMs: retryAfterMs ?? 2000,
      userMessage: 'AI is currently busy. Please wait a few seconds.',
      adminMessage: `Gemini API temporary rate limit (HTTP 429).${retryAfterMs ? ` Retry-After: ${Math.ceil(retryAfterMs / 1000)}s.` : ''}`,
    };
  }

  if (
    lower.includes('safety') ||
    lower.includes('prohibited_content') ||
    lower.includes('blocklist') ||
    lower.includes('spii') ||
    lower.includes('blocked by safety')
  ) {
    return {
      code: 'SAFETY_BLOCKED',
      httpStatus: 422,
      retryable: false,
      isQuotaExhausted: false,
      retryAfterMs: null,
      userMessage: 'That reply could not be generated safely. Try rephrasing your message.',
      adminMessage: `Response blocked by Gemini safety filter (${raw.slice(0, 140)}).`,
    };
  }

  if (lower.includes('empty response') || lower.includes('no response received')) {
    return {
      code: 'EMPTY_RESPONSE',
      httpStatus: 502,
      retryable: true,
      isQuotaExhausted: false,
      retryAfterMs: 400,
      userMessage: 'No response received. Please try again.',
      adminMessage: `Upstream returned empty candidate output: ${raw.slice(0, 160)}`,
    };
  }

  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('abort') || statusFromErr === 504) {
    return {
      code: 'TIMEOUT',
      httpStatus: 504,
      retryable: true,
      isQuotaExhausted: false,
      retryAfterMs: 500,
      userMessage: 'Connection interrupted. Please retry.',
      adminMessage: `Upstream request timed out: ${raw.slice(0, 160)}`,
    };
  }

  if (
    statusFromErr === 500 ||
    statusFromErr === 502 ||
    statusFromErr === 503 ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('overloaded') ||
    lower.includes('internal')
  ) {
    return {
      code: 'UPSTREAM_UNAVAILABLE',
      httpStatus: statusFromErr && statusFromErr >= 500 ? statusFromErr : 503,
      retryable: true,
      isQuotaExhausted: false,
      retryAfterMs: 800,
      userMessage: 'Connection interrupted. Please retry.',
      adminMessage: `Temporary Gemini server error (HTTP ${statusFromErr || 503}): ${raw.slice(0, 160)}`,
    };
  }

  if (
    lower.includes('econnreset') ||
    lower.includes('etimedout') ||
    lower.includes('enotfound') ||
    lower.includes('socket hang up') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return {
      code: 'NETWORK_ERROR',
      httpStatus: 503,
      retryable: true,
      isQuotaExhausted: false,
      retryAfterMs: 600,
      userMessage: 'Connection interrupted. Please retry.',
      adminMessage: `Network error reaching Gemini API: ${raw.slice(0, 160)}`,
    };
  }

  if (statusFromErr === 400 || lower.includes('invalid_argument')) {
    return {
      code: 'BAD_REQUEST',
      httpStatus: 400,
      retryable: false,
      isQuotaExhausted: false,
      retryAfterMs: null,
      userMessage: 'Message could not be processed. Please edit and retry.',
      adminMessage: `Gemini invalid request (HTTP 400): ${raw.slice(0, 180)}`,
    };
  }

  return {
    code: 'UNKNOWN',
    httpStatus: statusFromErr || 500,
    retryable: false,
    isQuotaExhausted: false,
    retryAfterMs: null,
    userMessage: 'Connection interrupted. Please retry.',
    adminMessage: raw.slice(0, 200),
  };
}

const SAFETY_FINISH_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'IMAGE_SAFETY',
]);

/**
 * Safely extracts text, finishReason, safety block status, and token usage from any
 * @google/genai response or streaming chunk without touching thought parts.
 */
export function extractStreamChunkDetails(chunk: unknown): ExtractedChunkDetails {
  if (!chunk || typeof chunk !== 'object') {
    return { text: '', isSafetyBlocked: false };
  }
  const c = chunk as {
    text?: string;
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
    promptFeedback?: { blockReason?: string };
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
  };

  let text = typeof c.text === 'string' ? c.text : '';
  if (!text && Array.isArray(c.candidates) && c.candidates[0]?.content?.parts) {
    text = c.candidates[0].content.parts
      .filter((p) => !p.thought && typeof p.text === 'string' && p.text.length > 0)
      .map((p) => p.text)
      .join('');
  }

  const finishReason = c.candidates?.[0]?.finishReason;
  const blockReason = c.promptFeedback?.blockReason;
  const isSafetyBlocked = Boolean(
    blockReason || (finishReason && SAFETY_FINISH_REASONS.has(finishReason)),
  );

  const usage = c.usageMetadata
    ? {
        promptTokens: c.usageMetadata.promptTokenCount,
        outputTokens: c.usageMetadata.candidatesTokenCount,
        totalTokens: c.usageMetadata.totalTokenCount,
      }
    : undefined;

  return {
    text,
    finishReason,
    blockReason,
    isSafetyBlocked,
    usage,
  };
}

interface QueuedTask {
  priority: 'high' | 'low';
  run: () => void;
}

/**
 * Coordinates Gemini API concurrency, request spacing, duplicate in-flight protection,
 * 429 cooldown windows, quota circuit breaking, and diagnostics reporting.
 */
export class GeminiRequestManager {
  private readonly maxConcurrent: number;
  private readonly minSpacingMs: number;
  private activeCount = 0;
  private lastLaunchAt = 0;
  private readonly queue: QueuedTask[] = [];
  private readonly inFlightKeys = new Set<string>();
  private cooldownUntilMs = 0;
  private quotaExhaustedUntilMs = 0;

  private diagnostics: ApiDiagnosticsSnapshot;

  constructor(opts: {
    primaryModel: string;
    fallbackModel: string;
    transcribeModel: string;
    apiKeyConfigured: boolean;
    modelConfigWarning?: string | null;
    maxConcurrent?: number;
    minSpacingMs?: number;
  }) {
    this.maxConcurrent = opts.maxConcurrent ?? 3;
    this.minSpacingMs = opts.minSpacingMs ?? 90;
    this.diagnostics = {
      currentModel: opts.primaryModel,
      fallbackModel: opts.fallbackModel,
      transcribeModel: opts.transcribeModel,
      apiKeyConfigured: opts.apiKeyConfigured,
      apiKeyStatusLabel: opts.apiKeyConfigured
        ? 'Configured securely on server'
        : 'Missing (configure GEMINI_API_KEY in Settings > Secrets)',
      connectionStatus: opts.apiKeyConfigured ? 'idle' : 'config_error',
      lastRequestStatus: 'idle',
      lastHttpStatus: null,
      lastErrorCode: null,
      lastErrorMessage: null,
      lastDurationMs: null,
      lastRetryCount: 0,
      lastTokenUsage: null,
      quotaErrorsCount: 0,
      rateLimitErrorsCount: 0,
      totalRequests: 0,
      failedRequests: 0,
      activeRequests: 0,
      queuedRequests: 0,
      cooldownUntil: null,
      quotaExhausted: false,
      modelConfigWarning: opts.modelConfigWarning ?? null,
      recentEvents: [],
    };
  }

  updateConfigStatus(apiKeyConfigured: boolean, primaryModel?: string, fallbackModel?: string) {
    this.diagnostics.apiKeyConfigured = apiKeyConfigured;
    this.diagnostics.apiKeyStatusLabel = apiKeyConfigured
      ? 'Configured securely on server'
      : 'Missing (configure GEMINI_API_KEY in Settings > Secrets)';
    if (primaryModel) this.diagnostics.currentModel = primaryModel;
    if (fallbackModel) this.diagnostics.fallbackModel = fallbackModel;
    if (!apiKeyConfigured) {
      this.diagnostics.connectionStatus = 'config_error';
    }
  }

  isQuotaBreakerOpen(nowMs = Date.now()): boolean {
    return nowMs < this.quotaExhaustedUntilMs;
  }

  getCooldownRemainingMs(nowMs = Date.now()): number {
    return Math.max(0, this.cooldownUntilMs - nowMs);
  }

  recordSuccess(params: {
    endpoint: string;
    model: string;
    durationMs: number;
    retryCount: number;
    usage?: TokenUsageInfo;
    usedFallback?: boolean;
  }) {
    this.quotaExhaustedUntilMs = 0;
    this.cooldownUntilMs = 0;
    this.diagnostics.totalRequests += 1;
    this.diagnostics.currentModel = params.model;
    this.diagnostics.connectionStatus = params.usedFallback ? 'degraded' : 'healthy';
    this.diagnostics.lastRequestStatus = 'success';
    this.diagnostics.lastHttpStatus = 200;
    this.diagnostics.lastErrorCode = null;
    this.diagnostics.lastErrorMessage = null;
    this.diagnostics.lastDurationMs = Math.round(params.durationMs);
    this.diagnostics.lastRetryCount = params.retryCount;
    if (params.usage) {
      this.diagnostics.lastTokenUsage = params.usage;
    }
    this.diagnostics.cooldownUntil = null;
    this.diagnostics.quotaExhausted = false;
    this.pushEvent({
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      endpoint: params.endpoint,
      model: params.model,
      status: 'success',
      httpStatus: 200,
      durationMs: Math.round(params.durationMs),
      retryCount: params.retryCount,
      usedFallback: params.usedFallback,
    });
  }

  recordFailure(params: {
    endpoint: string;
    model: string;
    durationMs: number;
    retryCount: number;
    classified: ClassifiedGeminiError;
  }) {
    const now = Date.now();
    this.diagnostics.totalRequests += 1;
    this.diagnostics.failedRequests += 1;
    this.diagnostics.lastRequestStatus = 'error';
    this.diagnostics.lastHttpStatus = params.classified.httpStatus;
    this.diagnostics.lastErrorCode = params.classified.code;
    this.diagnostics.lastErrorMessage = params.classified.adminMessage;
    this.diagnostics.lastDurationMs = Math.round(params.durationMs);
    this.diagnostics.lastRetryCount = params.retryCount;

    if (params.classified.isQuotaExhausted) {
      this.diagnostics.quotaErrorsCount += 1;
      this.quotaExhaustedUntilMs = now + (params.classified.retryAfterMs ?? 60_000);
      this.diagnostics.quotaExhausted = true;
      this.diagnostics.connectionStatus = 'quota_exhausted';
      this.diagnostics.cooldownUntil = new Date(this.quotaExhaustedUntilMs).toISOString();
    } else if (params.classified.code === 'RATE_LIMIT') {
      this.diagnostics.rateLimitErrorsCount += 1;
      this.cooldownUntilMs = now + Math.min(15_000, params.classified.retryAfterMs ?? 3000);
      this.diagnostics.connectionStatus = 'rate_limited';
      this.diagnostics.cooldownUntil = new Date(this.cooldownUntilMs).toISOString();
    } else if (
      params.classified.code === 'INVALID_API_KEY' ||
      params.classified.code === 'INVALID_MODEL'
    ) {
      this.diagnostics.connectionStatus = 'config_error';
    } else {
      this.diagnostics.connectionStatus = 'degraded';
    }

    this.pushEvent({
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      endpoint: params.endpoint,
      model: params.model,
      status: 'error',
      httpStatus: params.classified.httpStatus,
      durationMs: Math.round(params.durationMs),
      retryCount: params.retryCount,
      errorCode: params.classified.code,
      message: params.classified.adminMessage,
    });
  }

  private pushEvent(evt: DiagnosticEvent) {
    this.diagnostics.recentEvents = [evt, ...this.diagnostics.recentEvents].slice(0, 10);
  }

  getDiagnostics(): ApiDiagnosticsSnapshot {
    const now = Date.now();
    return {
      ...this.diagnostics,
      activeRequests: this.activeCount,
      queuedRequests: this.queue.length,
      quotaExhausted: now < this.quotaExhaustedUntilMs,
      cooldownUntil:
        now < this.quotaExhaustedUntilMs
          ? new Date(this.quotaExhaustedUntilMs).toISOString()
          : now < this.cooldownUntilMs
            ? new Date(this.cooldownUntilMs).toISOString()
            : null,
    };
  }

  hasInFlightKey(dedupeKey?: string): boolean {
    return Boolean(dedupeKey && this.inFlightKeys.has(dedupeKey));
  }

  async schedule<T>(
    opts: {
      priority?: 'high' | 'low';
      dedupeKey?: string;
      skipOnCooldown?: boolean;
    },
    task: () => Promise<T>,
  ): Promise<T> {
    const now = Date.now();
    if (this.isQuotaBreakerOpen(now)) {
      throw new Error('Gemini API quota exhausted. Please try again later.');
    }
    if (opts.skipOnCooldown && this.getCooldownRemainingMs(now) > 0) {
      throw new Error('AI is currently busy. Rate limit cooldown active.');
    }
    if (opts.dedupeKey && this.inFlightKeys.has(opts.dedupeKey)) {
      const err = new Error('A response is already being generated for this message.');
      (err as Error & { code?: string }).code = 'DUPLICATE_IN_FLIGHT';
      throw err;
    }

    if (opts.dedupeKey) {
      this.inFlightKeys.add(opts.dedupeKey);
    }

    const priority = opts.priority ?? 'high';
    if (this.activeCount >= this.maxConcurrent) {
      await new Promise<void>((resolve) => {
        const entry: QueuedTask = { priority, run: resolve };
        if (priority === 'high') {
          const firstLowIdx = this.queue.findIndex((q) => q.priority === 'low');
          if (firstLowIdx === -1) {
            this.queue.push(entry);
          } else {
            this.queue.splice(firstLowIdx, 0, entry);
          }
        } else {
          this.queue.push(entry);
        }
      });
    }

    this.activeCount += 1;
    try {
      const elapsed = Date.now() - this.lastLaunchAt;
      if (elapsed < this.minSpacingMs) {
        await new Promise((r) => setTimeout(r, this.minSpacingMs - elapsed));
      }
      this.lastLaunchAt = Date.now();
      return await task();
    } finally {
      this.activeCount = Math.max(0, this.activeCount - 1);
      if (opts.dedupeKey) {
        this.inFlightKeys.delete(opts.dedupeKey);
      }
      const next = this.queue.shift();
      if (next) {
        next.run();
      }
    }
  }
}

/**
 * Formats server or network errors into user-friendly UI copy while preserving
 * admin diagnostics separately when requested.
 */
export function formatClientApiError(
  rawError: unknown,
  opts: { isAdmin?: boolean; code?: string; adminDetail?: string } = {},
): string {
  const raw = rawError instanceof Error ? rawError.message : String(rawError ?? '');
  const classified = classifyGeminiError(raw);

  if (raw.toLowerCase().includes('already being generated') || opts.code === 'DUPLICATE_IN_FLIGHT') {
    return 'Please wait for the current reply to finish.';
  }

  if (
    (classified.code === 'INVALID_API_KEY' || classified.code === 'INVALID_MODEL') &&
    opts.isAdmin
  ) {
    return `Admin Diagnostic: ${opts.adminDetail || classified.adminMessage}`;
  }

  return classified.userMessage;
}
