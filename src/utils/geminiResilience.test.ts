import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGeminiError,
  extractStreamChunkDetails,
  formatClientApiError,
  GeminiRequestManager,
  parseRetryAfterMs,
  resolveSupportedChatModels,
  resolveThinkingLevelName,
} from './geminiResilience.ts';

test('resolveSupportedChatModels replaces deprecated models and avoids duplicate fallback', () => {
  const fixed = resolveSupportedChatModels('gemini-1.5-flash', 'gemini-3.5-flash-lite');
  assert.equal(fixed.primaryModel, 'gemini-3.5-flash-lite');
  assert.equal(fixed.fallbackModel, 'gemini-4-hydrogen');
  assert.ok(fixed.warning?.includes('unsupported for chat'));

  const valid = resolveSupportedChatModels('gemini-4-hydrogen', 'gemini-3.5-flash-lite');
  assert.equal(valid.primaryModel, 'gemini-4-hydrogen');
  assert.equal(valid.fallbackModel, 'gemini-3.5-flash-lite');
  assert.equal(valid.warning, null);
});

test('resolveThinkingLevelName avoids invalid MINIMAL on gemini-4-hydrogen', () => {
  assert.equal(resolveThinkingLevelName('gemini-3.5-flash-lite'), 'MINIMAL');
  assert.equal(resolveThinkingLevelName('gemini-4-hydrogen'), 'LOW');
});

test('parseRetryAfterMs parses numeric seconds, HTTP dates, and inline retry hints', () => {
  assert.equal(parseRetryAfterMs('4', undefined, 1000), 4000);
  const futureDate = new Date(55_000).toUTCString();
  const parsedFuture = parseRetryAfterMs(futureDate, undefined, 50_000);
  assert.ok(parsedFuture !== null && parsedFuture >= 4000 && parsedFuture <= 6000);
  assert.equal(parseRetryAfterMs(null, 'Please retry in 7.5s'), 7500);
  assert.equal(parseRetryAfterMs(null, '{"retryDelay":"12s"}'), 12_000);
  assert.equal(parseRetryAfterMs(null, 'ordinary error'), null);
});

test('classifyGeminiError distinguishes temporary 429 rate limits from exhausted quotas, invalid keys, safety blocks, and empty streams', () => {
  const rateLimit = classifyGeminiError(new Error('429 RESOURCE_EXHAUSTED: Rate limit exceeded. Retry in 3s'));
  assert.equal(rateLimit.code, 'RATE_LIMIT');
  assert.equal(rateLimit.httpStatus, 429);
  assert.equal(rateLimit.retryable, true);
  assert.equal(rateLimit.isQuotaExhausted, false);
  assert.equal(rateLimit.retryAfterMs, 3000);
  assert.equal(rateLimit.userMessage, 'AI is currently busy. Please wait a few seconds.');

  const rpmLimit = classifyGeminiError(
    new Error(
      '429 You exceeded your current quota. Generate content requests per minute limit exceeded. Please retry in 4s.',
    ),
  );
  assert.equal(rpmLimit.code, 'RATE_LIMIT');
  assert.equal(rpmLimit.retryable, true);
  assert.equal(rpmLimit.isQuotaExhausted, false);
  assert.equal(rpmLimit.retryAfterMs, 4000);

  const quota = classifyGeminiError(
    new Error(
      '429 You exceeded your current quota, please check your plan and billing details. Generate content requests per day limit exceeded on Free Tier.',
    ),
  );
  assert.equal(quota.code, 'QUOTA_EXHAUSTED');
  assert.equal(quota.httpStatus, 429);
  assert.equal(quota.retryable, false);
  assert.equal(quota.isQuotaExhausted, true);
  assert.equal(quota.userMessage, 'AI service usage limit reached. Please try again later.');

  const empty = classifyGeminiError(new Error('Empty response stream from gemini-4-hydrogen'));
  assert.equal(empty.code, 'EMPTY_RESPONSE');
  assert.equal(empty.retryable, true);
  assert.equal(empty.userMessage, 'No response received. Please try again.');

  const badKey = classifyGeminiError(new Error('403 API_KEY_INVALID'));
  assert.equal(badKey.code, 'INVALID_API_KEY');
  assert.equal(badKey.retryable, false);
  assert.equal(badKey.userMessage, 'AI service configuration needs attention. Please contact the administrator.');

  const safety = classifyGeminiError(new Error('Blocked by safety policy: SAFETY'));
  assert.equal(safety.code, 'SAFETY_BLOCKED');
  assert.equal(safety.retryable, false);

  const server503 = classifyGeminiError(new Error('503 Service Unavailable'));
  assert.equal(server503.code, 'UPSTREAM_UNAVAILABLE');
  assert.equal(server503.httpStatus, 503);
  assert.equal(server503.retryable, true);
});

