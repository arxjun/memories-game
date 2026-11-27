import type {
  AvatarAccessory,
  AvatarBackGear,
  AvatarConfig,
  AvatarEyebrowStyle,
  AvatarEyewear,
  AvatarEyeStyle,
  AvatarFabricPattern,
  AvatarFaceShape,
  AvatarFacialHair,
  AvatarExpression,
  AvatarGender,
  AvatarHairStyle,
  AvatarOutfitStyle,
  AvatarPresetId,
} from './types.ts';

export interface AvatarPresetDef {
  id: AvatarPresetId;
  label: string;
  subtitle: string;
  defaultOutfit: string;
  defaultAccent: string;
  defaultHairStyle: AvatarHairStyle;
  defaultAccessory: AvatarAccessory;
  defaultOutfitStyle: AvatarOutfitStyle;
  defaultPattern: AvatarFabricPattern;
  defaultEyewear: AvatarEyewear;
  defaultBackGear: AvatarBackGear;
}

export const AVATAR_GENDERS: { id: AvatarGender; label: string }[] = [
  { id: 'FEMALE', label: 'Female' },
  { id: 'MALE', label: 'Male' },
  { id: 'NEUTRAL', label: 'Neutral' },
];

export const AVATAR_PRESETS: AvatarPresetDef[] = [
  {
    id: 'villager',
    label: 'Tharavadu',
    subtitle: 'Classic Kasavu',
    defaultOutfit: '#f4efe2',
    defaultAccent: '#d97706',
    defaultHairStyle: 'BUN',
    defaultAccessory: 'JASMINE',
    defaultOutfitStyle: 'KASAVU_SAREE',
    defaultPattern: 'KASAVU_BORDER',
    defaultEyewear: 'NONE',
    defaultBackGear: 'NONE',
  },
  {
    id: 'kalari',
    label: 'Kalari',
    subtitle: 'Agile Fighter',
    defaultOutfit: '#0f766e',
    defaultAccent: '#fbbf24',
    defaultHairStyle: 'KNOT',
    defaultAccessory: 'HEADBAND',
    defaultOutfitStyle: 'KALARI_WRAP',
    defaultPattern: 'STRIPES',
    defaultEyewear: 'NONE',
    defaultBackGear: 'MUNDH_SHAWL',
  },
  {
    id: 'festival',
    label: 'Utsavam',
    subtitle: 'Festival Silk',
    defaultOutfit: '#be123c',
    defaultAccent: '#fde047',
    defaultHairStyle: 'BRAID',
    defaultAccessory: 'GOLD_STUDS',
    defaultOutfitStyle: 'PATTU_PAVADAI',
    defaultPattern: 'KASAVU_BORDER',
    defaultEyewear: 'NONE',
    defaultBackGear: 'NONE',
  },
  {
    id: 'boatman',
    label: 'Kettuvallam',
    subtitle: 'Backwater Scout',
    defaultOutfit: '#047857',
    defaultAccent: '#f59e0b',
    defaultHairStyle: 'CURLY',
    defaultAccessory: 'MUNDH_CAP',
    defaultOutfitStyle: 'MUNDU_SHIRT',
    defaultPattern: 'CHECKS',
    defaultEyewear: 'SUN_SHADES',
    defaultBackGear: 'LANTERN_PACK',
  },
  {
    id: 'scholar',
    label: 'Palayam',
    subtitle: 'Heritage Scholar',
    defaultOutfit: '#fef3c7',
    defaultAccent: '#b45309',
    defaultHairStyle: 'PARTED',
    defaultAccessory: 'NONE',
    defaultOutfitStyle: 'KURTA_SHAWL',
    defaultPattern: 'KASAVU_BORDER',
    defaultEyewear: 'ROUND_SPECS',
    defaultBackGear: 'SCHOOL_SATCHEL',
  },
  {
    id: 'watcher',
    label: 'Kaval',
    subtitle: 'Night Watch',
    defaultOutfit: '#334155',
    defaultAccent: '#f97316',
    defaultHairStyle: 'WAVY',
    defaultAccessory: 'TILAK',
    defaultOutfitStyle: 'KURTA_SHAWL',
    defaultPattern: 'SOLID',
    defaultEyewear: 'HALF_RIM',
    defaultBackGear: 'LANTERN_PACK',
  },
  {
    id: 'school_kid',
    label: 'Pallikoodam',
    subtitle: 'Childhood Scout',
    defaultOutfit: '#1d4ed8',
    defaultAccent: '#fbbf24',
    defaultHairStyle: 'PONYTAIL',
    defaultAccessory: 'HEADBAND',
    defaultOutfitStyle: 'MUNDU_SHIRT',
    defaultPattern: 'CHECKS',
    defaultEyewear: 'NONE',
    defaultBackGear: 'KITE_SPOOL',
  },
  {
    id: 'trivandrum_royal',
    label: 'Kowdiar',
    subtitle: 'Palace Heritage',
    defaultOutfit: '#7f1d1d',
    defaultAccent: '#f59e0b',
    defaultHairStyle: 'BOB',
    defaultAccessory: 'GOLD_STUDS',
    defaultOutfitStyle: 'KASAVU_SAREE',
    defaultPattern: 'KASAVU_BORDER',
    defaultEyewear: 'HALF_RIM',
    defaultBackGear: 'MUNDH_SHAWL',
  },
];

