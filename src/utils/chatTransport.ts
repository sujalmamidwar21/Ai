export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface NormalizedContentPart {
  role: 'user' | 'model';
  parts: { text: string }[];
}

/**
 * Normalizes conversation history for Gemini multi-turn APIs:
 * - Removes empty turns
 * - Deduplicates if the trailing history turn already matches the outgoing user message
 * - Merges accidental consecutive same-role turns so user/model alternate cleanly
 * - Caps turn count and per-turn character budget for low-latency TTFT
 */
export function normalizeConversationContents(
  history: ChatTurnInput[] | undefined,
  currentMessage: string,
  opts: { maxTurns?: number; maxCharsPerTurn?: number } = {},
): NormalizedContentPart[] {
  const maxTurns = opts.maxTurns ?? 14;
  const maxChars = opts.maxCharsPerTurn ?? 2400;
  const trimmedCurrent = currentMessage.trim().slice(0, maxChars);

  const cleaned: ChatTurnInput[] = [];
  if (Array.isArray(history)) {
    for (const turn of history.slice(-maxTurns)) {
      const text = (turn?.text ?? '').trim();
      if (!text) continue;
      cleaned.push({
        role: turn.role === 'model' ? 'model' : 'user',
        text: text.slice(0, maxChars),
      });
    }
  }

  // Prevent duplicate user turn when client passes optimistic history containing the new user message
  if (
    trimmedCurrent &&
    cleaned.length > 0 &&
    cleaned[cleaned.length - 1].role === 'user' &&
    cleaned[cleaned.length - 1].text === trimmedCurrent
  ) {
    cleaned.pop();
  }

  if (trimmedCurrent) {
    cleaned.push({ role: 'user', text: trimmedCurrent });
  }

  // Merge consecutive same-role turns for strict Gemini alternation
  const merged: NormalizedContentPart[] = [];
  for (const item of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && prev.role === item.role) {
      const combined = `${prev.parts[0].text}\n\n${item.text}`.slice(0, maxChars * 2);
      prev.parts[0].text = combined;
    } else {
      merged.push({
        role: item.role,
        parts: [{ text: item.text }],
      });
    }
  }

  return merged;
}

export interface ParsedSseEvent {
  chunk?: string;
  done?: boolean;
  error?: string;
  code?: string;
  adminDetail?: string;
  retryAfterMs?: number | null;
  partial?: boolean;
  fallbackMode?: 'streaming' | 'non-streaming';
  model?: string;
}

/**
 * Incrementally parses Server-Sent Events buffers without losing partial frames
 * or failing on heartbeat comments (`: keep-alive`).
 */
export function parseSseBuffer(buffer: string): {
  events: ParsedSseEvent[];
  remainder: string;
} {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const frames = normalized.split('\n\n');
  const remainder = frames.pop() ?? '';
  const events: ParsedSseEvent[] = [];

  for (const frame of frames) {
    const lines = frame.split('\n');
    const dataLines: string[] = [];
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(':')) continue;
      if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) continue;
    const payloadStr = dataLines.join('\n');
    if (payloadStr === '[DONE]') {
      events.push({ done: true });
      continue;
    }
    try {
      const parsed = JSON.parse(payloadStr) as ParsedSseEvent;
      events.push(parsed);
    } catch {
      // Ignore malformed/incomplete JSON frame gracefully
    }
  }

  return { events, remainder };
}

/**
 * Identifies transient network/upstream errors that are safe to retry with backoff.
 * Never retries exhausted daily/monthly quotas, invalid keys, or invalid models.
 */
export function isTransientError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  if (!msg) return false;
  if (
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    msg.includes('gemini_api_key is not configured') ||
    msg.includes('exceeded your current quota') ||
    msg.includes('quota exhausted') ||
    msg.includes('usage limit reached') ||
    msg.includes('daily limit') ||
    msg.includes('monthly') ||
    msg.includes('not_found') ||
    msg.includes('safety') ||
    msg.includes('400') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('404')
  ) {
    return false;
  }
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('socket hang up') ||
    msg.includes('fetch failed') ||
    msg.includes('network')
  );
}

/**
 * Client-side retry gate: only retry pure browser-to-server transport drops BEFORE
 * any response chunk arrived. Never amplify server-already-retried 429 or quota errors.
 */
export function isClientTransportDrop(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  if (!msg) return false;
  if (
    msg.includes('429') ||
    msg.includes('busy') ||
    msg.includes('quota') ||
    msg.includes('usage limit') ||
    msg.includes('rate limit') ||
    msg.includes('already being generated') ||
    msg.includes('api key') ||
    msg.includes('configuration') ||
    msg.includes('safety')
  ) {
    return false;
  }
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_network')
  );
}

/**
 * Computes capped exponential backoff with slight deterministic jitter.
 */
export function computeRetryDelayMs(attempt: number, baseMs = 350, maxMs = 2500): number {
  const safeAttempt = Math.max(0, attempt);
  const exp = baseMs * Math.pow(2, safeAttempt);
  return Math.min(maxMs, exp);
}
