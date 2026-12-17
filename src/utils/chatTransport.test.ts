import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRetryDelayMs,
  isClientTransportDrop,
  isTransientError,
  normalizeConversationContents,
  parseSseBuffer,
} from './chatTransport.ts';

test('normalizeConversationContents deduplicates trailing user turn and merges consecutive same-role turns', () => {
  const history = [
    { role: 'model' as const, text: 'Aanya smiles softly.' },
    { role: 'user' as const, text: 'Hey Aanya!' },
    { role: 'user' as const, text: 'I brought chai.' },
  ];

  const normalized = normalizeConversationContents(history, 'I brought chai.');
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].role, 'model');
  assert.equal(normalized[1].role, 'user');
  assert.equal(normalized[1].parts[0].text, 'Hey Aanya!\n\nI brought chai.');
});

test('normalizeConversationContents enforces maxTurns and maxCharsPerTurn bounds', () => {
  const longHistory = Array.from({ length: 30 }, (_, i) => ({
    role: i % 2 === 0 ? ('user' as const) : ('model' as const),
    text: `Turn ${i}: ${'x'.repeat(500)}`,
  }));

  const normalized = normalizeConversationContents(longHistory, 'Latest reply', {
    maxTurns: 8,
    maxCharsPerTurn: 100,
  });

  assert.ok(normalized.length <= 9);
  assert.ok(normalized.every((t) => t.parts[0].text.length <= 200));
  assert.equal(normalized[normalized.length - 1].parts[0].text, 'Latest reply');
});

test('parseSseBuffer parses multiple chunks, ignores heartbeats, and preserves incomplete remainder', () => {
  const raw =
    ': keep-alive\n\n' +
    'data: {"chunk":"Hello "}\n\n' +
    'data: {"chunk":"world!"}\r\n\r\n' +
    'data: {"done":true}\n\n' +
    'data: {"chunk":"incomp';

  const { events, remainder } = parseSseBuffer(raw);
  assert.equal(events.length, 3);
  assert.equal(events[0].chunk, 'Hello ');
  assert.equal(events[1].chunk, 'world!');
  assert.equal(events[2].done, true);
  assert.equal(remainder, 'data: {"chunk":"incomp');
});

test('isTransientError classifies retryable network/5xx/429 errors vs non-retryable quota/auth errors', () => {
  assert.equal(isTransientError(new Error('503 Service Unavailable')), true);
  assert.equal(isTransientError(new Error('429 RESOURCE_EXHAUSTED')), true);
  assert.equal(isTransientError(new Error('fetch failed: ECONNRESET')), true);
  assert.equal(isTransientError(new Error('429 You exceeded your current quota')), false);
  assert.equal(isTransientError(new Error('AI service usage limit reached')), false);
  assert.equal(isTransientError(new Error('403 PERMISSION_DENIED')), false);
  assert.equal(isTransientError(new Error('API_KEY_INVALID')), false);
  assert.equal(isTransientError(new Error('GEMINI_API_KEY is not configured')), false);
});

test('isClientTransportDrop only retries pure browser network drops and avoids amplifying 429 or quota errors', () => {
  assert.equal(isClientTransportDrop(new TypeError('Failed to fetch')), true);
  assert.equal(isClientTransportDrop(new Error('NetworkError when attempting to fetch resource')), true);
  assert.equal(isClientTransportDrop(new Error('429 AI is currently busy')), false);
  assert.equal(isClientTransportDrop(new Error('AI service usage limit reached')), false);
  assert.equal(isClientTransportDrop(new Error('Please wait for the current reply')), false);
});

test('computeRetryDelayMs grows exponentially and respects max cap', () => {
  assert.equal(computeRetryDelayMs(0, 300, 2000), 300);
  assert.equal(computeRetryDelayMs(1, 300, 2000), 600);
  assert.equal(computeRetryDelayMs(2, 300, 2000), 1200);
  assert.equal(computeRetryDelayMs(5, 300, 2000), 2000);
});
