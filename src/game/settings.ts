export type AppLanguage = 'en' | 'ml';
export type ControlScheme = 'WASD_AND_ARROWS' | 'ARROWS_ONLY' | 'WASD_ONLY';

export interface GameSettings {
  language: AppLanguage;
  masterVolume: number; // 0..1
  ambienceVolume: number; // 0..1
  sfxVolume: number; // 0..1
  muted: boolean;
  controlScheme: ControlScheme;
  sneakToggleMode: boolean;
  moveSensitivity: number; // 0.7..1.35
  tutorialCompleted: boolean;
}

const SETTINGS_KEY = 'kalikkalam_settings_v1';

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  language: 'en',
  masterVolume: 0.85,
  ambienceVolume: 0.8,
  sfxVolume: 0.9,
  muted: false,
  controlScheme: 'WASD_AND_ARROWS',
  sneakToggleMode: false,
  moveSensitivity: 1.0,
  tutorialCompleted: false,
};

export function loadGameSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_GAME_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      language: parsed.language === 'ml' ? 'ml' : 'en',
      masterVolume:
        typeof parsed.masterVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.masterVolume))
          : DEFAULT_GAME_SETTINGS.masterVolume,
      ambienceVolume:
        typeof parsed.ambienceVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.ambienceVolume))
          : DEFAULT_GAME_SETTINGS.ambienceVolume,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_GAME_SETTINGS.sfxVolume,
      muted: Boolean(parsed.muted),
      controlScheme:
        parsed.controlScheme === 'ARROWS_ONLY' || parsed.controlScheme === 'WASD_ONLY'
          ? parsed.controlScheme
          : 'WASD_AND_ARROWS',
      sneakToggleMode: Boolean(parsed.sneakToggleMode),
      moveSensitivity:
        typeof parsed.moveSensitivity === 'number'
          ? Math.max(0.7, Math.min(1.35, parsed.moveSensitivity))
          : DEFAULT_GAME_SETTINGS.moveSensitivity,
      tutorialCompleted: Boolean(parsed.tutorialCompleted),
    };
  } catch {
    return { ...DEFAULT_GAME_SETTINGS };
  }
}

export function saveGameSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write errors
  }
}
