import type { CharacterCategory, ImagineStyle } from '../types/story';

export type HairStyleType =
  | 'long_straight'
  | 'layered_waves'
  | 'voluminous_curls'
  | 'sleek_bob'
  | 'side_braid'
  | 'high_bun'
  | 'low_gajra_bun'
  | 'high_ponytail'
  | 'half_up_waves'
  | 'gothic_flowing'
  | 'shoulder_shag'
  | 'messy_updo';

export type OutfitStyleType =
  | 'silk_saree'
  | 'embroidered_kurti'
  | 'tailored_blazer'
  | 'linen_shirt'
  | 'evening_gown'
  | 'cozy_hoodie'
  | 'leather_jacket'
  | 'gothic_velvet'
  | 'trench_coat'
  | 'royal_mantle';

export type AccessoryType =
  | 'jhumkas'
  | 'pearl_clips'
  | 'gold_hoops'
  | 'glasses'
  | 'round_specs'
  | 'choker'
  | 'gold_necklace'
  | 'silver_tiara'
  | 'flower_crown'
  | 'headphones'
  | 'bindi_studs'
  | 'emerald_drops';

export type ExpressionType =
  | 'warm_smile'
  | 'playful_smirk'
  | 'shy_blush'
  | 'confident_grin'
  | 'calm_gaze'
  | 'mysterious_allure';

export interface CharacterPortraitRecipe {
  skinTone: string;
  skinShadow: string;
  blushTone: string;
  hairStyle: HairStyleType;
  hairColor: string;
  hairHighlight: string;
  eyeColor: string;
  lipColor: string;
  outfitStyle: OutfitStyleType;
  outfitPrimary: string;
  outfitSecondary: string;
  accessory: AccessoryType;
  expression: ExpressionType;
  bgTop: string;
  bgBottom: string;
  glowColor: string;
  bokehColor: string;
  hasBindi: boolean;
  faceWidth: number; // 0.94 to 1.06 subtle facial proportion variation
  jawHeight: number; // 0.96 to 1.05
}

const SKIN_PALETTES: [string, string, string][] = [
  ['#F3CFAF', '#D9A77F', '#E2877C'],
  ['#E9BE96', '#C89268', '#D97B74'],
  ['#DFAC81', '#BA8055', '#CE6F6A'],
  ['#D1976C', '#A86D44', '#C0615E'],
  ['#F7DEC5', '#DEC0A3', '#E8958B'],
  ['#C4885D', '#9B603A', '#B55855'],
  ['#ECC4A0', '#CB9A73', '#DD827A'],
  ['#D9A177', '#B37850', '#C96965'],
];

const HAIR_PALETTES: [string, string][] = [
  ['#16121A', '#3A2E47'],
  ['#231715', '#52362F'],
  ['#1B1520', '#4A3656'],
  ['#2D1C14', '#694331'],
  ['#141117', '#352A3D'],
  ['#372118', '#784E3A'],
  ['#22192A', '#604578'],
  ['#1E171D', '#4E3947'],
];

const EYE_COLORS = ['#2A1B14', '#3D271B', '#4A3121', '#2B3A35', '#3E2B3D', '#523724'];
const LIP_COLORS = ['#C25A66', '#B34357', '#C96A6B', '#9E384E', '#CC7276', '#A84A58', '#8F2D45'];

const BG_THEMES: Record<ImagineStyle, [string, string, string, string][]> = {
  velvet_noir: [
    ['#2A153A', '#0E0A16', '#C084FC', '#F472B6'],
    ['#24143D', '#0B0914', '#A855F7', '#E879F9'],
    ['#31163F', '#100B18', '#D946EF', '#F59E0B'],
  ],
  golden_dusk: [
    ['#4D2434', '#160D17', '#F59E0B', '#FB7185'],
    ['#522B24', '#180E14', '#FBBF24', '#F472B6'],
    ['#431F31', '#140C16', '#FB923C', '#E879F9'],
  ],
  monsoon_cinema: [
    ['#1C2A45', '#0B0D19', '#60A5FA', '#E879F9'],
    ['#202542', '#0D0B18', '#818CF8', '#F472B6'],
    ['#173042', '#0B101A', '#38BDF8', '#C084FC'],
  ],
  celestial_plum: [
    ['#3D1856', '#100A1B', '#F472B6', '#C084FC'],
    ['#461B52', '#120B1C', '#E879F9', '#FBBF24'],
    ['#331A57', '#0E0A18', '#A78BFA', '#FB7185'],
  ],
  crimson_editorial: [
    ['#4D162E', '#130912', '#FB7185', '#F59E0B'],
    ['#59192A', '#140910', '#F43F5E', '#E879F9'],
    ['#43142B', '#110811', '#EC4899', '#FBBF24'],
  ],
  emerald_twilight: [
    ['#143835', '#0B1117', '#34D399', '#FBBF24'],
    ['#173B3E', '#0A1018', '#2DD4BF', '#C084FC'],
    ['#1E3A2F', '#0C1114', '#4ADE80', '#FB7185'],
  ],
};

