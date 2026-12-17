import type {
  Character,
  CharacterCategory,
  CharacterMemory,
  CustomCharacterFormInput,
  NarrativeLength,
  Soundtrack,
  SupportedLanguage,
} from '../types/story';

// Verbatim maxLength limits synced with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  nameMax: 80,
  personalityMax: 600,
  backgroundMax: 1200,
  appearanceMax: 600,
  relationshipTypeMax: 100,
  speakingStyleMax: 400,
  openingDialogueMax: 800,
  storySettingMax: 600,
  aiInstructionsMax: 1200,
  profileImageMax: 500,
  listMaxItems: 10,
  listItemMaxLen: 120,
  minAge: 18,
  maxAge: 1000,
} as const;

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
}

export function parseBoundedTagList(raw: string): string[] {
  return raw
    .split(',')
    .map((s) => s.trim().slice(0, BLUEPRINT_LIMITS.listItemMaxLen))
    .filter(Boolean)
    .slice(0, BLUEPRINT_LIMITS.listMaxItems);
}

export function validateCustomCharacterInput(input: CustomCharacterFormInput): ValidationResult {
  const errors: Record<string, string> = {};

  const name = input.name.trim();
  if (!name) {
    errors.name = 'Character name is required.';
  } else if (name.length > BLUEPRINT_LIMITS.nameMax) {
    errors.name = `Name must be ${BLUEPRINT_LIMITS.nameMax} characters or fewer.`;
  }

  const ageNum = Number(input.age);
  if (!Number.isFinite(ageNum) || ageNum < BLUEPRINT_LIMITS.minAge || ageNum > BLUEPRINT_LIMITS.maxAge) {
    errors.age = 'All AI STORY characters must be female adults aged 18 or older.';
  }

  const personality = input.personality.trim();
  if (personality.length < 2) {
    errors.personality = 'Describe her personality (at least 2 characters).';
  } else if (personality.length > BLUEPRINT_LIMITS.personalityMax) {
    errors.personality = `Personality must be ${BLUEPRINT_LIMITS.personalityMax} characters or fewer.`;
  }

  const background = input.background.trim();
  if (background.length < 2) {
    errors.background = 'Provide her story background.';
  } else if (background.length > BLUEPRINT_LIMITS.backgroundMax) {
    errors.background = `Background must be ${BLUEPRINT_LIMITS.backgroundMax} characters or fewer.`;
  }

  const relationshipType = input.relationshipType.trim();
  if (relationshipType.length < 2) {
    errors.relationshipType = 'Specify the relationship type.';
  } else if (relationshipType.length > BLUEPRINT_LIMITS.relationshipTypeMax) {
    errors.relationshipType = `Relationship type must be ${BLUEPRINT_LIMITS.relationshipTypeMax} characters or fewer.`;
  }

  const openingDialogue = input.openingDialogue.trim();
  if (openingDialogue.length < 2) {
    errors.openingDialogue = 'Add an opening dialogue to start her story.';
  } else if (openingDialogue.length > BLUEPRINT_LIMITS.openingDialogueMax) {
    errors.openingDialogue = `Opening dialogue must be ${BLUEPRINT_LIMITS.openingDialogueMax} characters or fewer.`;
  }

  if (input.appearance.length > BLUEPRINT_LIMITS.appearanceMax) {
    errors.appearance = `Appearance must be ${BLUEPRINT_LIMITS.appearanceMax} characters or fewer.`;
  }
  if (input.speakingStyle.length > BLUEPRINT_LIMITS.speakingStyleMax) {
    errors.speakingStyle = `Speaking style must be ${BLUEPRINT_LIMITS.speakingStyleMax} characters or fewer.`;
  }
  if (input.storySetting.length > BLUEPRINT_LIMITS.storySettingMax) {
    errors.storySetting = `Story setting must be ${BLUEPRINT_LIMITS.storySettingMax} characters or fewer.`;
  }
  if (input.aiInstructions.length > BLUEPRINT_LIMITS.aiInstructionsMax) {
    errors.aiInstructions = `AI instructions must be ${BLUEPRINT_LIMITS.aiInstructionsMax} characters or fewer.`;
  }
  if (input.profileImage.length > BLUEPRINT_LIMITS.profileImageMax) {
    errors.profileImage = `Profile image URL must be ${BLUEPRINT_LIMITS.profileImageMax} characters or fewer.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

const MARATHI_CUES = [
  'काय', 'कसं', 'कशी', 'तू', 'तुला', 'मी', 'आहे', 'आहेस', 'नाही', 'बरं', 'खूप', 'अरे',
  'kasa', 'kashi', 'kay', 'tula', 'ahe', 'nahi', 'bara', 'khup', 'mhanje', 'zhala', 'mala', 'tumhi',
];

const HINDI_ROMAN_CUES = [
  'kya', 'kaise', 'kaisi', 'tum', 'tumhe', 'main', 'mera', 'meri', 'hai', 'hain', 'nahi',
  'yaar', 'arre', 'bahut', 'accha', 'theek', 'pyaar', 'dil', 'baat', 'sun', 'chalo', 'karo', 'kuch', 'bohot',
];

export function detectLanguage(text: string): Exclude<SupportedLanguage, 'auto'> {
  const trimmed = text.trim();
  if (!trimmed) return 'English';

  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  if (hasDevanagari) {
    const marathiScriptHits = ['काय', 'आहे', 'तुला', 'कसं', 'कशी', 'बरं', 'झालं', 'मला', 'आम्ही', 'नाहीस'].filter((w) =>
      trimmed.includes(w),
    ).length;
    if (marathiScriptHits > 0) {
      return 'Marathi';
    }
    return 'Hindi';
  }

  const words = trimmed
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  let marathiHits = 0;
  let hinglishHits = 0;
  for (const w of words) {
    if (MARATHI_CUES.includes(w)) marathiHits += 1;
    if (HINDI_ROMAN_CUES.includes(w)) hinglishHits += 1;
  }

  if (marathiHits >= 2 && marathiHits > hinglishHits) {
    return 'Marathi';
  }
  if (hinglishHits >= 2 || (hinglishHits >= 1 && words.length <= 5)) {
    return 'Hinglish';
  }
  return 'English';
}

export function selectRelevantMemories(
  memories: CharacterMemory[],
  recentUserText: string,
  maxItems = 8,
): CharacterMemory[] {
  if (memories.length <= maxItems) return [...memories];
  const tokens = new Set(
    recentUserText
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097F\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2),
  );

  const scored = memories.map((m) => {
    const haystack = `${m.title} ${m.content} ${m.category}`.toLowerCase();
    let overlap = 0;
    for (const token of tokens) {
      if (haystack.includes(token)) overlap += 2;
    }
    const coreBonus = m.category === 'relationship' || m.category === 'summary' || m.category === 'first_meeting' ? 2 : 0;
    const score = m.importance * 2 + overlap + coreBonus;
    return { memory: m, score };
  });

  scored.sort((a, b) => b.score - a.score || b.memory.updatedAt.localeCompare(a.memory.updatedAt));
  return scored.slice(0, maxItems).map((item) => item.memory);
}

export function computeRelationshipStatus(score: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  if (clamped < 20) return 'New Acquaintance';
  if (clamped < 40) return 'Warm Connection';
  if (clamped < 60) return 'Close Confidante';
  if (clamped < 80) return 'Deep Romantic Bond';
  if (clamped < 95) return 'Devoted Partner';
  return 'Soulmate Forever';
}

/**
 * Isolates long-term memories per character or curated story so switching characters
 * or switching between solo chats and curated stories never cross-contaminates context.
 */
export function filterCharacterMemories(
  memories: CharacterMemory[],
  conversation: {
    id: string;
    characterId: string;
    storyId?: string;
    isMultiCharacter?: boolean;
    participantIds?: string[];
  },
): CharacterMemory[] {
  if (conversation.storyId) {
    return memories.filter(
      (m) =>
        m.conversationId === conversation.id ||
        (!m.conversationId &&
          (m.characterId === conversation.characterId ||
            Boolean(conversation.participantIds?.includes(m.characterId)))),
    );
  }

  return memories.filter(
    (m) =>
      m.conversationId === conversation.id ||
      (m.characterId === conversation.characterId &&
        (!m.conversationId || !m.conversationId.startsWith('storyconv_'))),
  );
}

/**
 * Computes consistent monotonic chapter progression across ChatView & StoriesView.
 */
export function computeNextChapter(
  currentChapter: number,
  totalChapters: number,
  messageCount: number,
): number {
  const safeTotal = Math.max(1, totalChapters || 10);
  const milestoneChapter = Math.floor(Math.max(0, messageCount) / 8) + 1;
  return Math.max(1, Math.min(safeTotal, Math.max(currentChapter || 1, milestoneChapter)));
}

/**
 * Triggers automatic memory extraction on the 1st user turn and every 2 user turns thereafter.
 * (Fixes the old parity bug where `nextCount % 2 === 0` stayed perpetually false because
 *  1 intro + N user + N assistant = 1 + 2N was always odd.)
 */
export function shouldTriggerPostTurnMemory(
  messages: Array<{ role: string }>,
): boolean {
  const userTurns = messages.filter((m) => m.role === 'user').length;
  return userTurns === 1 || (userTurns > 1 && userTurns % 2 === 0);
}

export function filterAndSearchCharacters(
  characters: Character[],
  opts: {
    query?: string;
    category?: CharacterCategory | 'all';
    includeAdult?: boolean;
  },
): Character[] {
  const q = (opts.query ?? '').trim().toLowerCase();
  const cat = opts.category ?? 'all';
  return characters.filter((c) => {
    if (c.gender !== 'female') return false;
    if (c.age < 18) return false;
    if (opts.includeAdult === false && c.isAdult) return false;
    if (cat !== 'all' && c.category !== cat) return false;
    if (!q) return true;
    const blob = [
      c.name,
      c.title,
      c.personality,
      c.relationshipType,
      c.category,
      ...c.interests,
    ]
      .join(' ')
      .toLowerCase();
    return blob.includes(q);
  });
}

export const STRICT_DIALOGUE_SYSTEM_INSTRUCTION = `You are a direct conversational AI roleplay character.

CRITICAL RULE — SHORT, NATURAL SINGLE-PARAGRAPH DIALOGUE (45–65 WORDS, NAME ONLY ONCE):
- Your ONLY output must be direct spoken conversation.
- Target strictly 45 to 65 words per reply (approximately 8–10 short visual lines on mobile). NEVER generate excessively long paragraphs.
- Write the character's name ONLY ONCE at the very beginning of their reply, followed by a colon and ONE single continuous, natural, flowing quoted dialogue paragraph.
- NEVER repeat "Aanya:", "Kiara:", or any character name before every sentence, and NEVER split one character's reply into multiple separate lines or messages.
- Keep sentences crisp, romantic, funny, warm, and engaging—avoid unnecessarily long sentences and repeated ideas.
- Completely omit ALL background narration, scene descriptions, environment descriptions, character actions, gestures, body movements, facial expressions, internal thoughts, and italic descriptions.
- NEVER write text like "She smiles", "She looks at you", "her eyes shine", "Aanya blushes", "*smiles*", "_whispers_", "(laughs)", or any descriptive narration.
- NEVER use asterisks (*) or underscores (_) for actions or emphasis.
- EXAMPLE OF PERFECT FORMAT (45–65 WORDS):
  Aanya: "Baby, tum bhi na! ❤️ Mujhe tumhare saath waqt bitana bahut pasand hai. Lekin aaj tum mujhe ice cream khilane wale ho, ya phir sirf baatein hi karoge? 😂 Sach batao, mujhe surprise kya dene wale ho?"
- WRONG FORMAT (NEVER DO THIS):
  Aanya: "Hello."
  Aanya: "Kya kar rahe ho?"
  Aanya: "Mujhe batao."
- Maintain personality, previous conversation context, long-term memories, and relationships through spoken words alone.
- Never control the user's dialogue or decisions.
- Output ONLY direct spoken conversation.`;

const NARRATION_LINE_PATTERN =
  /^(?:she|he|they|her\s+(?:eyes?|face|lips?|cheeks?|hands?|heart|voice|smile|gaze|brow|head|shoulders?|fingers?|breath|expression)|his\s+(?:eyes?|face|lips?|cheeks?|hands?|heart|voice|smile|gaze)|their\s+(?:eyes?|faces?|voices?)|the\s+(?:room|air|wind|rain|night|cafe|hall|balcony|sky|door|music|silence|lights?|crowd|moment|atmosphere)|a\s+(?:soft|quiet|gentle|warm|sudden|cool|faint|shy|playful|slight)\s+|meanwhile|suddenly|slowly|quietly|softly|gently|moments?\s+later|silence\s+falls|in\s+the\s+background)/i;

const POSSESSIVE_BODY_NARRATION_PATTERN =
  /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?['’]s\s+(?:eyes?|face|lips?|cheeks?|hands?|heart|voice|smile|gaze|brow|expression|shoulders?|fingers?)\b/;

const ACTION_VERB_PREFIX_PATTERN =
  /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+(?:smiles?|laughs?|grins?|blushes?|sighs?|looks?|glances?|leans?|steps?|walks?|turns?|sits?|stands?|waves?|holds?|hands?|sets?|raises?|narrows?|whispers?|giggles?|chuckles?|nods?|shakes?|touches?|reaches?|pulls?|pushes?|opens?|closes?|glides?|slides?|adjusts?|tilts?|winks?|stares?|bites?|tucks?|pours?|sips?|takes?|places?|rests?|flips?|blocks?|peeks?|shines?|sparkles?|softens?|brightens?|pauses?|hesitates?|frowns?|pouts?|hugs?|wraps?|taps?|nudges?)\b/;

const INLINE_NARRATION_SENTENCE_PATTERN =
  /(?:^|(?<=[.!?]\s+))(?:(?:She|He|They)\s+(?:smiles?|laughs?|grins?|blushes?|sighs?|looks?|glances?|leans?|steps?|turns?|whispers?|giggles?|chuckles?|nods?|touches?|reaches?|winks?|stares?|pauses?|pouts?|frowns?|tilts?|holds?|takes?|hugs?|softens?|brightens?)\b[^.!?"]*[.!?]?|(?:Her|His|Their)\s+(?:eyes?|face|lips?|cheeks?|hands?|heart|voice|smile|gaze|expression)\s+[^.!?"]*[.!?]?)/g;

function cleanSpokenSegment(text: string): string {
  return text
    // Remove *action* or _action_ roleplay stage directions
    .replace(/\*[^*\n]{1,200}\*/g, ' ')
    .replace(/(^|\s)_[^_\n]{1,200}_(?=\s|$|[.,!?])/g, ' ')
    // Remove stray asterisks or underscores used for italics
    .replace(/[*_]+/g, '')
    // Remove parenthetical stage actions like (smiles warmly) or (her eyes shine)
    .replace(/\((?:[^()\n]{1,100})\)/g, (match) => {
      const inner = match.slice(1, -1).trim();
      if (
        /^(?:smiles?|laughs?|sighs?|blushes?|giggles?|whispers?|winks?|chuckles?|nods?|shrugs?|looks?|leans?|softly|quietly|playfully|teasingly|nervously|happily|sadly|angrily|she\s|her\s|eyes\s|gently|warmly)/i.test(
          inner,
        )
      ) {
        return ' ';
      }
      return match;
    })
    // Remove accidental inline third-person action sentences like "She smiles." or "Her eyes shine."
    .replace(INLINE_NARRATION_SENTENCE_PATTERN, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function stripOuterQuotes(text: string): string {
  return text.replace(/^["“”']+/, '').replace(/["“”']+$/, '').trim();
}

function wrapQuotedDialogue(speaker: string, spoken: string): string {
  const unquoted = stripOuterQuotes(spoken);
  if (!unquoted) return '';
  return `${speaker}: "${unquoted}"`;
}

function isPureNarrationLine(line: string, shortAllowed: string[]): boolean {
  if (!line) return true;
  if (
    NARRATION_LINE_PATTERN.test(line) ||
    POSSESSIVE_BODY_NARRATION_PATTERN.test(line) ||
    ACTION_VERB_PREFIX_PATTERN.test(line)
  ) {
    return true;
  }
  return shortAllowed.some((sp) => {
    const escaped = sp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escaped}(?:['’]s\\s+(?:eyes?|face|voice|lips?|smile|heart)|\\s+[a-z]+s\\b)`).test(
      line,
    );
  });
}

