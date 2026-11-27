import type { Difficulty, MapDefinition, Vec2, WeatherRuntimeState, WeatherType } from './types.ts';

export interface WeatherPresetConfig {
  label: string;
  seekerVisionMult: number;
  openAreaSpeedMult: number;
  suspicionRateMult: number;
}

export const WEATHER_PRESETS: Record<WeatherType, WeatherPresetConfig> = {
  CLEAR: {
    label: 'Clear Dusk',
    seekerVisionMult: 1.0,
    openAreaSpeedMult: 1.0,
    suspicionRateMult: 1.0,
  },
  MONSOON_RAIN: {
    label: 'Monsoon Rain',
    seekerVisionMult: 0.78,
    openAreaSpeedMult: 0.84,
    suspicionRateMult: 0.88,
  },
  THICK_MIST: {
    label: 'Thick Mist',
    seekerVisionMult: 0.56,
    openAreaSpeedMult: 0.90,
    suspicionRateMult: 0.76,
  },
};

function getNextWeather(current: WeatherType, difficulty: Difficulty): WeatherType {
  if (difficulty === 'MONSOON') {
    if (current === 'MONSOON_RAIN') return 'THICK_MIST';
    if (current === 'THICK_MIST') return 'CLEAR';
    return 'MONSOON_RAIN';
  }
  if (current === 'CLEAR') return 'MONSOON_RAIN';
  if (current === 'MONSOON_RAIN') return 'THICK_MIST';
  return 'CLEAR';
}

function getWeatherDuration(weather: WeatherType, difficulty: Difficulty): number {
  if (difficulty === 'MONSOON') {
    if (weather === 'CLEAR') return 16;
    if (weather === 'MONSOON_RAIN') return 28;
    return 26;
  }
  if (weather === 'CLEAR') return 22;
  if (weather === 'MONSOON_RAIN') return 26;
  return 24;
}

export function createInitialWeatherState(difficulty: Difficulty): WeatherRuntimeState {
  const initial: WeatherType = difficulty === 'MONSOON' ? 'MONSOON_RAIN' : 'CLEAR';
  const preset = WEATHER_PRESETS[initial];
  return {
    current: initial,
    label: preset.label,
    timeLeft: getWeatherDuration(initial, difficulty),
    intensity: initial === 'CLEAR' ? 0 : 0.95,
    nextWeather: getNextWeather(initial, difficulty),
    seekerVisionMult: preset.seekerVisionMult,
    openAreaSpeedMult: preset.openAreaSpeedMult,
    lightningFlash: 0,
    lightningRevealLeft: 0,
    nextLightningIn: initial === 'MONSOON_RAIN' ? 7.5 : 12.5,
  };
}

export function advanceWeatherState(
  state: WeatherRuntimeState,
  difficulty: Difficulty,
  dt: number,
  enableLightning = false,
): { state: WeatherRuntimeState; changed: boolean; banner: string | null; lightningStruck: boolean } {
  let current = state.current;
  let timeLeft = state.timeLeft - dt;
  let intensity = state.intensity;
  let nextWeather = state.nextWeather;
  let changed = false;
  let banner: string | null = null;
  let lightningFlash = Math.max(0, (state.lightningFlash ?? 0) - dt * 1.45);
  let lightningRevealLeft = Math.max(0, (state.lightningRevealLeft ?? 0) - dt);
  let nextLightningIn = state.nextLightningIn ?? 10;
  let lightningStruck = false;

  if (timeLeft <= 0) {
    current = nextWeather;
    nextWeather = getNextWeather(current, difficulty);
    timeLeft = getWeatherDuration(current, difficulty);
    changed = true;
    if (current === 'MONSOON_RAIN') {
      intensity = Math.max(intensity, 0.75);
      banner = 'Monsoon Rain swept in — Seeker vision -22% · Open ground slowed!';
    } else if (current === 'THICK_MIST') {
      intensity = Math.max(intensity, 0.75);
      banner = 'Thick Kerala Mist rolled in — Seeker sight -44% · Open speed -10%!';
    } else {
      banner = 'Skies cleared — Full Seeker visibility & normal courtyard sprint restored.';
    }
  }

  if (enableLightning) {
    nextLightningIn -= dt * (current === 'MONSOON_RAIN' ? 1.4 : current === 'THICK_MIST' ? 0.9 : 0.7);
    if (nextLightningIn <= 0) {
      lightningStruck = true;
      lightningFlash = 1.0;
      lightningRevealLeft = 2.1;
      const baseWait = current === 'MONSOON_RAIN' ? 9.5 : 13.5;
      nextLightningIn = baseWait + Math.random() * 7.5;
    }
  }

  const targetIntensity = current === 'CLEAR' ? 0 : 1;
  const blendStep = dt * 0.9;
  if (intensity < targetIntensity) {
    intensity = Math.min(targetIntensity, intensity + blendStep);
  } else if (intensity > targetIntensity) {
    intensity = Math.max(targetIntensity, intensity - blendStep);
  }

  const preset = WEATHER_PRESETS[current];
  return {
    state: {
      current,
      label: preset.label,
      timeLeft: Math.max(0, timeLeft),
      intensity,
      nextWeather,
      seekerVisionMult: preset.seekerVisionMult,
      openAreaSpeedMult: preset.openAreaSpeedMult,
      lightningFlash,
      lightningRevealLeft,
      nextLightningIn,
    },
    changed,
    banner,
    lightningStruck,
  };
}

/**
 * Returns true if the player is standing in open ground (not inside a hiding spot,
 * not inside the safe base shelter, and not within 40px of any building/altar eaves).
 */
export function isPositionInOpenArea(
  pos: Vec2,
  map: MapDefinition,
  hiddenSpotId: string | null = null,
): boolean {
  if (hiddenSpotId) return false;

  // Safe Base offers roofed veranda shelter
  const base = map.safeBase;
  if (
    pos.x >= base.x - 14 &&
    pos.x <= base.x + base.w + 14 &&
    pos.y >= base.y - 14 &&
    pos.y <= base.y + base.h + 14
  ) {
    return false;
  }

  // Within 40px of any HOUSE or ALTAR eaves provides shelter from rain/mist
  const shelterMargin = 40;
  for (const obs of map.obstacles) {
    if (obs.kind !== 'HOUSE' && obs.kind !== 'ALTAR') continue;
    if (
      pos.x >= obs.x - shelterMargin &&
      pos.x <= obs.x + obs.w + shelterMargin &&
      pos.y >= obs.y - shelterMargin &&
      pos.y <= obs.y + obs.h + shelterMargin
    ) {
      return false;
    }
  }

  return true;
}