export const SKIN_TONES = [
  { id: 'sandal', label: 'Sandal', hex: '#e5b88b' },
  { id: 'amber', label: 'Honey', hex: '#d19a66' },
  { id: 'teak', label: 'Teak', hex: '#b67848' },
  { id: 'bronze', label: 'Bronze', hex: '#945930' },
  { id: 'cocoa', label: 'Malabar', hex: '#714021' },
  { id: 'ebony', label: 'Deep Teak', hex: '#4f2b16' },
];

export const OUTFIT_COLORS = [
  { id: 'kasavu', label: 'Kasavu Cream', hex: '#f4efe2' },
  { id: 'emerald', label: 'Paddy Green', hex: '#059669' },
  { id: 'crimson', label: 'Festival Crimson', hex: '#be123c' },
  { id: 'teal', label: 'Backwater Teal', hex: '#0f766e' },
  { id: 'indigo', label: 'Neelambari', hex: '#3730a3' },
  { id: 'saffron', label: 'Kavi Saffron', hex: '#d97706' },
  { id: 'maroon', label: 'Royal Maroon', hex: '#7f1d1d' },
  { id: 'slate', label: 'Monsoon Slate', hex: '#334155' },
];

export const ACCENT_COLORS = [
  { id: 'gold', label: 'Kasavu Gold', hex: '#fbbf24' },
  { id: 'copper', label: 'Bell Brass', hex: '#d97706' },
  { id: 'rose', label: 'Lotus Rose', hex: '#fb7185' },
  { id: 'jade', label: 'Leaf Jade', hex: '#34d399' },
  { id: 'ivory', label: 'Ivory Trim', hex: '#fef3c7' },
  { id: 'coral', label: 'Chemparathi', hex: '#f97316' },
];

export const HAIR_COLORS = [
  { id: 'jet', label: 'Jet Black', hex: '#1c1917' },
  { id: 'espresso', label: 'Dark Brown', hex: '#3b2314' },
  { id: 'chestnut', label: 'Chestnut', hex: '#5c3317' },
  { id: 'silver', label: 'Elder Silver', hex: '#9ca3af' },
];

export const EYE_COLORS = [
  { id: 'obsidian', label: 'Deep Black', hex: '#1c1917' },
  { id: 'tamarind', label: 'Warm Brown', hex: '#4a2511' },
  { id: 'hazel', label: 'Honey Hazel', hex: '#784819' },
  { id: 'amber', label: 'Golden Amber', hex: '#92400e' },
];