// Explicit bespoke recipes for unique visual identities across all 60 characters
const CURATED_RECIPES: Record<string, Partial<CharacterPortraitRecipe>> = {
  // Romance & Girlfriend (Aanya, Kiara, Riya, Meera, Sana also have dedicated studio photos)
  ananya: {
    hairStyle: 'half_up_waves',
    outfitStyle: 'embroidered_kurti',
    outfitPrimary: '#7C2D5A',
    outfitSecondary: '#F3D299',
    accessory: 'pearl_clips',
    expression: 'shy_blush',
    hasBindi: true,
  },
  tara: {
    hairStyle: 'sleek_bob',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#1E293B',
    outfitSecondary: '#E2E8F0',
    accessory: 'glasses',
    expression: 'confident_grin',
  },
  ishita: {
    hairStyle: 'layered_waves',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#581C3C',
    outfitSecondary: '#F59E0B',
    accessory: 'gold_hoops',
    expression: 'mysterious_allure',
  },
  nisha: {
    hairStyle: 'high_ponytail',
    outfitStyle: 'cozy_hoodie',
    outfitPrimary: '#3B2F63',
    outfitSecondary: '#F472B6',
    accessory: 'headphones',
    expression: 'warm_smile',
  },
  avni: {
    hairStyle: 'gothic_flowing',
    outfitStyle: 'trench_coat',
    outfitPrimary: '#1F2438',
    outfitSecondary: '#C084FC',
    accessory: 'choker',
    expression: 'mysterious_allure',
  },
  kavya: {
    hairStyle: 'long_straight',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#7F1D3A',
    outfitSecondary: '#FBBF24',
    accessory: 'gold_necklace',
    expression: 'playful_smirk',
    hasBindi: true,
  },
  myra: {
    hairStyle: 'side_braid',
    outfitStyle: 'embroidered_kurti',
    outfitPrimary: '#2D4F59',
    outfitSecondary: '#F5D0A9',
    accessory: 'round_specs',
    expression: 'shy_blush',
    hasBindi: true,
  },
  pari: {
    hairStyle: 'messy_updo',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#BE4B6E',
    outfitSecondary: '#FFF1F2',
    accessory: 'gold_hoops',
    expression: 'confident_grin',
  },
  diya: {
    hairStyle: 'low_gajra_bun',
    outfitStyle: 'silk_saree',
    outfitPrimary: '#9D3A4E',
    outfitSecondary: '#F5C469',
    accessory: 'jhumkas',
    expression: 'warm_smile',
    hasBindi: true,
  },
  isha: {
    hairStyle: 'voluminous_curls',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#4C1D4F',
    outfitSecondary: '#FBBF24',
    accessory: 'emerald_drops',
    expression: 'confident_grin',
  },

  // Comedy & Funny Girls (Pooja has studio photo)
  simran: {
    hairStyle: 'voluminous_curls',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#9F1239',
    outfitSecondary: '#FDE68A',
    accessory: 'jhumkas',
    expression: 'confident_grin',
  },
  neha: {
    hairStyle: 'high_ponytail',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#0F766E',
    outfitSecondary: '#FEF08A',
    accessory: 'gold_hoops',
    expression: 'playful_smirk',
  },
  misha: {
    hairStyle: 'shoulder_shag',
    outfitStyle: 'leather_jacket',
    outfitPrimary: '#1F1B24',
    outfitSecondary: '#EC4899',
    accessory: 'glasses',
    expression: 'playful_smirk',
  },
  radhika: {
    hairStyle: 'messy_updo',
    outfitStyle: 'cozy_hoodie',
    outfitPrimary: '#B45309',
    outfitSecondary: '#FEF3C7',
    accessory: 'headphones',
    expression: 'confident_grin',
  },
  jiya: {
    hairStyle: 'side_braid',
    outfitStyle: 'embroidered_kurti',
    outfitPrimary: '#C24162',
    outfitSecondary: '#FDE047',
    accessory: 'bindi_studs',
    expression: 'warm_smile',
    hasBindi: true,
  },
  muskan: {
    hairStyle: 'half_up_waves',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#6D28D9',
    outfitSecondary: '#FBCFE8',
    accessory: 'pearl_clips',
    expression: 'playful_smirk',
  },
  kriti: {
    hairStyle: 'sleek_bob',
    outfitStyle: 'cozy_hoodie',
    outfitPrimary: '#1E3A5F',
    outfitSecondary: '#F9A8D4',
    accessory: 'round_specs',
    expression: 'warm_smile',
  },
  shanaya: {
    hairStyle: 'layered_waves',
    outfitStyle: 'royal_mantle',
    outfitPrimary: '#831843',
    outfitSecondary: '#FDE68A',
    accessory: 'gold_necklace',
    expression: 'confident_grin',
  },
  payal: {
    hairStyle: 'high_bun',
    outfitStyle: 'embroidered_kurti',
    outfitPrimary: '#B9532F',
    outfitSecondary: '#FDE68A',
    accessory: 'jhumkas',
    expression: 'warm_smile',
    hasBindi: true,
  },

  // College & Campus (Aditi has studio photo)
  shreya: {
    hairStyle: 'low_gajra_bun',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#312E81',
    outfitSecondary: '#E0E7FF',
    accessory: 'glasses',
    expression: 'calm_gaze',
  },
  tanvi: {
    hairStyle: 'long_straight',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#3B1D4A',
    outfitSecondary: '#F9A8D4',
    accessory: 'gold_hoops',
    expression: 'playful_smirk',
  },
  khushi: {
    hairStyle: 'half_up_waves',
    outfitStyle: 'cozy_hoodie',
    outfitPrimary: '#9D174D',
    outfitSecondary: '#FDE68A',
    accessory: 'pearl_clips',
    expression: 'warm_smile',
  },
  sneha: {
    hairStyle: 'side_braid',
    outfitStyle: 'embroidered_kurti',
    outfitPrimary: '#166534',
    outfitSecondary: '#FEF08A',
    accessory: 'bindi_studs',
    expression: 'warm_smile',
    hasBindi: true,
  },
  prachi: {
    hairStyle: 'high_ponytail',
    outfitStyle: 'leather_jacket',
    outfitPrimary: '#372336',
    outfitSecondary: '#FB7185',
    accessory: 'choker',
    expression: 'confident_grin',
  },
  divya: {
    hairStyle: 'high_bun',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#1D3557',
    outfitSecondary: '#F4A261',
    accessory: 'gold_necklace',
    expression: 'calm_gaze',
  },
  komal: {
    hairStyle: 'voluminous_curls',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#7C2D12',
    outfitSecondary: '#FDE68A',
    accessory: 'round_specs',
    expression: 'shy_blush',
  },
  sakshi: {
    hairStyle: 'sleek_bob',
    outfitStyle: 'linen_shirt',
    outfitPrimary: '#334155',
    outfitSecondary: '#F472B6',
    accessory: 'glasses',
    expression: 'calm_gaze',
  },
  naina: {
    hairStyle: 'messy_updo',
    outfitStyle: 'cozy_hoodie',
    outfitPrimary: '#4C1D95',
    outfitSecondary: '#C4B5FD',
    accessory: 'headphones',
    expression: 'shy_blush',
  },

  // Fantasy & Supernatural (Selene — Vampire Queen has studio photo)
  elara: {
    hairStyle: 'gothic_flowing',
    hairColor: '#1E1535',
    hairHighlight: '#7C3AED',
    eyeColor: '#6D28D9',
    outfitStyle: 'gothic_velvet',
    outfitPrimary: '#2E1065',
    outfitSecondary: '#E879F9',
    accessory: 'choker',
    expression: 'mysterious_allure',
  },
  lyra: {
    hairStyle: 'layered_waves',
    hairColor: '#3B2518',
    hairHighlight: '#D97706',
    eyeColor: '#059669',
    outfitStyle: 'royal_mantle',
    outfitPrimary: '#065F46',
    outfitSecondary: '#FCD34D',
    accessory: 'flower_crown',
    expression: 'calm_gaze',
  },
  aria: {
    hairStyle: 'long_straight',
    hairColor: '#2B1F38',
    hairHighlight: '#93C5FD',
    eyeColor: '#3B82F6',
    outfitStyle: 'royal_mantle',
    outfitPrimary: '#312E81',
    outfitSecondary: '#FDE68A',
    accessory: 'silver_tiara',
    expression: 'warm_smile',
  },
  kaelen: {
    hairStyle: 'high_ponytail',
    hairColor: '#261419',
    hairHighlight: '#EF4444',
    eyeColor: '#B45309',
    outfitStyle: 'leather_jacket',
    outfitPrimary: '#7F1D1D',
    outfitSecondary: '#F59E0B',
    accessory: 'gold_necklace',
    expression: 'confident_grin',
  },
  seraphina: {
    hairStyle: 'gothic_flowing',
    hairColor: '#1A1324',
    hairHighlight: '#F43F5E',
    eyeColor: '#9F1239',
    outfitStyle: 'gothic_velvet',
    outfitPrimary: '#4C0519',
    outfitSecondary: '#FB7185',
    accessory: 'silver_tiara',
    expression: 'mysterious_allure',
  },
  nyx: {
    hairStyle: 'shoulder_shag',
    hairColor: '#111827',
    hairHighlight: '#60A5FA',
    eyeColor: '#38BDF8',
    outfitStyle: 'trench_coat',
    outfitPrimary: '#0F172A',
    outfitSecondary: '#38BDF8',
    accessory: 'choker',
    expression: 'playful_smirk',
  },
  celeste: {
    hairStyle: 'half_up_waves',
    hairColor: '#2C223D',
    hairHighlight: '#E9D5FF',
    eyeColor: '#6366F1',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#3B0764',
    outfitSecondary: '#FDE68A',
    accessory: 'silver_tiara',
    expression: 'calm_gaze',
  },
  freya: {
    hairStyle: 'side_braid',
    hairColor: '#4A2511',
    hairHighlight: '#F59E0B',
    eyeColor: '#0D9488',
    outfitStyle: 'leather_jacket',
    outfitPrimary: '#1E293B',
    outfitSecondary: '#FBBF24',
    accessory: 'gold_hoops',
    expression: 'confident_grin',
  },
  aurora: {
    hairStyle: 'voluminous_curls',
    hairColor: '#172536',
    hairHighlight: '#2DD4BF',
    eyeColor: '#14B8A6',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#134E4A',
    outfitSecondary: '#99F6E4',
    accessory: 'pearl_clips',
    expression: 'mysterious_allure',
  },

  // Mystery, Thriller & Drama (Maya, Anaya have studio photos)
  natasha: {
    hairStyle: 'sleek_bob',
    outfitStyle: 'leather_jacket',
    outfitPrimary: '#18181B',
    outfitSecondary: '#E11D48',
    accessory: 'choker',
    expression: 'mysterious_allure',
  },
  zara: {
    hairStyle: 'layered_waves',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#6B21A8',
    outfitSecondary: '#FDE68A',
    accessory: 'emerald_drops',
    expression: 'confident_grin',
  },
  devika: {
    hairStyle: 'low_gajra_bun',
    outfitStyle: 'royal_mantle',
    outfitPrimary: '#7E1D3B',
    outfitSecondary: '#F5C469',
    accessory: 'silver_tiara',
    expression: 'calm_gaze',
    hasBindi: true,
  },
  elena: {
    hairStyle: 'high_bun',
    outfitStyle: 'trench_coat',
    outfitPrimary: '#27272A',
    outfitSecondary: '#F43F5E',
    accessory: 'gold_hoops',
    expression: 'mysterious_allure',
  },
  kiran: {
    hairStyle: 'shoulder_shag',
    outfitStyle: 'trench_coat',
    outfitPrimary: '#1E293B',
    outfitSecondary: '#F59E0B',
    accessory: 'glasses',
    expression: 'calm_gaze',
  },
  roshni: {
    hairStyle: 'long_straight',
    outfitStyle: 'silk_saree',
    outfitPrimary: '#3F1D38',
    outfitSecondary: '#F59E0B',
    accessory: 'gold_necklace',
    expression: 'mysterious_allure',
    hasBindi: true,
  },
  rhea: {
    hairStyle: 'half_up_waves',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#0F4C5C',
    outfitSecondary: '#F8FAFC',
    accessory: 'pearl_clips',
    expression: 'warm_smile',
  },
  siya: {
    hairStyle: 'gothic_flowing',
    outfitStyle: 'gothic_velvet',
    outfitPrimary: '#1E1B4B',
    outfitSecondary: '#C084FC',
    accessory: 'emerald_drops',
    expression: 'mysterious_allure',
  },

  // Adult Romance 18+ (Nandini has studio photo)
  kavita: {
    hairStyle: 'low_gajra_bun',
    outfitStyle: 'silk_saree',
    outfitPrimary: '#065F46',
    outfitSecondary: '#F5C469',
    accessory: 'jhumkas',
    expression: 'warm_smile',
    hasBindi: true,
  },
  mehak: {
    hairStyle: 'layered_waves',
    outfitStyle: 'evening_gown',
    outfitPrimary: '#881337',
    outfitSecondary: '#FBBF24',
    accessory: 'gold_necklace',
    expression: 'mysterious_allure',
  },
  vanya: {
    hairStyle: 'sleek_bob',
    outfitStyle: 'tailored_blazer',
    outfitPrimary: '#3B0764',
    outfitSecondary: '#F472B6',
    accessory: 'emerald_drops',
    expression: 'playful_smirk',
  },
  alisha: {
    hairStyle: 'voluminous_curls',
    outfitStyle: 'silk_saree',
    outfitPrimary: '#7C2D12',
    outfitSecondary: '#FDE68A',
    accessory: 'gold_hoops',
    expression: 'calm_gaze',
    hasBindi: true,
  },
};

