import type { AppLanguage } from './settings';

export interface CopyBundle {
  subtitleLine: string;
  titleDescription: string;
  customizeAvatar: string;
  howToPlay: string;
  quickTutorial: string;
  settings: string;
  leaderboard: string;
  community: string;
  downloadShare: string;
  memoriesBtn: string;
  watchTrailer: string;
  downloadTrailer: string;
  soloMode: string;
  multiplayerMode: string;
  roleHiding: string;
  roleSeeking: string;
  difficultyDusk: string;
  difficultyMonsoon: string;
  startSolo: string;
  createRoom: string;
  join: string;
  controlsHintLine: string;
  installApp: string;
  installIOS: string;
  languageLabel: string;
  loadingTitle: string;
  loadingSubtitle: string;
  hudHiding: string;
  hudSeeking: string;
  hudSound: string;
  hudMuted: string;
  hudMenu: string;
  hudPhotos: string;
  hudStealthConcealed: string;
  hudStealthLowProfile: string;
  hudStealthVisible: string;
  hudStealthExposed: string;
  pauseTitleSolo: string;
  pauseTitleMulti: string;
  resume: string;
  restart: string;
  mapSelect: string;
  leaveRoom: string;
  settingsTitle: string;
  audioSection: string;
  controlsSection: string;
  languageSection: string;
  masterVolume: string;
  ambienceVolume: string;
  sfxVolume: string;
  muteAll: string;
  controlSchemeLabel: string;
  sneakModeLabel: string;
  sneakHold: string;
  sneakToggle: string;
  sensitivityLabel: string;
  replayTutorial: string;
  close: string;
  tutorialHeading: string;
  tutorialSkip: string;
  tutorialNext: string;
  tutorialFinish: string;
}

const EN: CopyBundle = {
  subtitleLine: 'Kerala Childhood Olichukali · Unlimited (∞) Players',
  titleDescription:
    'Step into nostalgic Kerala compounds from Tangasseri Lighthouse and Ashtamudi Lake to Alappuzha canals and Trivandrum Napier Grounds. Slip behind carved temple pillars or latch inside teak chests to evade AI & friend Seekers.',
  customizeAvatar: 'Customize Avatar',
  howToPlay: 'How to Play & Guide',
  quickTutorial: '30s Tutorial',
  settings: 'Settings',
  leaderboard: 'Leaderboard & Achievements',
  community: 'Comments & Chat',
  downloadShare: 'Download & Share',
  memoriesBtn: 'Old Trivandrum Photos',
  watchTrailer: 'Watch Movie Trailer',
  downloadTrailer: 'Download Trailer (.mp4)',
  soloMode: '1 Player (Solo)',
  multiplayerMode: 'Multiplayer (∞)',
  roleHiding: 'Role: Hiding',
  roleSeeking: 'Role: Seeking',
  difficultyDusk: 'Dusk Patrol',
  difficultyMonsoon: 'Monsoon Alert',
  startSolo: 'Start Solo Match',
  createRoom: 'Create Room',
  join: 'Join',
  controlsHintLine:
    'Desktop: WASD / Arrows Move · Shift Sneak · Space / E Act · Click / F Pebble · Mobile: Joystick & Touch Buttons',
  installApp: 'Install App',
  installIOS: 'Add to Home Screen',
  languageLabel: 'മലയാളം',
  loadingTitle: 'Entering Kerala Compound…',
  loadingSubtitle: 'Preparing 3D terrain, monsoon audio, and lanterns',
  hudHiding: 'Hiding',
  hudSeeking: 'Seeking',
  hudSound: 'Sound',
  hudMuted: 'Muted',
  hudMenu: 'Menu',
  hudPhotos: 'Photos',
  hudStealthConcealed: 'Concealed',
  hudStealthLowProfile: 'Low Profile',
  hudStealthVisible: 'Visible',
  hudStealthExposed: 'Exposed',
  pauseTitleSolo: 'Game Paused',
  pauseTitleMulti: 'Match Menu',
  resume: 'Resume',
  restart: 'Restart',
  mapSelect: 'Map Select',
  leaveRoom: 'Leave Room',
  settingsTitle: 'Game Settings',
  audioSection: 'Audio & Volume',
  controlsSection: 'Controls & Handling',
  languageSection: 'Display Language',
  masterVolume: 'Master Volume',
  ambienceVolume: 'Ambience & Monsoon',
  sfxVolume: 'Footsteps & Sound Effects',
  muteAll: 'Mute All Audio',
  controlSchemeLabel: 'Movement Keys',
  sneakModeLabel: 'Sneak Key Behavior',
  sneakHold: 'Hold Shift',
  sneakToggle: 'Toggle Shift',
  sensitivityLabel: 'Joystick & Aim Responsiveness',
  replayTutorial: 'Replay 30s Onboarding Tutorial',
  close: 'Close',
  tutorialHeading: '30-Second Quick Start',
  tutorialSkip: 'Skip Tutorial',
  tutorialNext: 'Next Step',
  tutorialFinish: 'Start Playing',
};