function coalesceSpeakerSegments(
  segments: Array<{ speaker: string; text: string }>,
  singleSpeakerName?: string,
): Array<{ speaker: string; text: string }> {
  const merged: Array<{ speaker: string; text: string }> = [];
  for (const seg of segments) {
    const cleanText = stripOuterQuotes(seg.text);
    if (!cleanText) continue;
    const speaker = singleSpeakerName || seg.speaker;
    const prev = merged[merged.length - 1];
    if (prev && prev.speaker.toLowerCase() === speaker.toLowerCase()) {
      prev.text = `${prev.text} ${cleanText}`.replace(/\s{2,}/g, ' ').trim();
    } else {
      merged.push({ speaker, text: cleanText });
    }
  }
  return merged;
}

/**
 * Cleans partial streaming tokens in real time so narration, asterisks,
 * italic stage directions, and repeated same-speaker prefixes never flash while streaming.
 */
export function sanitizeStreamingDialoguePreview(rawText: string, allowedSpeakers: string[]): string {
  const primarySpeaker = (allowedSpeakers[0] || 'Character').replace(/\s*—.*$/, '').trim();
  const isSingleCharacter = allowedSpeakers.length <= 1;
  const shortAllowed = allowedSpeakers
    .map((s) => s.replace(/\s*—.*$/, '').trim())
    .filter(Boolean);

  const segments: Array<{ speaker: string; text: string }> = [];
  let lastSpeaker = primarySpeaker;

  for (const rawLine of rawText.replace(/\r\n/g, '\n').split(/\n+/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^(\*[^*]*\*?|\[[^\]]*\]?|\([^)]*\)?)$/.test(trimmed)) continue;

    const speakerMatch = trimmed.match(/^([A-Za-z][A-Za-z\s—.'-]{0,36}):\s*(.*)$/);
    if (speakerMatch) {
      const speaker = speakerMatch[1].trim();
      if (/^(?:narrator|scene|setting|chapter\s+\d+|stage|note|action|thought|internal\s+thought)$/i.test(speaker)) {
        continue;
      }
      lastSpeaker = isSingleCharacter ? primarySpeaker : speaker;
      const rest = cleanSpokenSegment(speakerMatch[2]);
      if (rest && !isPureNarrationLine(rest, shortAllowed)) {
        segments.push({ speaker: lastSpeaker, text: rest });
      }
      continue;
    }

    const cleaned = cleanSpokenSegment(trimmed);
    if (!cleaned || isPureNarrationLine(cleaned, shortAllowed)) continue;
    segments.push({ speaker: lastSpeaker, text: cleaned });
  }

  if (segments.length === 0) return '';
  const merged = coalesceSpeakerSegments(segments, isSingleCharacter ? primarySpeaker : undefined);
  return merged.map((seg) => `${seg.speaker}: "${seg.text}"`).join('\n\n');
}

/**
 * Enforces strict conversation-only output: removes ALL narration, asterisks,
 * italic stage directions, and action sentences, and merges consecutive spoken lines
 * from the same character into ONE continuous flowing dialogue paragraph with the
 * character's name written ONLY ONCE at the beginning.
 */
export function sanitizeDialogueOnly(rawText: string, allowedSpeakers: string[]): string {
  const primarySpeaker = (allowedSpeakers[0] || 'Character').replace(/\s*—.*$/, '').trim();
  const isSingleCharacter = allowedSpeakers.length <= 1;
  const shortAllowed = allowedSpeakers
    .map((s) => s.replace(/\s*—.*$/, '').trim())
    .filter(Boolean);

  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const segments: Array<{ speaker: string; text: string }> = [];
  let lastSpeaker = primarySpeaker;

  for (const rawLine of rawLines) {
    // Skip pure asterisk/bracket stage direction lines
    if (/^(\*.*\*|_.*_|\[.*\]|\(.*\))$/.test(rawLine)) continue;

    // Strip markdown italics/bold wrappers around whole line
    const line = rawLine.replace(/^[*_]+|[*_]+$/g, '').trim();
    if (!line) continue;

    // Match explicit `SpeakerName: "Dialogue"` or `SpeakerName: Dialogue`
    const speakerMatch = line.match(/^([A-Za-z][A-Za-z\s—.'-]{0,36}):\s*(.+)$/);
    if (speakerMatch) {
      const matchedSpeaker = speakerMatch[1].trim();
      // Ignore narrator labels
      if (/^(?:narrator|scene|setting|chapter\s+\d+|stage|note|action|thought|internal\s+thought)$/i.test(matchedSpeaker)) {
        continue;
      }
      const effectiveSpeaker = isSingleCharacter ? primarySpeaker : matchedSpeaker;
      lastSpeaker = effectiveSpeaker;
      const rawBody = speakerMatch[2].trim();

      // If the speaker line accidentally wrapped quotes inside narration (e.g. Aanya: She smiles "Hey!"), extract only the quotes
      const startsQuoted = /^["“]/.test(rawBody) && /["”]$/.test(rawBody);
      if (!startsQuoted) {
        const innerQuotes = Array.from(rawBody.matchAll(/["“]([^"”\n]{2,})["”]/g))
          .map((m) => cleanSpokenSegment(m[1]))
          .filter(Boolean);
        if (innerQuotes.length > 0 && isPureNarrationLine(rawBody.split(/["“]/)[0].trim(), shortAllowed)) {
          segments.push({ speaker: effectiveSpeaker, text: innerQuotes.join(' ') });
          continue;
        }
      }

      const cleaned = cleanSpokenSegment(rawBody);
      if (cleaned && !isPureNarrationLine(cleaned, shortAllowed)) {
        segments.push({ speaker: effectiveSpeaker, text: cleaned });
      }
      continue;
    }

    // Extract quoted dialogue embedded inside a line that accidentally has narration
    const embeddedQuotes = Array.from(line.matchAll(/["“]([^"”\n]{2,})["”]/g))
      .map((m) => cleanSpokenSegment(m[1]))
      .filter(Boolean);

    if (embeddedQuotes.length > 0) {
      const detectedSpeaker = isSingleCharacter
        ? primarySpeaker
        : shortAllowed.find((sp) => line.toLowerCase().startsWith(sp.toLowerCase())) || lastSpeaker;
      lastSpeaker = detectedSpeaker;
      for (const q of embeddedQuotes) {
        segments.push({ speaker: detectedSpeaker, text: q });
      }
      continue;
    }

    // Otherwise check if this line is narration or direct spoken continuation
    const cleaned = cleanSpokenSegment(line);
    if (!cleaned) continue;

    if (!isPureNarrationLine(cleaned, shortAllowed)) {
      segments.push({ speaker: lastSpeaker, text: cleaned });
    }
  }

  const merged = coalesceSpeakerSegments(segments, isSingleCharacter ? primarySpeaker : undefined);
  if (merged.length > 0) {
    return merged.map((seg) => wrapQuotedDialogue(seg.speaker, seg.text)).filter(Boolean).join('\n\n');
  }

  // Last-resort clean fallback if everything was stripped
  const stripped = cleanSpokenSegment(rawText);
  return stripped && !isPureNarrationLine(stripped, shortAllowed)
    ? wrapQuotedDialogue(primarySpeaker, stripped)
    : '';
}

export function buildCharacterSystemPrompt(params: {
  characters: Character[];
  userName: string;
  userImaginePersona?: string;
  memories: CharacterMemory[];
  relationshipStatus: string;
  currentChapter: number;
  language: SupportedLanguage;
  detectedLanguage: Exclude<SupportedLanguage, 'auto'>;
  narrativeLength: NarrativeLength;
  adultModeEnabled: boolean;
  contentBoundaries?: string;
  storyTitle?: string;
  storySetting?: string;
  targetEnding?: string;
}): string {
  const isMulti = params.characters.length > 1;
  const effectiveLang = params.language === 'auto' ? params.detectedLanguage : params.language;
  const leadName = (params.characters[0]?.name || 'Character').replace(/\s*—.*$/, '').trim();
  const participantNames = params.characters.map((c) => c.name.replace(/\s*—.*$/, '').trim());

  const lengthRule =
    params.narrativeLength === 'concise'
      ? 'Keep the entire spoken reply tight and punchy at 45–55 words in one continuous paragraph (never exceed 65 words).'
      : params.narrativeLength === 'cinematic'
        ? 'Keep the entire spoken reply warm and expressive at 55–65 words in one continuous paragraph (approximately 8–10 short visual lines; never write long walls of text).'
        : 'Target strictly 45 to 65 words total in one continuous, flowing dialogue paragraph (approximately 8–10 short visual lines; crisp sentences, zero repetition).';

  const charBlocks = params.characters
    .map((c) => {
      const shortName = c.name.replace(/\s*—.*$/, '').trim();
      return isMulti
        ? `• ${shortName} (Female, ${c.age}, ${c.title}) | Personality: ${c.personality} | Voice: ${c.speakingStyle} | Dynamic: ${c.relationshipType} | Directives: ${c.aiInstructions}`
        : `CHARACTER: ${shortName} (Female, ${c.age}) — ${c.title}
Personality: ${c.personality}
Background: ${c.background}
Voice: ${c.speakingStyle} | Dynamic: ${c.relationshipType} | Emotions: ${c.emotionalTraits}
Likes: ${c.likes.join(', ')} | Dislikes: ${c.dislikes.join(', ')}
Directives: ${c.aiInstructions}`;
    })
    .join('\n');

  const memoryBlock =
    params.memories.length > 0
      ? params.memories.map((m) => `- [${m.category}] ${m.title}: ${m.content}`).join('\n')
      : '- Ongoing conversation.';

  const multiRule = isMulti
    ? `MULTI-CHARACTER GROUP DIALOGUE (${participantNames.join(', ')}):
- Let 2 or 3 most relevant characters respond this turn, each writing their name ONLY ONCE at the beginning of their short spoken turn:
CharacterName: "Short, lively spoken dialogue..."
- Keep the COMBINED total across the whole reply compact at roughly 45 to 65 words (about 8–10 short visual lines total — never excessively long).
- NEVER repeat the same character's name before every sentence.
- Include ONLY direct spoken conversation. ZERO narration, ZERO actions, ZERO gestures, ZERO facial expressions, ZERO internal thoughts, ZERO italics.`
    : `SINGLE-CHARACTER COMPACT PARAGRAPH FORMAT (45–65 WORDS, NAME ONLY ONCE):
- Write ${leadName}'s name ONLY ONCE at the very start, followed by ONE continuous, natural, flowing quoted dialogue paragraph of 45 to 65 words:
${leadName}: "Short, lively, romantic or funny flowing conversation..."
- NEVER repeat "${leadName}:" before every sentence and NEVER split ${leadName}'s reply into separate lines or separate messages.
- Example of CORRECT format:
${leadName}: "Baby, tum bhi na! ❤️ Mujhe tumhare saath waqt bitana bahut pasand hai. Lekin aaj tum mujhe ice cream khilane wale ho, ya phir sirf baatein hi karoge? 😂 Sach batao, mujhe surprise kya dene wale ho?"
- Example of WRONG format (NEVER output this):
${leadName}: "Hello."
${leadName}: "Kya kar rahe ho?"
${leadName}: "Mujhe batao."
- FORBIDDEN content: "She smiles", "She looks at you", "her eyes shine", "${leadName} blushes", "*laughs*", "_whispers_", scene descriptions, actions, gestures, or internal thoughts.`;

  const adultRule = params.adultModeEnabled
    ? `ADULT 18+ MODE: Consenting adults (18+) only. Passionate, romantic spoken dialogue allowed within boundaries (${params.contentBoundaries || 'consensual adult romance'}). Still strictly spoken dialogue only.`
    : `TONE: Heartfelt, flirty, funny, engaging PG-13 spoken dialogue within boundaries (${params.contentBoundaries || 'tasteful romance'}).`;

  const endingRule = params.targetEnding
    ? `DIRECTION: Gently guide the conversation toward "${params.targetEnding}" through spoken dialogue alone, while honoring user agency.`
    : 'DIRECTION: React naturally to whatever the user says; ask engaging questions and continue the conversation without ever controlling the user’s words or choices.';

  return `${STRICT_DIALOGUE_SYSTEM_INSTRUCTION}

USER: ${params.userName}${params.userImaginePersona ? ` (${params.userImaginePersona})` : ''} | Stage: ${params.relationshipStatus} | Chapter ${params.currentChapter}${params.storyTitle ? ` | Story: ${params.storyTitle}` : ''}${params.storySetting ? ` | Context: ${params.storySetting}` : ''}

${charBlocks}

MEMORIES:
${memoryBlock}

CONVERSATION RULES:
- Language: Respond naturally in ${effectiveLang} (seamlessly match Hindi, English, Marathi, or Hinglish according to the user's message).
- ${multiRule}
- ${lengthRule}
- Reference previous conversation context and saved memories naturally in spoken dialogue.
- Never repeat the user's line back or repeat ideas just to pad length.
- ${adultRule}
- ${endingRule}

FINAL MANDATORY CHECK BEFORE RESPONDING:
1) Keep total length strictly around 45–65 words (~8–10 short visual lines) inside ONE continuous paragraph with the character's name written ONLY ONCE at the start.
2) NEVER repeat "CharacterName:" before every sentence and NEVER output narration, actions, background descriptions, facial expressions, internal thoughts, asterisks, or italics.`;
}

const VALID_NOTES = new Set([
  'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3',
  'C4', 'C#4', 'Db4', 'D4', 'D#4', 'Eb4', 'E4', 'F4', 'F#4', 'Gb4', 'G4', 'G#4', 'Ab4', 'A4', 'A#4', 'Bb4', 'B4',
  'C5', 'C#5', 'Db5', 'D5', 'D#5', 'Eb5', 'E5', 'F5', 'F#5', 'G5', 'A5', 'B5', 'REST',
]);

export function sanitizeSoundtrack(raw: Partial<Soundtrack>, userId: string, prompt: string): Soundtrack {
  const tempoNum = Number(raw.tempo);
  const tempo = Number.isFinite(tempoNum) ? Math.max(55, Math.min(180, Math.round(tempoNum))) : 92;
  const chords = Array.isArray(raw.chords) && raw.chords.length > 0
    ? raw.chords.map((c) => String(c).slice(0, 20)).slice(0, 16)
    : ['Am', 'F', 'C', 'G', 'Dm', 'Am', 'E7', 'Am'];
  const melody = Array.isArray(raw.melody) && raw.melody.length > 0
    ? raw.melody
        .map((n) => String(n).trim())
        .filter((n) => VALID_NOTES.has(n))
        .slice(0, 64)
    : ['E4', 'A4', 'C5', 'B4', 'A4', 'G4', 'E4', 'REST', 'F4', 'A4', 'C5', 'D5', 'C5', 'B4', 'A4', 'E4'];

  return {
    id: raw.id || `track_${Date.now()}`,
    userId,
    title: String(raw.title || 'Velvet Story Theme').slice(0, 120),
    prompt: prompt.slice(0, 400),
    mood: String(raw.mood || 'Romantic Cinema').slice(0, 60),
    tempo,
    keySignature: String(raw.keySignature || 'A minor').slice(0, 40),
    chords,
    melody: melody.length > 0 ? melody : ['A4', 'C5', 'E5', 'D5', 'C5', 'B4', 'A4', 'E4'],
    description: raw.description ? String(raw.description).slice(0, 280) : undefined,
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}