export const FACE_SHAPES: { id: AvatarFaceShape; label: string }[] = [
  { id: 'OVAL', label: 'Oval' },
  { id: 'ROUND', label: 'Soft Round' },
  { id: 'HEART', label: 'Heart' },
  { id: 'SQUARE', label: 'Strong Jaw' },
];

export const EYE_STYLES: { id: AvatarEyeStyle; label: string }[] = [
  { id: 'WARM', label: 'Almond Eyes' },
  { id: 'BRIGHT', label: 'Bright Wide' },
  { id: 'CALM', label: 'Calm Hooded' },
  { id: 'PLAYFUL', label: 'Smiling Eyes' },
];

export const EYEBROW_STYLES: { id: AvatarEyebrowStyle; label: string }[] = [
  { id: 'NATURAL', label: 'Natural' },
  { id: 'ARCHED', label: 'Arched' },
  { id: 'THICK', label: 'Bold' },
];

export const EXPRESSIONS: { id: AvatarExpression; label: string }[] = [
  { id: 'SMILE', label: 'Warm Smile' },
  { id: 'GRIN', label: 'Playful Grin' },
  { id: 'FOCUSED', label: 'Focused' },
  { id: 'WHISTLE', label: 'Whistling' },
];

export const FACIAL_HAIRS: { id: AvatarFacialHair; label: string }[] = [
  { id: 'NONE', label: 'Clean' },
  { id: 'MUSTACHE', label: 'Meen Mustache' },
  { id: 'STUBBLE', label: 'Light Stubble' },
  { id: 'BEARD', label: 'Full Beard' },
];

export const EYEWEAR_STYLES: { id: AvatarEyewear; label: string }[] = [
  { id: 'NONE', label: 'No Eyewear' },
  { id: 'ROUND_SPECS', label: 'Round Specs' },
  { id: 'SUN_SHADES', label: 'Coastal Shades' },
  { id: 'HALF_RIM', label: 'Gold Half-Rim' },
];

export const BACK_GEARS: { id: AvatarBackGear; label: string }[] = [
  { id: 'NONE', label: 'No Pack' },
  { id: 'SCHOOL_SATCHEL', label: 'School Bag' },
  { id: 'MUNDH_SHAWL', label: 'Kasavu Melmundu' },
  { id: 'KITE_SPOOL', label: 'Patta & Spool' },
  { id: 'LANTERN_PACK', label: 'Brass Tiffin Pack' },
];

export const OUTFIT_STYLES: { id: AvatarOutfitStyle; label: string }[] = [
  { id: 'KASAVU_SAREE', label: 'Kasavu Drape' },
  { id: 'PATTU_PAVADAI', label: 'Pattu Pavadai' },
  { id: 'MUNDU_SHIRT', label: 'Mundu & Shirt' },
  { id: 'KALARI_WRAP', label: 'Kalari Sash' },
  { id: 'KURTA_SHAWL', label: 'Kurta & Melmundu' },
];

export const FABRIC_PATTERNS: { id: AvatarFabricPattern; label: string }[] = [
  { id: 'KASAVU_BORDER', label: 'Kasavu Zari' },
  { id: 'CHECKS', label: 'Kaili Checks' },
  { id: 'STRIPES', label: 'Kasavu Stripes' },
  { id: 'SOLID', label: 'Solid Handloom' },
];

export const HAIR_STYLES: { id: AvatarHairStyle; label: string }[] = [
  { id: 'BUN', label: 'Konda Bun' },
  { id: 'BRAID', label: 'Long Braid' },
  { id: 'PIGTAILS', label: 'Twin Braids' },
  { id: 'PONYTAIL', label: 'High Ponytail' },
  { id: 'BOB', label: 'Classic Bob' },
  { id: 'CURLY', label: 'Curly Crop' },
  { id: 'SHORT', label: 'Short Crop' },
  { id: 'WAVY', label: 'Wavy Locks' },
  { id: 'PARTED', label: 'Side Part' },
  { id: 'KNOT', label: 'Kudumi Knot' },
];