const ML: CopyBundle = {
  subtitleLine: 'കേരളീയ ബാല്യകാല ഒളിച്ചുകളി · പരിധിയില്ലാത്ത കളിക്കാർ (∞)',
  titleDescription:
    'തങ്കശ്ശേരി വിളക്കുമാടവും അഷ്ടമുടി കായലും ആലപ്പുഴ തോടുകളും തിരുവനന്തപുരം നേപ്പിയർ മൈതാനവും നിറഞ്ഞ ഗൃഹാതുര കേരളീയ അന്തരീക്ഷത്തിൽ ഒളിച്ചുകളിക്കാം. തൂണുകൾക്ക് പിന്നിലും മരപ്പെട്ടികളിലും ഒളിഞ്ഞ് AI തിരയലുകാരെ മറികടക്കൂ.',
  customizeAvatar: 'രൂപം മാറ്റുക',
  howToPlay: 'കളി നിയമങ്ങൾ',
  quickTutorial: '30സെ. പരിശീലനം',
  settings: 'ക്രമീകരണങ്ങൾ',
  leaderboard: 'മികച്ച സ്കോറുകൾ',
  community: 'കമന്റുകളും ചാറ്റും',
  downloadShare: 'ഡൗൺലോഡ് & ഷെയർ',
  memoriesBtn: 'പഴയ തിരുവനന്തപുരം ചിത്രങ്ങൾ',
  watchTrailer: 'ട്രെയിലർ കാണുക',
  downloadTrailer: 'ട്രെയിലർ (.mp4)',
  soloMode: 'സിംഗിൾ പ്ലെയർ (Solo)',
  multiplayerMode: 'മൾട്ടിപ്ലെയർ (∞)',
  roleHiding: 'വേഷം: ഒളിക്കുന്നയാൾ',
  roleSeeking: 'വേഷം: തിരയുന്നയാൾ',
  difficultyDusk: 'സന്ധ്യാ പട്രോൾ',
  difficultyMonsoon: 'മൺസൂൺ ജാഗ്രത',
  startSolo: 'സോളോ കളി തുടങ്ങുക',
  createRoom: 'റൂം തുടങ്ങുക',
  join: 'ചേരുക',
  controlsHintLine:
    'കീബോർഡ്: WASD / Arrows നീക്കം · Shift പതുങ്ങി നടക്കാം · Space / E ഒളിക്കാം · Click / F കല്ല് എറിയാം',
  installApp: 'ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക',
  installIOS: 'ഹോം സ്ക്രീനിൽ ചേർക്കുക',
  languageLabel: 'English',
  loadingTitle: 'കളിമുറ്റം ഒരുങ്ങുന്നു…',
  loadingSubtitle: '3D പരിസരവും മഴയുടെ ശബ്ദവും വിളക്കുകളും തയ്യാറാകുന്നു',
  hudHiding: 'ഒളിക്കുന്നു',
  hudSeeking: 'തിരയുന്നു',
  hudSound: 'ശബ്ദം',
  hudMuted: 'നിശ്ശബ്ദം',
  hudMenu: 'മെനു',
  hudPhotos: 'ചിത്രങ്ങൾ',
  hudStealthConcealed: 'മറഞ്ഞു',
  hudStealthLowProfile: 'സുരക്ഷിതം',
  hudStealthVisible: 'ദൃശ്യം',
  hudStealthExposed: 'പിടിക്കപ്പെട്ടു',
  pauseTitleSolo: 'കളി നിർത്തിവെച്ചു',
  pauseTitleMulti: 'മാച്ച് മെനു',
  resume: 'തുടരുക',
  restart: 'വീണ്ടും തുടങ്ങുക',
  mapSelect: 'മാപ്പ് തിരഞ്ഞെടുക്കുക',
  leaveRoom: 'റൂം വിടുക',
  settingsTitle: 'ഗെയിം ക്രമീകരണങ്ങൾ',
  audioSection: 'ശബ്ദ നിയന്ത്രണം',
  controlsSection: 'കൺട്രോളുകൾ',
  languageSection: 'ഭാഷ / Language',
  masterVolume: 'പ്രധാന ശബ്ദം',
  ambienceVolume: 'പശ്ചാത്തല സംഗീതവും മഴയും',
  sfxVolume: 'ശബ്ദ ഇഫക്റ്റുകൾ',
  muteAll: 'ശബ്ദം പൂർണ്ണമായി നിശ്ശബ്ദമാക്കുക',
  controlSchemeLabel: 'നീക്കത്തിനുള്ള കീകൾ',
  sneakModeLabel: 'പതുങ്ങുന്ന രീതി (Sneak)',
  sneakHold: 'അമർത്തിപ്പിടിക്കുക (Hold)',
  sneakToggle: 'ഒരിക്കൽ അമർത്തുക (Toggle)',
  sensitivityLabel: 'ജോയ്സ്റ്റിക്ക് & വേഗത ക്രമീകരണം',
  replayTutorial: '30 സെക്കൻഡ് ട്യൂട്ടോറിയൽ കാണുക',
  close: 'അടയ്ക്കുക',
  tutorialHeading: '30 സെക്കൻഡ് പരിശീലനം',
  tutorialSkip: 'ഒഴിവാക്കുക',
  tutorialNext: 'അടുത്തത്',
  tutorialFinish: 'കളി തുടങ്ങാം',
};

export function getCopy(lang: AppLanguage): CopyBundle {
  return lang === 'ml' ? ML : EN;
}
