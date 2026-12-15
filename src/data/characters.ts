import type { Character, CharacterCategory, ImagineStyle } from '../types/story';
import { ROMANCE_AND_COMEDY_CHARACTERS } from './charactersRomanceComedy';
import { CAMPUS_AND_FANTASY_CHARACTERS } from './charactersCampusFantasy';
import { MYSTERY_AND_MATURE_CHARACTERS } from './charactersMysteryMature';
import { getCharacterPortraitDataUrl } from '../utils/characterAvatarArt';
import { sanitizeDialogueOnly } from '../utils/storyLogic';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_welcome_story_1797312291579.jpg';

/**
 * 11 bespoke photorealistic portraits assigned strictly 1:1 to individual characters
 * (never duplicated across different characters).
 */
export const DEDICATED_STUDIO_PORTRAITS: Record<string, string> = {
  aanya: '/src/assets/images/portrait_romance_aanya_1797312292011.jpg',
  kiara: '/src/assets/images/portrait_kiara_1797350461428.jpg',
  riya: '/src/assets/images/portrait_riya_1797350463787.jpg',
  meera: '/src/assets/images/portrait_meera_1797350466342.jpg',
  sana: '/src/assets/images/portrait_sana_1797350465286.jpg',
  pooja: '/src/assets/images/portrait_comedy_pooja_1797312291446.jpg',
  aditi: '/src/assets/images/portrait_campus_aditi_1797312294065.jpg',
  selene: '/src/assets/images/portrait_fantasy_queen_1797312293468.jpg',
  maya: '/src/assets/images/portrait_mystery_maya_1797312295221.jpg',
  anaya: '/src/assets/images/portrait_anaya_1797350467481.jpg',
  nandini: '/src/assets/images/portrait_nandini_1797350466632.jpg',
};

export const CATEGORY_EDITORIAL_IMAGES: Record<CharacterCategory, string> = {
  romance: DEDICATED_STUDIO_PORTRAITS.aanya,
  comedy: DEDICATED_STUDIO_PORTRAITS.pooja,
  college: DEDICATED_STUDIO_PORTRAITS.aditi,
  fantasy: DEDICATED_STUDIO_PORTRAITS.selene,
  mystery: DEDICATED_STUDIO_PORTRAITS.maya,
  mature: DEDICATED_STUDIO_PORTRAITS.nandini,
};

export const IMAGINE_STYLE_PRESETS: Record<
  ImagineStyle,
  { label: string; gradient: string; accent: string; ring: string }
> = {
  velvet_noir: {
    label: 'Velvet Noir',
    gradient: 'from-[#2A1437] via-[#170D21] to-[#09080D]',
    accent: '#C084FC',
    ring: 'rgba(192,132,252,0.35)',
  },
  golden_dusk: {
    label: 'Golden Dusk',
    gradient: 'from-[#4A2233] via-[#26121F] to-[#0D0911]',
    accent: '#F59E0B',
    ring: 'rgba(245,158,11,0.35)',
  },
  monsoon_cinema: {
    label: 'Monsoon Cinema',
    gradient: 'from-[#1D243C] via-[#1B1329] to-[#09080D]',
    accent: '#E879F9',
    ring: 'rgba(232,121,249,0.35)',
  },
  celestial_plum: {
    label: 'Celestial Plum',
    gradient: 'from-[#3B1752] via-[#1E102C] to-[#09080D]',
    accent: '#F472B6',
    ring: 'rgba(244,114,182,0.35)',
  },
  crimson_editorial: {
    label: 'Crimson Rose',
    gradient: 'from-[#4A142D] via-[#230E1D] to-[#09080D]',
    accent: '#FB7185',
    ring: 'rgba(251,113,133,0.35)',
  },
  emerald_twilight: {
    label: 'Emerald Twilight',
    gradient: 'from-[#12332F] via-[#17162A] to-[#09080D]',
    accent: '#34D399',
    ring: 'rgba(52,211,153,0.35)',
  },
};

export const CATEGORY_META: Record<
  CharacterCategory,
  { label: string; shortLabel: string; description: string }
> = {
  romance: {
    label: 'Romance & Girlfriend',
    shortLabel: 'Romance',
    description: 'Slow-burn romance, devoted girlfriends, arranged marriage, and heartfelt confessions.',
  },
  comedy: {
    label: 'Comedy & Funny Girls',
    shortLabel: 'Comedy',
    description: 'Crazy roommates, witty sarcasm, pranks, and laugh-out-loud Hinglish & Marathi banter.',
  },
  college: {
    label: 'College & Campus (18+)',
    shortLabel: 'College',
    description: 'University rivals, toppers, council leads, and late-night campus stories for adults.',
  },
  fantasy: {
    label: 'Fantasy & Supernatural',
    shortLabel: 'Fantasy',
    description: 'Vampire queens, witches, dragon heirs, guardian angels, and across-time adventures.',
  },
  mystery: {
    label: 'Mystery, Thriller & Drama',
    shortLabel: 'Mystery',
    description: 'Detectives, covert agents, royal intrigues, billionaire scandals, and midnight callers.',
  },
  mature: {
    label: 'Adult Romance (18+)',
    shortLabel: 'Adult 18+',
    description: 'Nuanced, consensual adult relationship drama, second chances, and meaningful intimacy.',
  },
};

function attachUniquePortrait(character: Character): Character {
  const studio = DEDICATED_STUDIO_PORTRAITS[character.id];
  const shortName = character.name.replace(/\s*—.*$/, '').trim();
  const cleanFirstMessage = sanitizeDialogueOnly(character.firstMessage, [shortName, character.name]);
  return {
    ...character,
    firstMessage: cleanFirstMessage || `${shortName}: "Hey! So glad you're finally here."`,
    profileImage:
      studio ||
      getCharacterPortraitDataUrl({
        id: character.id,
        name: character.name,
        category: character.category,
        imagineStyle: character.imagineStyle,
      }),
  };
}

export const DEFAULT_FEMALE_CHARACTERS: Character[] = [
  ...ROMANCE_AND_COMEDY_CHARACTERS,
  ...CAMPUS_AND_FANTASY_CHARACTERS,
  ...MYSTERY_AND_MATURE_CHARACTERS,
].map(attachUniquePortrait);

export function getCharacterById(id: string, customCharacters: Character[] = []): Character | undefined {
  return [...customCharacters, ...DEFAULT_FEMALE_CHARACTERS].find((c) => c.id === id);
}