export const ACCESSORIES: { id: AvatarAccessory; label: string }[] = [
  { id: 'NONE', label: 'None' },
  { id: 'JASMINE', label: 'Jasmine Mullappoo' },
  { id: 'GOLD_STUDS', label: 'Gold Jimikki' },
  { id: 'BINDI_MARK', label: 'Sindoor Bindi' },
  { id: 'HEADBAND', label: 'Kalari Band' },
  { id: 'TILAK', label: 'Chandanam Tilak' },
  { id: 'MUNDH_CAP', label: 'Boatman Band' },
  { id: 'GLASSES', label: 'Wire Glasses' },
];

export interface ResolvedAvatarParts {
  faceShape: AvatarFaceShape;
  eyeStyle: AvatarEyeStyle;
  eyeColor: string;
  eyebrowStyle: AvatarEyebrowStyle;
  expression: AvatarExpression;
  facialHair: AvatarFacialHair;
  eyewear: AvatarEyewear;
  backGear: AvatarBackGear;
  outfitStyle: AvatarOutfitStyle;
  pattern: AvatarFabricPattern;
}

export function resolveAvatarParts(avatar: AvatarConfig): ResolvedAvatarParts {
  const def = createDefaultAvatarForGender(avatar.gender);
  const resolvedEyewear: AvatarEyewear =
    avatar.eyewear && VALID_EYEWEAR.has(avatar.eyewear)
      ? avatar.eyewear
      : avatar.accessory === 'GLASSES'
        ? 'ROUND_SPECS'
        : def.eyewear ?? 'NONE';
  return {
    faceShape: avatar.faceShape ?? def.faceShape ?? 'OVAL',
    eyeStyle: avatar.eyeStyle ?? def.eyeStyle ?? 'WARM',
    eyeColor: avatar.eyeColor ?? def.eyeColor ?? '#4a2511',
    eyebrowStyle: avatar.eyebrowStyle ?? def.eyebrowStyle ?? 'NATURAL',
    expression: avatar.expression ?? def.expression ?? 'SMILE',
    facialHair: avatar.facialHair ?? def.facialHair ?? 'NONE',
    eyewear: resolvedEyewear,
    backGear: avatar.backGear && VALID_BACK_GEAR.has(avatar.backGear) ? avatar.backGear : def.backGear ?? 'NONE',
    outfitStyle: avatar.outfitStyle ?? def.outfitStyle ?? 'MUNDU_SHIRT',
    pattern: avatar.pattern ?? def.pattern ?? 'KASAVU_BORDER',
  };
}

export function createDefaultAvatarForGender(gender: AvatarGender): AvatarConfig {
  if (gender === 'FEMALE') {
    return {
      gender: 'FEMALE',
      preset: 'festival',
      skinTone: '#d19a66',
      outfitColor: '#be123c',
      accentColor: '#fbbf24',
      hairColor: '#1c1917',
      hairStyle: 'BRAID',
      accessory: 'JASMINE',
      faceShape: 'HEART',
      eyeStyle: 'WARM',
      eyeColor: '#4a2511',
      eyebrowStyle: 'ARCHED',
      expression: 'SMILE',
      facialHair: 'NONE',
      eyewear: 'NONE',
      backGear: 'NONE',
      outfitStyle: 'PATTU_PAVADAI',
      pattern: 'KASAVU_BORDER',
    };
  }
  if (gender === 'MALE') {
    return {
      gender: 'MALE',
      preset: 'villager',
      skinTone: '#b67848',
      outfitColor: '#f4efe2',
      accentColor: '#d97706',
      hairColor: '#1c1917',
      hairStyle: 'SHORT',
      accessory: 'TILAK',
      faceShape: 'SQUARE',
      eyeStyle: 'BRIGHT',
      eyeColor: '#1c1917',
      eyebrowStyle: 'THICK',
      expression: 'GRIN',
      facialHair: 'NONE',
      eyewear: 'NONE',
      backGear: 'NONE',
      outfitStyle: 'MUNDU_SHIRT',
      pattern: 'KASAVU_BORDER',
    };
  }
  return {
    gender: 'NEUTRAL',
    preset: 'kalari',
    skinTone: '#d19a66',
    outfitColor: '#0f766e',
    accentColor: '#fbbf24',
    hairColor: '#1c1917',
    hairStyle: 'WAVY',
    accessory: 'HEADBAND',
    faceShape: 'OVAL',
    eyeStyle: 'WARM',
    eyeColor: '#4a2511',
    eyebrowStyle: 'NATURAL',
    expression: 'SMILE',
    facialHair: 'NONE',
    eyewear: 'NONE',
    backGear: 'MUNDH_SHAWL',
    outfitStyle: 'KALARI_WRAP',
    pattern: 'STRIPES',
  };
}