test('extractStreamChunkDetails reads text parts, excludes thought parts, and captures safety blocks + usage', () => {
  const details = extractStreamChunkDetails({
    candidates: [
      {
        finishReason: 'STOP',
        content: {
          parts: [
            { thought: true, text: 'Internal thinking should never leak.' },
            { text: 'Aanya: "Hey! ' },
            { text: 'Kya haal hai?"' },
          ],
        },
      },
    ],
    usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 35, totalTokenCount: 155 },
  });
  assert.equal(details.text, 'Aanya: "Hey! Kya haal hai?"');
  assert.equal(details.finishReason, 'STOP');
  assert.equal(details.isSafetyBlocked, false);
  assert.deepEqual(details.usage, { promptTokens: 120, outputTokens: 35, totalTokens: 155 });

  const blocked = extractStreamChunkDetails({
    promptFeedback: { blockReason: 'PROHIBITED_CONTENT' },
    candidates: [{ finishReason: 'SAFETY' }],
  });
  assert.equal(blocked.isSafetyBlocked, true);
  assert.equal(blocked.blockReason, 'PROHIBITED_CONTENT');
});

test('GeminiRequestManager prevents duplicate in-flight keys, prioritizes high-priority chat over low-priority tasks, and trips quota circuit breaker', async () => {
  const mgr = new GeminiRequestManager({
    primaryModel: 'gemini-3.5-flash-lite',
    fallbackModel: 'gemini-4-hydrogen',
    transcribeModel: 'gemini-3.5-transcribe',
    apiKeyConfigured: true,
    maxConcurrent: 1,
    minSpacingMs: 5,
  });

  // 1. Duplicate protection
  let releaseFirst!: () => void;
  let markFirstStarted!: () => void;
  const firstStarted = new Promise<void>((r) => {
    markFirstStarted = r;
  });
  const firstPending = mgr.schedule({ priority: 'high', dedupeKey: 'conv_1' }, async () => {
    markFirstStarted();
    await new Promise<void>((r) => {
      releaseFirst = r;
    });
    return 'ok';
  });

  await firstStarted;
  await assert.rejects(
    () => mgr.schedule({ priority: 'high', dedupeKey: 'conv_1' }, async () => 'dup'),
    /already being generated/i,
  );
  releaseFirst();
  assert.equal(await firstPending, 'ok');

  // 2. Priority ordering (high jumps ahead of queued low)
  const order: string[] = [];
  let releaseGate!: () => void;
  let markGateStarted!: () => void;
  const gateStarted = new Promise<void>((r) => {
    markGateStarted = r;
  });
  const gate = mgr.schedule({ priority: 'high' }, async () => {
    markGateStarted();
    await new Promise<void>((r) => {
      releaseGate = r;
    });
  });
  await gateStarted;
  const lowTask = mgr.schedule({ priority: 'low' }, async () => order.push('low'));
  const highTask = mgr.schedule({ priority: 'high' }, async () => order.push('high'));
  releaseGate();
  await Promise.all([gate, lowTask, highTask]);
  assert.deepEqual(order, ['high', 'low']);

  // 3. Quota exhaustion breaker halts subsequent calls and diagnostics never leak keys
  const quotaClassified = classifyGeminiError(new Error('429 exceeded your current quota'));
  mgr.recordFailure({
    endpoint: '/api/chat/stream',
    model: 'gemini-3.5-flash-lite',
    durationMs: 210,
    retryCount: 0,
    classified: quotaClassified,
  });
  assert.equal(mgr.isQuotaBreakerOpen(), true);
  await assert.rejects(
    () => mgr.schedule({ priority: 'high' }, async () => 'should-not-run'),
    /quota exhausted/i,
  );
  const diag = mgr.getDiagnostics();
  assert.equal(diag.connectionStatus, 'quota_exhausted');
  assert.equal(diag.quotaErrorsCount, 1);
  assert.equal(diag.recentEvents.length, 1);
});

test('formatClientApiError hides admin internals from regular users and exposes sanitized admin diagnostics to admin', () => {
  const regularMsg = formatClientApiError(new Error('API_KEY_INVALID'), { isAdmin: false });
  assert.equal(regularMsg, 'AI service configuration needs attention. Please contact the administrator.');

  const adminMsg = formatClientApiError(new Error('API_KEY_INVALID'), {
    isAdmin: true,
    code: 'INVALID_API_KEY',
    adminDetail: 'Missing GEMINI_API_KEY in Settings > Secrets.',
  });
  assert.match(adminMsg, /Admin Diagnostic:/);
  assert.match(adminMsg, /Settings > Secrets/);
});