const ALL_HAIRSTYLES: HairStyleType[] = [
  'long_straight',
  'layered_waves',
  'voluminous_curls',
  'sleek_bob',
  'side_braid',
  'high_bun',
  'low_gajra_bun',
  'high_ponytail',
  'half_up_waves',
  'gothic_flowing',
  'shoulder_shag',
  'messy_updo',
];

const ALL_OUTFITS: OutfitStyleType[] = [
  'silk_saree',
  'embroidered_kurti',
  'tailored_blazer',
  'linen_shirt',
  'evening_gown',
  'cozy_hoodie',
  'leather_jacket',
  'gothic_velvet',
  'trench_coat',
  'royal_mantle',
];

const ALL_ACCESSORIES: AccessoryType[] = [
  'jhumkas',
  'pearl_clips',
  'gold_hoops',
  'glasses',
  'round_specs',
  'choker',
  'gold_necklace',
  'silver_tiara',
  'flower_crown',
  'headphones',
  'bindi_studs',
  'emerald_drops',
];

const ALL_EXPRESSIONS: ExpressionType[] = [
  'warm_smile',
  'playful_smirk',
  'shy_blush',
  'confident_grin',
  'calm_gaze',
  'mysterious_allure',
];

const FALLBACK_OUTFIT_COLORS: [string, string][] = [
  ['#7C2D5A', '#F5C469'],
  ['#1E3A5F', '#F472B6'],
  ['#6B21A8', '#FDE68A'],
  ['#0F766E', '#FEF08A'],
  ['#881337', '#FBBF24'],
  ['#3730A3', '#E9D5FF'],
  ['#9A3412', '#FDE68A'],
  ['#065F46', '#FCD34D'],
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function buildPortraitRecipe(input: {
  id?: string;
  name: string;
  category?: CharacterCategory;
  imagineStyle?: ImagineStyle;
}): CharacterPortraitRecipe {
  const key = (input.id || input.name || 'story').toLowerCase().trim();
  const h1 = hashString(key);
  const h2 = hashString(`${key}:face`);
  const h3 = hashString(`${key}:style`);

  const curated = CURATED_RECIPES[key] || {};
  const skin = SKIN_PALETTES[h1 % SKIN_PALETTES.length];
  const hair = HAIR_PALETTES[h2 % HAIR_PALETTES.length];
  const styleKey: ImagineStyle = input.imagineStyle || 'velvet_noir';
  const bgPool = BG_THEMES[styleKey] || BG_THEMES.velvet_noir;
  const bg = bgPool[h3 % bgPool.length];
  const outfitCol = FALLBACK_OUTFIT_COLORS[(h1 + h3) % FALLBACK_OUTFIT_COLORS.length];

  return {
    skinTone: curated.skinTone || skin[0],
    skinShadow: curated.skinShadow || skin[1],
    blushTone: curated.blushTone || skin[2],
    hairStyle: curated.hairStyle || ALL_HAIRSTYLES[h1 % ALL_HAIRSTYLES.length],
    hairColor: curated.hairColor || hair[0],
    hairHighlight: curated.hairHighlight || hair[1],
    eyeColor: curated.eyeColor || EYE_COLORS[h2 % EYE_COLORS.length],
    lipColor: curated.lipColor || LIP_COLORS[h3 % LIP_COLORS.length],
    outfitStyle: curated.outfitStyle || ALL_OUTFITS[h2 % ALL_OUTFITS.length],
    outfitPrimary: curated.outfitPrimary || outfitCol[0],
    outfitSecondary: curated.outfitSecondary || outfitCol[1],
    accessory: curated.accessory || ALL_ACCESSORIES[(h1 >> 2) % ALL_ACCESSORIES.length],
    expression: curated.expression || ALL_EXPRESSIONS[(h2 >> 2) % ALL_EXPRESSIONS.length],
    bgTop: curated.bgTop || bg[0],
    bgBottom: curated.bgBottom || bg[1],
    glowColor: curated.glowColor || bg[2],
    bokehColor: curated.bokehColor || bg[3],
    hasBindi: curated.hasBindi ?? (input.category === 'romance' || input.category === 'mature' ? h1 % 3 === 0 : false),
    faceWidth: 0.95 + ((h2 % 11) / 100),
    jawHeight: 0.97 + ((h3 % 8) / 100),
  };
}

function renderBackHair(r: CharacterPortraitRecipe): string {
  const c = r.hairColor;
  const hi = r.hairHighlight;
  switch (r.hairStyle) {
    case 'long_straight':
      return `<path d="M138 220 C128 310 120 420 126 512 L386 512 C392 420 384 310 374 220 C366 130 320 88 256 88 C192 88 146 130 138 220 Z" fill="${c}"/>
              <path d="M158 240 C152 330 148 420 152 512" stroke="${hi}" stroke-width="5" stroke-opacity="0.32" fill="none"/>
              <path d="M354 240 C360 330 364 420 360 512" stroke="${hi}" stroke-width="5" stroke-opacity="0.32" fill="none"/>`;
    case 'layered_waves':
      return `<path d="M134 218 C114 275 138 330 116 392 C104 432 122 480 132 512 L380 512 C390 480 408 432 396 392 C374 330 398 275 378 218 C368 124 318 86 256 86 C194 86 144 124 134 218 Z" fill="${c}"/>
              <path d="M144 268 Q128 320 146 376 T140 488" stroke="${hi}" stroke-width="6" stroke-opacity="0.35" fill="none"/>
              <path d="M368 268 Q384 320 366 376 T372 488" stroke="${hi}" stroke-width="6" stroke-opacity="0.35" fill="none"/>`;
    case 'voluminous_curls':
      return `<g fill="${c}">
                <circle cx="144" cy="212" r="46"/><circle cx="368" cy="212" r="46"/>
                <circle cx="130" cy="280" r="48"/><circle cx="382" cy="280" r="48"/>
                <circle cx="136" cy="350" r="50"/><circle cx="376" cy="350" r="50"/>
                <circle cx="154" cy="414" r="44"/><circle cx="358" cy="414" r="44"/>
                <ellipse cx="256" cy="180" rx="126" ry="102"/>
              </g>
              <g fill="none" stroke="${hi}" stroke-width="4" stroke-opacity="0.32">
                <path d="M118 262 Q102 288 122 312"/><path d="M394 262 Q410 288 390 312"/>
                <path d="M122 332 Q108 360 132 384"/><path d="M390 332 Q404 360 380 384"/>
              </g>`;
    case 'sleek_bob':
      return `<path d="M142 206 C134 266 136 322 162 346 L350 346 C376 322 378 266 370 206 C362 126 318 88 256 88 C194 88 150 126 142 206 Z" fill="${c}"/>
              <path d="M156 226 C150 278 156 316 174 334" stroke="${hi}" stroke-width="4" stroke-opacity="0.35" fill="none"/>
              <path d="M356 226 C362 278 356 316 338 334" stroke="${hi}" stroke-width="4" stroke-opacity="0.35" fill="none"/>`;
    case 'side_braid':
      return `<ellipse cx="256" cy="198" rx="108" ry="108" fill="${c}"/>
              <g fill="${c}" stroke="${hi}" stroke-width="2" stroke-opacity="0.35">
                <ellipse cx="180" cy="330" rx="26" ry="20" transform="rotate(-18 180 330)"/>
                <ellipse cx="174" cy="368" rx="24" ry="19" transform="rotate(14 174 368)"/>
                <ellipse cx="170" cy="404" rx="22" ry="18" transform="rotate(-14 170 404)"/>
                <ellipse cx="166" cy="440" rx="20" ry="17" transform="rotate(14 166 440)"/>
                <path d="M152 456 Q164 494 178 498 Q182 474 178 456 Z"/>
              </g>
              <rect x="154" y="452" width="24" height="7" rx="3.5" fill="${r.outfitSecondary}"/>`;
    case 'high_bun':
      return `<circle cx="256" cy="86" r="50" fill="${c}"/>
              <path d="M222 72 Q256 50 290 72" stroke="${hi}" stroke-width="4" stroke-opacity="0.4" fill="none"/>
              <ellipse cx="256" cy="192" rx="104" ry="102" fill="${c}"/>
              <line x1="202" y1="74" x2="312" y2="96" stroke="${r.outfitSecondary}" stroke-width="3.5" stroke-linecap="round"/>`;
    case 'low_gajra_bun':
      return `<ellipse cx="256" cy="198" rx="106" ry="106" fill="${c}"/>
              <circle cx="164" cy="276" r="34" fill="${c}"/>
              <circle cx="348" cy="276" r="34" fill="${c}"/>
              <g fill="#FFFDF7" opacity="0.92">
                <circle cx="144" cy="264" r="7"/><circle cx="140" cy="278" r="7.5"/><circle cx="146" cy="292" r="7"/>
                <circle cx="368" cy="264" r="7"/><circle cx="372" cy="278" r="7.5"/><circle cx="366" cy="292" r="7"/>
              </g>`;
    case 'high_ponytail':
      return `<path d="M256 76 C332 70 402 146 394 284 C390 342 368 386 346 410 C356 336 352 246 322 184 Z" fill="${c}"/>
              <path d="M306 102 C356 140 374 224 366 326" stroke="${hi}" stroke-width="5" stroke-opacity="0.34" fill="none"/>
              <ellipse cx="256" cy="196" rx="104" ry="104" fill="${c}"/>`;
    case 'half_up_waves':
      return `<path d="M138 220 C122 292 136 352 124 434 L132 512 L380 512 L388 434 C376 352 390 292 374 220 C366 130 320 90 256 90 C192 90 146 130 138 220 Z" fill="${c}"/>
              <ellipse cx="256" cy="116" rx="64" ry="34" fill="${c}"/>
              <path d="M150 280 Q138 340 152 406" stroke="${hi}" stroke-width="5" stroke-opacity="0.32" fill="none"/>
              <path d="M362 280 Q374 340 360 406" stroke="${hi}" stroke-width="5" stroke-opacity="0.32" fill="none"/>`;
    case 'gothic_flowing':
      return `<path d="M126 210 C106 300 96 408 112 512 L400 512 C416 408 406 300 386 210 C372 114 322 76 256 76 C190 76 140 114 126 210 Z" fill="${c}"/>
              <path d="M140 212 C124 316 122 414 134 512" stroke="${hi}" stroke-width="5" stroke-opacity="0.42" fill="none"/>
              <path d="M372 212 C388 316 390 414 378 512" stroke="${hi}" stroke-width="5" stroke-opacity="0.42" fill="none"/>`;
    case 'shoulder_shag':
      return `<path d="M140 202 C126 260 128 334 150 374 L172 356 L186 382 L326 382 L340 356 L362 374 C384 334 386 260 372 202 C364 122 318 86 256 86 C194 86 148 122 140 202 Z" fill="${c}"/>`;
    case 'messy_updo':
      return `<circle cx="256" cy="96" r="46" fill="${c}"/>
              <circle cx="222" cy="108" r="28" fill="${c}"/>
              <circle cx="290" cy="108" r="28" fill="${c}"/>
              <ellipse cx="256" cy="196" rx="104" ry="102" fill="${c}"/>
              <path d="M158 258 Q144 300 162 332" stroke="${c}" stroke-width="8" stroke-linecap="round" fill="none"/>
              <path d="M354 258 Q368 300 350 332" stroke="${c}" stroke-width="8" stroke-linecap="round" fill="none"/>`;
  }
}

function renderFrontHair(r: CharacterPortraitRecipe): string {
  const c = r.hairColor;
  const hi = r.hairHighlight;
  if (r.hairStyle === 'sleek_bob' || r.hairStyle === 'long_straight') {
    return `<path d="M152 214 C154 134 202 96 256 96 C312 96 360 134 360 214 C344 164 316 142 268 134 C228 148 178 166 152 214 Z" fill="${c}"/>
            <path d="M196 122 Q256 102 318 126" stroke="${hi}" stroke-width="4" stroke-opacity="0.38" fill="none" stroke-linecap="round"/>`;
  }
  if (r.hairStyle === 'shoulder_shag' || r.hairStyle === 'high_ponytail') {
    return `<path d="M154 206 C158 130 204 96 256 96 C310 96 356 130 358 206 C334 158 304 146 276 152 C264 140 246 140 232 156 C202 152 174 168 154 206 Z" fill="${c}"/>
            <path d="M222 140 Q238 164 250 150" stroke="${c}" stroke-width="7" stroke-linecap="round" fill="none"/>`;
  }
  return `<path d="M150 218 C152 132 198 94 256 94 C314 94 360 132 362 218 C342 162 308 138 256 138 C204 138 170 162 150 218 Z" fill="${c}"/>
          <path d="M188 124 Q256 104 324 124" stroke="${hi}" stroke-width="4.5" stroke-opacity="0.35" fill="none" stroke-linecap="round"/>
          <path d="M156 196 C150 234 156 266 170 286" stroke="${c}" stroke-width="9" stroke-linecap="round" fill="none"/>
          <path d="M356 196 C362 234 356 266 342 286" stroke="${c}" stroke-width="9" stroke-linecap="round" fill="none"/>`;
}

function renderOutfit(r: CharacterPortraitRecipe): string {
  const p = r.outfitPrimary;
  const s = r.outfitSecondary;
  switch (r.outfitStyle) {
    case 'silk_saree':
      return `<path d="M74 512 C84 416 136 376 198 366 L256 410 L314 366 C376 376 428 416 438 512 Z" fill="${p}"/>
              <path d="M148 378 L346 512 L426 512 L212 366 Z" fill="${p}" opacity="0.95"/>
              <path d="M154 374 L358 512" stroke="${s}" stroke-width="14" stroke-opacity="0.9"/>
              <path d="M168 370 L372 512" stroke="${s}" stroke-width="3" stroke-dasharray="6 5" stroke-opacity="0.9"/>`;
    case 'embroidered_kurti':
      return `<path d="M78 512 C88 416 138 376 200 368 L256 418 L312 368 C374 376 424 416 434 512 Z" fill="${p}"/>
              <path d="M204 370 L256 424 L308 370" fill="none" stroke="${s}" stroke-width="6" stroke-linejoin="round"/>
              <circle cx="256" cy="444" r="4" fill="${s}"/><circle cx="256" cy="466" r="4" fill="${s}"/><circle cx="256" cy="488" r="4" fill="${s}"/>`;
    case 'tailored_blazer':
      return `<path d="M72 512 C82 414 132 374 198 366 L256 462 L314 366 C380 374 430 414 440 512 Z" fill="${p}"/>
              <path d="M204 368 L256 456 L308 368 L256 408 Z" fill="${s}"/>
              <path d="M192 368 L244 456 L212 456 L176 392 Z" fill="${p}" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/>
              <path d="M320 368 L268 456 L300 456 L336 392 Z" fill="${p}" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/>`;
    case 'linen_shirt':
      return `<path d="M78 512 C88 418 136 378 202 368 L256 436 L310 368 C376 378 424 418 434 512 Z" fill="${p}"/>
              <path d="M202 368 L228 416 L256 398 L284 416 L310 368" fill="${s}" opacity="0.24"/>
              <line x1="256" y1="430" x2="256" y2="512" stroke="${s}" stroke-width="2.5" stroke-opacity="0.6"/>`;
    case 'evening_gown':
      return `<path d="M90 512 C100 434 140 398 196 406 C228 412 244 426 256 426 C268 426 284 412 316 406 C372 398 412 434 422 512 Z" fill="${p}"/>
              <path d="M196 406 C228 414 244 426 256 426 C268 426 284 414 316 406" fill="none" stroke="${s}" stroke-width="4"/>`;
    case 'cozy_hoodie':
      return `<path d="M74 512 C84 418 134 374 196 364 L316 364 C378 374 428 418 438 512 Z" fill="${p}"/>
              <path d="M194 366 Q256 424 318 366" fill="none" stroke="${s}" stroke-width="10" stroke-opacity="0.35"/>
              <line x1="228" y1="398" x2="222" y2="466" stroke="${s}" stroke-width="4" stroke-linecap="round"/>
              <line x1="284" y1="398" x2="290" y2="466" stroke="${s}" stroke-width="4" stroke-linecap="round"/>`;
    case 'leather_jacket':
      return `<path d="M70 512 C82 414 134 372 198 364 L256 446 L314 364 C378 372 430 414 442 512 Z" fill="${p}"/>
              <path d="M208 368 L256 436 L304 368 Z" fill="#18121E"/>
              <path d="M188 370 L238 436 L196 442 Z" fill="${s}" fill-opacity="0.22" stroke="${s}" stroke-width="2.5"/>
              <path d="M324 370 L274 436 L316 442 Z" fill="${s}" fill-opacity="0.22" stroke="${s}" stroke-width="2.5"/>`;
    case 'gothic_velvet':
      return `<path d="M68 512 C80 410 132 370 198 364 L256 430 L314 364 C380 370 432 410 444 512 Z" fill="${p}"/>
              <path d="M180 368 L256 440 L332 368" fill="none" stroke="${s}" stroke-width="4" stroke-opacity="0.85"/>
              <polygon points="256,432 264,448 256,464 248,448" fill="${s}"/>`;
    case 'trench_coat':
      return `<path d="M72 512 C84 414 134 372 198 364 L256 444 L314 364 C378 372 428 414 440 512 Z" fill="${p}"/>
              <path d="M214 366 L256 432 L298 366 Z" fill="#0F172A"/>
              <path d="M192 364 L236 444 L178 444 Z" fill="${s}" fill-opacity="0.18"/>
              <path d="M320 364 L276 444 L334 444 Z" fill="${s}" fill-opacity="0.18"/>
              <circle cx="226" cy="472" r="5" fill="${s}"/><circle cx="286" cy="472" r="5" fill="${s}"/>`;
    case 'royal_mantle':
      return `<path d="M68 512 C80 412 132 372 198 364 L256 420 L314 364 C380 372 432 412 444 512 Z" fill="${p}"/>
              <path d="M174 376 Q256 438 338 376" fill="none" stroke="${s}" stroke-width="9" stroke-opacity="0.9"/>
              <circle cx="256" cy="418" r="10" fill="${s}"/>`;
  }
}

function renderMouth(r: CharacterPortraitRecipe): string {
  const c = r.lipColor;
  switch (r.expression) {
    case 'warm_smile':
      return `<path d="M226 304 Q256 324 286 304 Q256 314 226 304 Z" fill="#FFF7F8"/>
              <path d="M224 303 Q240 296 256 300 Q272 296 288 303 Q256 326 224 303 Z" fill="${c}" opacity="0.92"/>
              <path d="M232 305 Q256 316 280 305" fill="none" stroke="#FFFDFD" stroke-width="3" stroke-linecap="round"/>`;
    case 'confident_grin':
      return `<path d="M222 302 Q256 328 290 302 Q256 312 222 302 Z" fill="#FFFDFD"/>
              <path d="M220 301 Q238 295 256 299 Q274 295 292 301 Q256 330 220 301 Z" fill="none" stroke="${c}" stroke-width="5"/>`;
    case 'playful_smirk':
      return `<path d="M230 308 Q256 314 286 298" fill="none" stroke="${c}" stroke-width="6.5" stroke-linecap="round"/>
              <path d="M238 313 Q260 318 278 306" fill="none" stroke="${c}" stroke-width="3.5" stroke-linecap="round" opacity="0.7"/>`;
    case 'shy_blush':
      return `<path d="M234 306 Q256 317 278 306" fill="none" stroke="${c}" stroke-width="5.5" stroke-linecap="round"/>
              <path d="M239 304 Q256 299 273 304" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    case 'calm_gaze':
      return `<path d="M229 306 Q244 299 256 303 Q268 299 283 306 Q256 318 229 306 Z" fill="${c}"/>`;
    case 'mysterious_allure':
      return `<path d="M227 306 Q243 297 256 302 Q269 297 285 304 Q256 320 227 306 Z" fill="${c}"/>
              <path d="M236 307 Q256 311 278 305" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>`;
  }
}

function renderAccessory(r: CharacterPortraitRecipe): string {
  const s = r.outfitSecondary;
  switch (r.accessory) {
    case 'jhumkas':
      return `<g fill="${s}" stroke="#78350F" stroke-width="1">
                <circle cx="166" cy="272" r="5"/><path d="M156 288 Q166 274 176 288 Z"/>
                <circle cx="346" cy="272" r="5"/><path d="M336 288 Q346 274 356 288 Z"/>
              </g>`;
    case 'gold_hoops':
      return `<g fill="none" stroke="${s}" stroke-width="3.5">
                <circle cx="166" cy="278" r="12"/><circle cx="346" cy="278" r="12"/>
              </g>`;
    case 'emerald_drops':
      return `<g fill="#10B981" stroke="${s}" stroke-width="2">
                <polygon points="166,268 173,282 166,294 159,282"/>
                <polygon points="346,268 353,282 346,294 339,282"/>
              </g>`;
    case 'pearl_clips':
      return `<g fill="#FFFDF7" stroke="#E2E8F0" stroke-width="1">
                <circle cx="324" cy="156" r="5"/><circle cx="332" cy="166" r="5"/><circle cx="338" cy="177" r="5"/>
                <circle cx="166" cy="270" r="5"/><circle cx="346" cy="270" r="5"/>
              </g>`;
    case 'glasses':
      return `<g fill="rgba(255,255,255,0.08)" stroke="#E2E8F0" stroke-width="3.2">
                <rect x="184" y="218" width="58" height="36" rx="10"/>
                <rect x="270" y="218" width="58" height="36" rx="10"/>
                <line x1="242" y1="234" x2="270" y2="234"/>
              </g>`;
    case 'round_specs':
      return `<g fill="rgba(255,255,255,0.08)" stroke="${s}" stroke-width="3">
                <circle cx="213" cy="236" r="24"/>
                <circle cx="299" cy="236" r="24"/>
                <line x1="237" y1="235" x2="275" y2="235"/>
              </g>`;
    case 'choker':
      return `<rect x="214" y="346" width="84" height="10" rx="5" fill="#18121E" stroke="${s}" stroke-width="1.5"/>
              <circle cx="256" cy="356" r="6" fill="${s}"/>`;
    case 'gold_necklace':
      return `<path d="M206 364 Q256 404 306 364" fill="none" stroke="${s}" stroke-width="4"/>
              <circle cx="256" cy="388" r="7" fill="${s}"/>
              <circle cx="166" cy="272" r="4.5" fill="${s}"/><circle cx="346" cy="272" r="4.5" fill="${s}"/>`;
    case 'silver_tiara':
      return `<path d="M188 144 L216 112 L238 132 L256 98 L274 132 L296 112 L324 144 Q256 130 188 144 Z" fill="#F1F5F9" stroke="${s}" stroke-width="2"/>
              <circle cx="256" cy="116" r="5" fill="${r.glowColor}"/>`;
    case 'flower_crown':
      return `<g>
                <circle cx="192" cy="144" r="11" fill="#FB7185"/><circle cx="192" cy="144" r="4" fill="#FEF08A"/>
                <circle cx="222" cy="130" r="12" fill="#FDE68A"/><circle cx="222" cy="130" r="4" fill="#F59E0B"/>
                <circle cx="256" cy="124" r="13" fill="#F472B6"/><circle cx="256" cy="124" r="4.5" fill="#FFFDF7"/>
                <circle cx="290" cy="130" r="12" fill="#34D399"/><circle cx="290" cy="130" r="4" fill="#FEF08A"/>
                <circle cx="320" cy="144" r="11" fill="#FB7185"/><circle cx="320" cy="144" r="4" fill="#FEF08A"/>
              </g>`;
    case 'headphones':
      return `<path d="M150 232 C150 112 362 112 362 232" fill="none" stroke="#E2E8F0" stroke-width="9" stroke-linecap="round"/>
              <rect x="136" y="216" width="24" height="58" rx="12" fill="#1E293B" stroke="${s}" stroke-width="3"/>
              <rect x="352" y="216" width="24" height="58" rx="12" fill="#1E293B" stroke="${s}" stroke-width="3"/>`;
    case 'bindi_studs':
      return `<circle cx="166" cy="272" r="5" fill="${s}"/>
              <circle cx="346" cy="272" r="5" fill="${s}"/>
              <path d="M214 366 Q256 392 298 366" fill="none" stroke="${s}" stroke-width="2.5"/>`;
  }
}

export function generateCharacterPortraitSvg(input: {
  id?: string;
  name: string;
  category?: CharacterCategory;
  imagineStyle?: ImagineStyle;
}): string {
  const r = buildPortraitRecipe(input);
  const uid = hashString(`${input.id || ''}:${input.name}`).toString(36);
  const fScaleX = r.faceWidth.toFixed(3);
  const fScaleY = r.jawHeight.toFixed(3);
  const b1x = 80 + (hashString(input.name) % 70);
  const b2x = 360 + (hashString(`${input.name}b`) % 80);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg-${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${r.bgTop}"/>
      <stop offset="100%" stop-color="${r.bgBottom}"/>
    </linearGradient>
    <radialGradient id="halo-${uid}" cx="50%" cy="38%" r="54%">
      <stop offset="0%" stop-color="${r.glowColor}" stop-opacity="0.52"/>
      <stop offset="55%" stop-color="${r.bokehColor}" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="${r.bgBottom}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="skin-${uid}" x1="30%" y1="15%" x2="70%" y2="95%">
      <stop offset="0%" stop-color="${r.skinTone}"/>
      <stop offset="100%" stop-color="${r.skinShadow}"/>
    </linearGradient>
    <radialGradient id="blush-${uid}" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${r.blushTone}" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="${r.blushTone}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <!-- Studio Portrait Backdrop & Cinematic Bokeh -->
  <rect width="512" height="512" fill="url(#bg-${uid})"/>
  <rect width="512" height="512" fill="url(#halo-${uid})"/>
  <circle cx="${b1x}" cy="112" r="46" fill="${r.bokehColor}" fill-opacity="0.16"/>
  <circle cx="${b2x}" cy="148" r="34" fill="${r.glowColor}" fill-opacity="0.22"/>
  <circle cx="${b1x + 40}" cy="340" r="24" fill="#FFFDF7" fill-opacity="0.1"/>
  <circle cx="${b2x - 28}" cy="310" r="30" fill="${r.bokehColor}" fill-opacity="0.14"/>

  <!-- Back Hair Layer -->
  ${renderBackHair(r)}

  <!-- Neck & Shoulders -->
  <path d="M214 316 L214 388 L298 388 L298 316 Z" fill="url(#skin-${uid})"/>
  <ellipse cx="256" cy="338" rx="42" ry="18" fill="${r.skinShadow}" opacity="0.45"/>
  <path d="M120 456 C142 384 192 368 256 368 C320 368 370 384 392 456 L402 512 L110 512 Z" fill="url(#skin-${uid})"/>

  <!-- Outfit Layer -->
  ${renderOutfit(r)}

  <!-- Sculpted Face & Ears -->
  <g transform="translate(256 236) scale(${fScaleX} ${fScaleY}) translate(-256 -236)">
    <ellipse cx="168" cy="248" rx="15" ry="24" fill="${r.skinShadow}"/>
    <ellipse cx="344" cy="248" rx="15" ry="24" fill="${r.skinShadow}"/>
    <path d="M170 218 C170 150 206 120 256 120 C306 120 342 150 342 218 C342 288 302 346 256 346 C210 346 170 288 170 218 Z" fill="url(#skin-${uid})"/>
    <!-- Subtle Cheek Glow -->
    <ellipse cx="204" cy="272" rx="28" ry="18" fill="url(#blush-${uid})"/>
    <ellipse cx="308" cy="272" rx="28" ry="18" fill="url(#blush-${uid})"/>
    <!-- Eyebrows -->
    <path d="M192 210 Q214 198 238 208" fill="none" stroke="${r.hairColor}" stroke-width="5.2" stroke-linecap="round"/>
    <path d="M274 208 Q298 198 320 210" fill="none" stroke="${r.hairColor}" stroke-width="5.2" stroke-linecap="round"/>
    ${r.hasBindi ? `<circle cx="256" cy="204" r="4.5" fill="${r.outfitSecondary}"/>` : ''}
    <!-- Expressive Eyes with Lashes & Catchlights -->
    <g>
      <path d="M194 236 Q214 222 236 236 Q214 248 194 236 Z" fill="#FFFDFD"/>
      <circle cx="215" cy="236" r="10.5" fill="${r.eyeColor}"/>
      <circle cx="215" cy="236" r="5" fill="#0B0912"/>
      <circle cx="219" cy="232" r="2.8" fill="#FFFFFF"/>
      <path d="M191 235 Q214 218 238 235" fill="none" stroke="#140F18" stroke-width="4.2" stroke-linecap="round"/>

      <path d="M276 236 Q298 222 318 236 Q298 248 276 236 Z" fill="#FFFDFD"/>
      <circle cx="297" cy="236" r="10.5" fill="${r.eyeColor}"/>
      <circle cx="297" cy="236" r="5" fill="#0B0912"/>
      <circle cx="301" cy="232" r="2.8" fill="#FFFFFF"/>
      <path d="M274 235 Q298 218 321 235" fill="none" stroke="#140F18" stroke-width="4.2" stroke-linecap="round"/>
    </g>
    <!-- Delicate Nose -->
    <path d="M256 236 L252 272 Q256 278 263 273" fill="none" stroke="${r.skinShadow}" stroke-width="3.2" stroke-linecap="round"/>
    <!-- Lips & Expression -->
    ${renderMouth(r)}
  </g>

  <!-- Front Hair Fringe & Frame -->
  ${renderFrontHair(r)}

  <!-- Jewelry & Signature Accessories -->
  ${renderAccessory(r)}

  <!-- Soft Editorial Vignette -->
  <rect width="512" height="512" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
</svg>`;
}

const portraitCache = new Map<string, string>();

export function getCharacterPortraitDataUrl(input: {
  id?: string;
  name: string;
  category?: CharacterCategory;
  imagineStyle?: ImagineStyle;
}): string {
  const cacheKey = `${input.id || ''}|${input.name}|${input.category || ''}|${input.imagineStyle || ''}`;
  const cached = portraitCache.get(cacheKey);
  if (cached) return cached;

  const svg = generateCharacterPortraitSvg(input);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  portraitCache.set(cacheKey, url);
  return url;
}

/**
 * Converts a character's portrait image URL (bundled JPG or inline SVG data URL)
 * into a 512x512 square PNG Blob suitable for permanent Firebase Storage upload.
 */
export async function renderPortraitToSquarePngBlob(sourceUrl: string): Promise<Blob> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser context.');
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not initialize 2D canvas context.'));
          return;
        }
        // Center-crop to 1:1 square
        const sw = img.naturalWidth || size;
        const sh = img.naturalHeight || size;
        const side = Math.min(sw, sh);
        const sx = (sw - side) / 2;
        const sy = Math.max(0, (sh - side) * 0.25);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to encode portrait PNG blob.'));
              return;
            }
            resolve(blob);
          },
          'image/png',
          0.92,
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Could not load source portrait image.'));
    img.src = sourceUrl;
  });
}