export const DEFAULT_AVATAR: AvatarConfig = createDefaultAvatarForGender('FEMALE');

const VALID_GENDERS = new Set<AvatarGender>(['FEMALE', 'MALE', 'NEUTRAL']);
const VALID_PRESETS = new Set<AvatarPresetId>([
  'villager',
  'kalari',
  'festival',
  'boatman',
  'scholar',
  'watcher',
  'school_kid',
  'trivandrum_royal',
]);
const VALID_HAIRS = new Set<AvatarHairStyle>([
  'BUN',
  'BRAID',
  'SHORT',
  'WAVY',
  'PARTED',
  'KNOT',
  'CURLY',
  'PIGTAILS',
  'PONYTAIL',
  'BOB',
]);
const VALID_ACCESSORIES = new Set<AvatarAccessory>([
  'NONE',
  'JASMINE',
  'HEADBAND',
  'TILAK',
  'GLASSES',
  'MUNDH_CAP',
  'BINDI_MARK',
  'GOLD_STUDS',
]);
const VALID_EYEWEAR = new Set<AvatarEyewear>(['NONE', 'ROUND_SPECS', 'SUN_SHADES', 'HALF_RIM']);
const VALID_BACK_GEAR = new Set<AvatarBackGear>([
  'NONE',
  'SCHOOL_SATCHEL',
  'MUNDH_SHAWL',
  'KITE_SPOOL',
  'LANTERN_PACK',
]);
const VALID_FACE_SHAPES = new Set<AvatarFaceShape>(['OVAL', 'ROUND', 'HEART', 'SQUARE']);
const VALID_EYE_STYLES = new Set<AvatarEyeStyle>(['WARM', 'BRIGHT', 'CALM', 'PLAYFUL']);
const VALID_EYEBROWS = new Set<AvatarEyebrowStyle>(['NATURAL', 'ARCHED', 'THICK']);
const VALID_EXPRESSIONS = new Set<AvatarExpression>(['SMILE', 'GRIN', 'FOCUSED', 'WHISTLE']);
const VALID_FACIAL_HAIRS = new Set<AvatarFacialHair>(['NONE', 'MUSTACHE', 'STUBBLE', 'BEARD']);
const VALID_OUTFIT_STYLES = new Set<AvatarOutfitStyle>([
  'KASAVU_SAREE',
  'PATTU_PAVADAI',
  'MUNDU_SHIRT',
  'KALARI_WRAP',
  'KURTA_SHAWL',
]);
const VALID_PATTERNS = new Set<AvatarFabricPattern>([
  'KASAVU_BORDER',
  'CHECKS',
  'STRIPES',
  'SOLID',
]);

function isHexColor(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
}

