import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf-8'));
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

  const expectedCollections = [
    '/users/{userId}',
    '/userPreferences/{userId}',
    '/characters/{characterId}',
    '/stories/{storyId}',
    '/conversations/{conversationId}',
    '/memories/{memoryId}',
    '/storyProgress/{progressId}',
    '/favourites/{favouriteId}',
    '/soundtracks/{soundtrackId}',
    '/characterImages/{characterId}',
  ];

  for (const col of expectedCollections) {
    assert.ok(blueprint.firestore[col], `Missing ${col} in firebase-blueprint.json`);
    assert.ok(rules.includes(`match ${col}`), `Missing match ${col} in firestore.rules`);
  }
  assert.ok(rules.includes('match /messages/{messageId}'), 'Missing nested messages subcollection rule');
});

test('Dirty Dozen security invariants are enforced in firestore.rules', () => {
  const rules = fs.readFileSync(rulesPath, 'utf-8');

  // 1. Shadow field guard via hasOnly
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  // 2. Female-only and 18+ enforcement
  assert.match(rules, /data\.gender == 'female'/);
  assert.match(rules, /data\.age >= 18/);
  // 3. Verified email requirement for writes
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  // 4. Master gate on messages subcollection
  assert.match(rules, /get\(\/databases\/\$\(database\)\/documents\/conversations\/\$\(conversationId\)\)\.data\.userId == request\.auth\.uid/);
  // 5. Server timestamp integrity
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // 6. Strict list query enforcement (no blanket allow list: if isSignedIn();)
  assert.doesNotMatch(rules, /allow list:\s*if\s*isSignedIn\(\)\s*;/);
  // 7. Users collection PII isolation
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
});
