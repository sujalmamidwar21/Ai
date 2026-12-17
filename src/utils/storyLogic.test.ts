import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FEMALE_CHARACTERS } from '../data/characters';
import { CURATED_STORIES, ALL_STORY_ENDINGS } from '../data/stories';
import {
  buildCharacterSystemPrompt,
  computeNextChapter,
  computeRelationshipStatus,
  detectLanguage,
  filterAndSearchCharacters,
  filterCharacterMemories,
  parseBoundedTagList,
  sanitizeDialogueOnly,
  sanitizeSoundtrack,
  sanitizeStreamingDialoguePreview,
  selectRelevantMemories,
  shouldTriggerPostTurnMemory,
  STRICT_DIALOGUE_SYSTEM_INSTRUCTION,
  validateCustomCharacterInput,
} from './storyLogic';

test('catalogue ships 60 unique female-only characters all aged 18+ with 60 unique portraits and dialogue-only openings', () => {
  assert.equal(DEFAULT_FEMALE_CHARACTERS.length, 60);
  const names = new Set<string>();
  const personalities = new Set<string>();
  const portraits = new Set<string>();

  for (const ch of DEFAULT_FEMALE_CHARACTERS) {
    assert.equal(ch.gender, 'female', `Character ${ch.name} must be female`);
    assert.ok(ch.age >= 18, `Character ${ch.name} must be 18+`);
    assert.ok(!names.has(ch.name), `Duplicate character name: ${ch.name}`);
    assert.ok(!personalities.has(ch.personality), `Duplicate personality on ${ch.name}`);
    assert.ok(ch.profileImage && ch.profileImage.trim().length > 0, `Missing profile image on ${ch.name}`);
    assert.ok(!portraits.has(ch.profileImage), `Duplicated profile image on ${ch.name}`);
    // Every character opening must strictly follow Name: "Dialogue" with zero asterisks or narration paragraphs
    assert.doesNotMatch(ch.firstMessage, /\*[^*]+\*/, `Asterisk narration found on ${ch.name}`);
    const lines = ch.firstMessage.split(/\n+/).filter(Boolean);
    assert.ok(lines.length >= 1, `Empty opening dialogue on ${ch.name}`);
    for (const line of lines) {
      assert.match(line, /^[A-Za-z][A-Za-z\s—.'-]{0,36}:\s*"[^"]+"$/, `Non-dialogue line on ${ch.name}: ${line}`);
    }
    names.add(ch.name);
    personalities.add(ch.personality);
    portraits.add(ch.profileImage);
  }
  assert.equal(portraits.size, 60, 'All 60 female characters must have distinct portraits');
});

test('curated stories reference only valid female characters, support 10 endings, and open with dialogue only', () => {
  assert.equal(ALL_STORY_ENDINGS.length, 10);
  const validIds = new Set(DEFAULT_FEMALE_CHARACTERS.map((c) => c.id));
  for (const story of CURATED_STORIES) {
    assert.ok(story.characterIds.length >= 1);
    for (const cid of story.characterIds) {
      assert.ok(validIds.has(cid), `Unknown character ${cid} in story ${story.title}`);
    }
    const lines = story.openingDialogue.split(/\n+/).filter(Boolean);
    for (const line of lines) {
      assert.match(line, /^[A-Za-z][A-Za-z\s—.'-]{0,36}:\s*"[^"]+"$/, `Narration found in story ${story.title}: ${line}`);
    }
  }
});

test('sanitizeDialogueOnly strips narration, actions, facial descriptions, asterisks, and preserves single & multi-character spoken dialogue', () => {
  const mixed = `She smiles warmly.\nShe looks at you and her eyes shine with affection.\n*leans closer softly*\nAanya: "Main bachpan se sirf tumse pyaar karti aayi hoon."`;
  const cleaned = sanitizeDialogueOnly(mixed, ['Aanya']);
  assert.equal(cleaned, 'Aanya: "Main bachpan se sirf tumse pyaar karti aayi hoon."');
  assert.doesNotMatch(cleaned, /smiles|looks|eyes shine|leans|\*/i);

  const inlineNarration = `Aanya: She smiles and whispers "Hey! *giggles* Kya kar rahe ho?"`;
  assert.equal(sanitizeDialogueOnly(inlineNarration, ['Aanya']), 'Aanya: "Hey! Kya kar rahe ho?"');

  const bodyNarration = `Her eyes shine softly.\nAanya's face turns bright red.\nAanya: "Tum sach mein bahut sweet ho."`;
  assert.equal(sanitizeDialogueOnly(bodyNarration, ['Aanya']), 'Aanya: "Tum sach mein bahut sweet ho."');

  const groupMixed = `The room becomes silent as everyone stares.\nAanya: "Tum yahan kya kar rahe ho?"\nKiara laughs and waves her hand.\nKiara: "Main bhi isi se milne aayi hoon!"\nRiya: "Tum dono phir se shuru ho gayi?"`;
  const groupCleaned = sanitizeDialogueOnly(groupMixed, ['Aanya', 'Kiara', 'Riya']);
  assert.equal(
    groupCleaned,
    'Aanya: "Tum yahan kya kar rahe ho?"\n\nKiara: "Main bhi isi se milne aayi hoon!"\n\nRiya: "Tum dono phir se shuru ho gayi?"',
  );

  const rawDirectSpeech = 'Achha ji! Mujhse baat karna itna pasand hai?';
  assert.equal(sanitizeDialogueOnly(rawDirectSpeech, ['Aanya']), 'Aanya: "Achha ji! Mujhse baat karna itna pasand hai?"');

  const streamPreview = sanitizeStreamingDialoguePreview(
    'She smiles softly.\n*blushes*\nAanya: "Main bachpan se sirf tumse',
    ['Aanya'],
  );
  assert.equal(streamPreview, 'Aanya: "Main bachpan se sirf tumse"');
});

test('validateCustomCharacterInput enforces required fields, 18+ age, and blueprint limits', () => {
  const invalid = validateCustomCharacterInput({
    name: '',
    age: 16,
    category: 'romance',
    profileImage: '',
    imagineStyle: 'velvet_noir',
    personality: 'x',
    background: '',
    appearance: '',
    relationshipType: '',
    speakingStyle: '',
    interestsText: '',
    likesText: '',
    dislikesText: '',
    openingDialogue: '',
    storySetting: '',
    aiInstructions: '',
    visibility: 'private',
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.name);
  assert.ok(invalid.errors.age);
  assert.ok(invalid.errors.personality);
  assert.ok(invalid.errors.background);
  assert.ok(invalid.errors.openingDialogue);

  const valid = validateCustomCharacterInput({
    name: 'Kavita',
    age: 24,
    category: 'romance',
    profileImage: '',
    imagineStyle: 'golden_dusk',
    personality: 'Warm, creative, thoughtful architect with a bright laugh.',
    background: 'Met during an evening monsoon train commute in Pune.',
    appearance: 'Curly dark hair, silver earrings, warm hazel eyes.',
    relationshipType: 'Girlfriend',
    speakingStyle: 'Playful Hinglish and warm English.',
    interestsText: 'Sketching, Chai, Indie Films',
    likesText: 'Rain, Coffee',
    dislikesText: 'Traffic',
    openingDialogue: 'Kavita: "Saved you a spot—how was your day?"',
    storySetting: 'Monsoon train platform at twilight.',
    aiInstructions: 'Stay heartfelt and witty.',
    visibility: 'private',
  });
  assert.equal(valid.valid, true);
  assert.deepEqual(parseBoundedTagList('Sketching, Chai, , Indie Films'), ['Sketching', 'Chai', 'Indie Films']);
});

test('detectLanguage recognizes English, Hindi, Marathi, and Hinglish', () => {
  assert.equal(detectLanguage('Hey Aanya, how was your evening?'), 'English');
  assert.equal(detectLanguage('तुम कैसे हो, आज बहुत बारिश हो रही है'), 'Hindi');
  assert.equal(detectLanguage('तू कशी आहेस? आज खूप मस्त पाऊस आहे'), 'Marathi');
  assert.equal(detectLanguage('Arre yaar kya baat hai, chalo chai peete hain'), 'Hinglish');
});

test('selectRelevantMemories prioritizes keyword match and importance', () => {
  const memories = Array.from({ length: 12 }, (_, idx) => ({
    id: `m${idx}`,
    userId: 'u1',
    characterId: 'aanya',
    category: 'event' as const,
    title: idx === 9 ? 'Monsoon Promise' : `Note ${idx}`,
    content: idx === 9 ? 'Promised to visit Marine Drive together in monsoon rain.' : `Routine note ${idx}`,
    importance: idx === 9 ? 5 : 2,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: `2026-01-${String(idx + 1).padStart(2, '0')}T00:00:00Z`,
  }));

  const selected = selectRelevantMemories(memories, 'Do you remember our Marine Drive monsoon promise?', 5);
  assert.equal(selected.length, 5);
  assert.equal(selected[0].id, 'm9');
});

test('buildCharacterSystemPrompt and sanitizers enforce compact 45-65 word single dialogue paragraph with character name only once', () => {
  const singlePrompt = buildCharacterSystemPrompt({
    characters: [DEFAULT_FEMALE_CHARACTERS[0]],
    userName: 'Aarav',
    memories: [],
    relationshipStatus: computeRelationshipStatus(65),
    currentChapter: 2,
    language: 'auto',
    detectedLanguage: 'Hinglish',
    narrativeLength: 'balanced',
    adultModeEnabled: false,
  });

  assert.ok(singlePrompt.includes(STRICT_DIALOGUE_SYSTEM_INSTRUCTION));
  assert.match(singlePrompt, /45 to 65 words/i);
  assert.match(singlePrompt, /ONLY ONCE at the very start/i);
  assert.match(singlePrompt, /Respond naturally in Hinglish/);
  assert.match(singlePrompt, /Deep Romantic Bond/);
  assert.match(singlePrompt, /NEVER use asterisks/i);
  assert.match(singlePrompt, /She smiles/);
  assert.match(singlePrompt, /her eyes shine/);

  // Repeated character name before every sentence MUST collapse into ONE flowing paragraph with name ONLY ONCE
  const wrongRepeated = [
    'Aanya: "Hello."',
    'Aanya: "Kya kar rahe ho?"',
    'She smiles softly.',
    'Aanya: "Mujhe batao."',
  ].join('\n');
  const mergedSingle = sanitizeDialogueOnly(wrongRepeated, ['Aanya']);
  assert.equal(mergedSingle, 'Aanya: "Hello. Kya kar rahe ho? Mujhe batao."');
  assert.equal((mergedSingle.match(/Aanya:/g) || []).length, 1);

  // Streaming preview also coalesces repeated same-speaker prefixes seamlessly
  const mergedStream = sanitizeStreamingDialoguePreview(
    'Aanya: "Hello."\nAanya: "Kya kar rahe ho?"\nAanya: "Mujhe batao',
    ['Aanya'],
  );
  assert.equal(mergedStream, 'Aanya: "Hello. Kya kar rahe ho? Mujhe batao"');
  assert.equal((mergedStream.match(/Aanya:/g) || []).length, 1);

  // Multi-character chats coalesce consecutive same-speaker lines while keeping distinct speakers separate
  const groupRepeated = [
    'Aanya: "Arre suno!"',
    'Aanya: "Movie ka plan pakka hai na?"',
    'Kiara: "Haan bilkul!"',
    'Kiara: "Popcorn meri taraf se."',
  ].join('\n');
  const mergedGroup = sanitizeDialogueOnly(groupRepeated, ['Aanya', 'Kiara']);
  assert.equal(
    mergedGroup,
    'Aanya: "Arre suno! Movie ka plan pakka hai na?"\n\nKiara: "Haan bilkul! Popcorn meri taraf se."',
  );
});

test('filterAndSearchCharacters filters by category, adult flag, and query', () => {
  const comedyOnly = filterAndSearchCharacters(DEFAULT_FEMALE_CHARACTERS, { category: 'comedy' });
  assert.equal(comedyOnly.length, 10);

  const nonAdult = filterAndSearchCharacters(DEFAULT_FEMALE_CHARACTERS, { includeAdult: false });
  assert.equal(nonAdult.length, 55);

  const searchMaya = filterAndSearchCharacters(DEFAULT_FEMALE_CHARACTERS, { query: 'detective' });
  assert.ok(searchMaya.some((c) => c.id === 'maya'));
});

test('sanitizeSoundtrack clamps tempo and filters invalid melody tokens', () => {
  const track = sanitizeSoundtrack(
    {
      title: 'Midnight Rain',
      tempo: 999,
      chords: ['Am', 'F'],
      melody: ['A4', 'INVALID', 'C5'],
    },
    'u1',
    'Romantic rain piano',
  );
  assert.equal(track.tempo, 180);
  assert.deepEqual(track.melody, ['A4', 'C5']);
});

test('filterCharacterMemories isolates solo character memories from other characters and curated stories', () => {
  const allMemories = [
    {
      id: 'mem_aanya_solo',
      userId: 'u1',
      characterId: 'aanya',
      conversationId: 'conv_aanya_1',
      category: 'promise' as const,
      title: 'Coffee date',
      content: 'Met at Bandra cafe',
      importance: 4,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'mem_kiara_solo',
      userId: 'u1',
      characterId: 'kiara',
      conversationId: 'conv_kiara_1',
      category: 'event' as const,
      title: 'Concert',
      content: 'Acoustic show',
      importance: 4,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'mem_story_1',
      userId: 'u1',
      characterId: 'aanya',
      conversationId: 'storyconv_rain_1',
      category: 'timeline' as const,
      title: 'Story Chapter 2',
      content: 'Shared umbrella in story',
      importance: 5,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ];

  const aanyaSolo = filterCharacterMemories(allMemories, {
    id: 'conv_aanya_1',
    characterId: 'aanya',
  });
  assert.deepEqual(aanyaSolo.map((m) => m.id), ['mem_aanya_solo']);

  const storyOnly = filterCharacterMemories(allMemories, {
    id: 'storyconv_rain_1',
    characterId: 'aanya',
    storyId: 'rain_story',
    isMultiCharacter: true,
    participantIds: ['aanya', 'kiara'],
  });
  assert.deepEqual(storyOnly.map((m) => m.id), ['mem_story_1']);
});

test('computeNextChapter progresses consistently and shouldTriggerPostTurnMemory triggers on turn 1 and even user turns', () => {
  assert.equal(computeNextChapter(1, 5, 4), 1);
  assert.equal(computeNextChapter(1, 5, 8), 2);
  assert.equal(computeNextChapter(3, 5, 8), 3);
  assert.equal(computeNextChapter(3, 4, 99), 4);

  assert.equal(
    shouldTriggerPostTurnMemory([{ role: 'assistant' }, { role: 'user' }]),
    true,
  );
  assert.equal(
    shouldTriggerPostTurnMemory([
      { role: 'assistant' },
      { role: 'user' },
      { role: 'assistant' },
      { role: 'user' },
    ]),
    true,
  );
  assert.equal(
    shouldTriggerPostTurnMemory([
      { role: 'assistant' },
      { role: 'user' },
      { role: 'assistant' },
      { role: 'user' },
      { role: 'assistant' },
      { role: 'user' },
    ]),
    false,
  );
});