export function sanitizeAvatarConfig(raw: unknown): AvatarConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_AVATAR };
  const obj = raw as Partial<AvatarConfig>;
  const gender: AvatarGender =
    obj.gender && VALID_GENDERS.has(obj.gender) ? obj.gender : DEFAULT_AVATAR.gender;
  const base = createDefaultAvatarForGender(gender);
  const eyewear: AvatarEyewear =
    obj.eyewear && VALID_EYEWEAR.has(obj.eyewear)
      ? obj.eyewear
      : obj.accessory === 'GLASSES'
        ? 'ROUND_SPECS'
        : base.eyewear ?? 'NONE';
  return {
    gender,
    preset: obj.preset && VALID_PRESETS.has(obj.preset) ? obj.preset : base.preset,
    skinTone: isHexColor(obj.skinTone) ? obj.skinTone : base.skinTone,
    outfitColor: isHexColor(obj.outfitColor) ? obj.outfitColor : base.outfitColor,
    accentColor: isHexColor(obj.accentColor) ? obj.accentColor : base.accentColor,
    hairColor: isHexColor(obj.hairColor) ? obj.hairColor : base.hairColor,
    hairStyle: obj.hairStyle && VALID_HAIRS.has(obj.hairStyle) ? obj.hairStyle : base.hairStyle,
    accessory:
      obj.accessory && VALID_ACCESSORIES.has(obj.accessory) ? obj.accessory : base.accessory,
    faceShape: obj.faceShape && VALID_FACE_SHAPES.has(obj.faceShape) ? obj.faceShape : base.faceShape,
    eyeStyle: obj.eyeStyle && VALID_EYE_STYLES.has(obj.eyeStyle) ? obj.eyeStyle : base.eyeStyle,
    eyeColor: isHexColor(obj.eyeColor) ? obj.eyeColor : base.eyeColor,
    eyebrowStyle:
      obj.eyebrowStyle && VALID_EYEBROWS.has(obj.eyebrowStyle)
        ? obj.eyebrowStyle
        : base.eyebrowStyle,
    expression:
      obj.expression && VALID_EXPRESSIONS.has(obj.expression) ? obj.expression : base.expression,
    facialHair:
      obj.facialHair && VALID_FACIAL_HAIRS.has(obj.facialHair)
        ? obj.facialHair
        : base.facialHair,
    eyewear,
    backGear:
      obj.backGear && VALID_BACK_GEAR.has(obj.backGear) ? obj.backGear : base.backGear ?? 'NONE',
    outfitStyle:
      obj.outfitStyle && VALID_OUTFIT_STYLES.has(obj.outfitStyle)
        ? obj.outfitStyle
        : base.outfitStyle,
    pattern: obj.pattern && VALID_PATTERNS.has(obj.pattern) ? obj.pattern : base.pattern,
  };
}

export function randomizeAvatarConfig(genderOverride?: AvatarGender): AvatarConfig {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const gender = genderOverride ?? pick(AVATAR_GENDERS).id;
  const preset = pick(AVATAR_PRESETS);
  const hairChoices: AvatarHairStyle[] =
    gender === 'FEMALE'
      ? ['BUN', 'BRAID', 'PIGTAILS', 'PONYTAIL', 'BOB', 'WAVY', 'CURLY']
      : gender === 'MALE'
        ? ['SHORT', 'CURLY', 'PARTED', 'KNOT', 'WAVY', 'BOB']
        : ['WAVY', 'CURLY', 'KNOT', 'PARTED', 'BUN', 'SHORT', 'PONYTAIL', 'BOB'];
  const accessoryChoices: AvatarAccessory[] =
    gender === 'FEMALE'
      ? ['JASMINE', 'GOLD_STUDS', 'BINDI_MARK', 'HEADBAND', 'NONE']
      : gender === 'MALE'
        ? ['TILAK', 'HEADBAND', 'MUNDH_CAP', 'NONE']
        : ['HEADBAND', 'TILAK', 'JASMINE', 'NONE'];

  return {
    gender,
    preset: preset.id,
    skinTone: pick(SKIN_TONES).hex,
    outfitColor: pick(OUTFIT_COLORS).hex,
    accentColor: pick(ACCENT_COLORS).hex,
    hairColor: pick(HAIR_COLORS.slice(0, 3)).hex,
    hairStyle: pick(hairChoices),
    accessory: pick(accessoryChoices),
    faceShape: pick(FACE_SHAPES).id,
    eyeStyle: pick(EYE_STYLES).id,
    eyeColor: pick(EYE_COLORS).hex,
    eyebrowStyle: pick(EYEBROW_STYLES).id,
    expression: pick(EXPRESSIONS).id,
    facialHair: gender === 'MALE' && Math.random() < 0.45 ? pick(FACIAL_HAIRS.slice(1)).id : 'NONE',
    eyewear: Math.random() < 0.45 ? pick(EYEWEAR_STYLES.slice(1)).id : 'NONE',
    backGear: Math.random() < 0.6 ? pick(BACK_GEARS.slice(1)).id : 'NONE',
    outfitStyle: preset.defaultOutfitStyle,
    pattern: pick(FABRIC_PATTERNS).id,
  };
}

export function botAvatarFromSeed(seedIndex: number, role: 'HIDER' | 'SEEKER'): AvatarConfig {
  const gender: AvatarGender = seedIndex % 2 === 0 ? 'FEMALE' : 'MALE';
  const preset = AVATAR_PRESETS[seedIndex % AVATAR_PRESETS.length];
  const skin = SKIN_TONES[(seedIndex * 2) % SKIN_TONES.length].hex;
  const outfit =
    role === 'SEEKER'
      ? seedIndex % 2 === 0
        ? '#f4efe2'
        : '#334155'
      : OUTFIT_COLORS[(seedIndex + 1) % OUTFIT_COLORS.length].hex;
  const expressionPool: AvatarExpression[] = ['SMILE', 'GRIN', 'FOCUSED', 'WHISTLE'];
  const facePool: AvatarFaceShape[] = ['OVAL', 'ROUND', 'HEART', 'SQUARE'];
  const backPool: AvatarBackGear[] = ['NONE', 'SCHOOL_SATCHEL', 'MUNDH_SHAWL', 'KITE_SPOOL', 'LANTERN_PACK'];
  return {
    gender,
    preset: preset.id,
    skinTone: skin,
    outfitColor: outfit,
    accentColor: role === 'SEEKER' ? '#f59e0b' : preset.defaultAccent,
    hairColor: HAIR_COLORS[seedIndex % 3].hex,
    hairStyle:
      gender === 'FEMALE'
        ? seedIndex % 5 === 0
          ? 'PONYTAIL'
          : seedIndex % 4 === 0
            ? 'BUN'
            : seedIndex % 3 === 0
              ? 'PIGTAILS'
              : 'BRAID'
        : seedIndex % 4 === 0
          ? 'BOB'
          : seedIndex % 3 === 0
            ? 'CURLY'
            : 'SHORT',
    accessory:
      role === 'SEEKER'
        ? 'HEADBAND'
        : gender === 'FEMALE'
          ? seedIndex % 2 === 0
            ? 'JASMINE'
            : 'GOLD_STUDS'
          : 'TILAK',
    faceShape: facePool[seedIndex % facePool.length],
    eyeStyle: EYE_STYLES[seedIndex % EYE_STYLES.length].id,
    eyeColor: EYE_COLORS[seedIndex % EYE_COLORS.length].hex,
    eyebrowStyle: EYEBROW_STYLES[seedIndex % EYEBROW_STYLES.length].id,
    expression: role === 'SEEKER' ? 'FOCUSED' : expressionPool[seedIndex % expressionPool.length],
    facialHair: gender === 'MALE' && role === 'SEEKER' ? 'MUSTACHE' : 'NONE',
    eyewear: role === 'SEEKER' && seedIndex % 3 === 0 ? 'HALF_RIM' : seedIndex % 4 === 0 ? 'ROUND_SPECS' : 'NONE',
    backGear: role === 'SEEKER' ? 'LANTERN_PACK' : backPool[seedIndex % backPool.length],
    outfitStyle:
      gender === 'FEMALE'
        ? seedIndex % 2 === 0
          ? 'KASAVU_SAREE'
          : 'PATTU_PAVADAI'
        : 'MUNDU_SHIRT',
    pattern: FABRIC_PATTERNS[seedIndex % FABRIC_PATTERNS.length].id,
  };
}
