# Kalikkalam · കളിക്കളം

> **Nostalgic 3D Kerala Childhood Hide-and-Seek (`Olichukali`)**  
> Presented by **Carnos**

**Kalikkalam** (*കളിക്കളം*) is a 3D stealth hide-and-seek game inspired by childhood evenings across classic Kerala compounds, ports, backwaters, and heritage grounds. Play **1-Player Solo** offline against obstacle-aware A\* AI Seekers and Hiders, or host **Unlimited (`∞`) Multiplayer** rooms with friends over WebSockets.

---

## Highlights & Features

### 3 Heritage Kerala Maps & Game Modes
| # | Map | Region & Landmarks | Mode & Rules | Match Length |
| - | --- | --- | --- | --- |
| 1 | **Thangamudi** | Kollam Port — Tangasseri Lighthouse, St. Thomas Fort, Chinnakada Clock Tower, Thevally Palace, Cheenavala fishing nets & 3 Ashtamudi Lake bridges | **Hide Survival** · 40 hiding spots, zero lamps · Outlast the timer or escape via the **KSWTD Boat Jetty** (unlocks at **65s**) | `2:45` (`165s`) · `8s` head start · `6` pebbles |
| 2 | **Venice of the East** | Alappuzha Backwaters — Punnamada Chundan snake boats, Kettuvallam houseboats, Pathiramanal lily lagoons & Kuttanad paddies | **Freeze Tag / 4-Box Hunt** · Touch frozen allies to rescue them (**3rd freeze eliminates**) or unlatch all 4 locked chests | `4:00` (`240s`) · `7s` head start · `5` pebbles |
| 3 | **Trivandrum** (*തിരുവനന്തപുരം*) | Napier Museum, Kanakakunnu Palace, University Clock Tower, Chalai Chaya Kada, Botanical Lily Pond & East Fort Stone Arch | **Flag Hoist** · Carry the Kowdiar flag to the Napier hoist pole · Seekers can reclaim the flag up to **2 times** per match | `4:00` (`240s`) · `8s` head start · `6` pebbles |

### Stealth, Weather & Kerala World Interactions
- **Traditional Kerala Lamps (*Vilakku*)**: Toggle brass *Nilavilakku* lamps to reshape light-and-shadow hiding zones or temporarily blind nearby Seekers.
- **Sandalwood Incense (*Thiri*)**: Lit incense corners release drifting smoke trails that obscure vision and leave sensory clues for Seekers.
- **Dynamic Monsoon Weather & Lightning**: Sudden rain squalls and lightning flashes illuminate dark corners dynamically.
- **Monsoon Puddles & Sound Hazards**: Stepping through puddles creates visible water ripples and noise rings that alert Seekers; dry palm fronds and roosters also create tactical noise hazards.
- **Stealth Meter & Props**: Live HUD visibility gauge reacts to pillars, chests, shadows, and crouch-sneaking. Toss **pebbles** to lure Seekers away, ring **brass bells**, or grab **Elaneer** (tender coconut) for a burst of speed.
- **Spatial Procedural Web Audio**: Synthesized footsteps by ground surface, rain, temple bells, and vegetation-reactive nighttime cicada chirps—with Master, Ambience, and SFX sliders plus instant mute.

### Solo AI, Multiplayer, Collectibles & Polish
- **Obstacle-Aware A\* AI**: 8-directional grid pathfinding with bridge navigation across water and corner-cut prevention powers both Solo AI Seekers/Hiders and multiplayer fill bots.
- **Old Trivandrum Photo Memories (*Ormakal* Archive)**: Discover glowing brass pedestals near iconic landmarks to restore vintage 1954–1965 archival photographs.
- **Onboarding & Bilingual UI**: Interactive **30-second quick-start tutorial**, dismissible live first-run HUD hints, and a full **English / മലയാളം** language toggle.
- **Avatar Studio, Leaderboard & Village Chat**: Customize traditional Kerala outfits (*Mundu*, *Pattu Pavadai*, *Kasavu* borders, jasmine, spectacles, umbrellas), compete for top 10 fastest runs, unlock achievements, and chat in Mango Tree Square.
- **Gameplay Movie Trailer**: Built-in **1280×720** cinematic trailer theater showcasing all 3 maps with procedural BGM tracks and `.webm` recording, plus downloadable `.mp4`.

---

## Controls

| Action | Desktop | Mobile / Touch |
| --- | --- | --- |
| Move | `WASD` or `Arrow Keys` (configurable in Settings) | Virtual Left Thumbstick |
| Sneak / Quiet Walk | `Shift` (Hold or Toggle mode in Settings) | `Sneak` Button |
| Hide / Rescue / Hoist / Toggle *Vilakku* | `Space` or `E` | `Act` Button |
| Toss Distraction Pebble | `Left Click` or `F` | `Pebble` Button |
| Pause / Menu | `Esc` | `Menu` Button |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Three.js, Tailwind CSS v4, Motion, Vite 8
- **Backend / Realtime**: Express, `ws` WebSocket server (`server.ts`), JSZip
- **PWA**: `vite-plugin-pwa` + Workbox service worker, Web App Manifest, adaptive & maskable icons

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20` and `npm`

### Install & Run Locally
```bash
npm install
npm run dev
```
The Express + Vite dev server and WebSocket multiplayer host run together on **`http://localhost:3000`**.

### Environment Variables
Copy `.env.example` if configuring optional deployment/API values (no secrets are committed to the repo):
- `APP_URL` — Public origin used when generating multiplayer invite URLs.
- `GEMINI_API_KEY` — Optional server-side environment variable if extending AI Studio capabilities.
- `PORT` — Server port (defaults to `3000`).

### Scripts
| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Express + WebSocket + Vite middleware development server on port `3000` |
| `npm run build` | Build production client assets and service worker into `dist/` |
| `npm start` | Run production server (`node server.ts` / Node ESM TypeScript runtime) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run clean` | Remove `dist/` build artifacts |

---

## Installable PWA, Single-File Export & Publishing

1. **Install as App (PWA)**  
   Open the hosted URL in Chrome, Edge, or Safari and click **Install App** (or **Add to Home Screen** on iOS) to cache assets for offline solo play.
2. **Single-File Offline Play (`Kalikkalam-Playable.html`)**  
   From **Download & Share**, export `Kalikkalam-Playable.html`—a self-contained single HTML file with maps, 3D assets, audio, and solo AI bots bundled together.
3. **Publish Single-Player to itch.io (`Kalikkalam-itch-html5.zip`)**  
   - Download **itch.io HTML5 (.zip)** from the **Download & Share** modal (or `GET /api/export-itch`).
   - On [itch.io/game/new](https://itch.io/game/new), set **Kind of project** to **HTML**, upload `Kalikkalam-itch-html5.zip`, enable **"This file will be played in the browser"**, and set viewport dimensions to **`1280 × 720`** (with Fullscreen & Mobile-friendly enabled).
4. **Host Live Multiplayer**  
   Deploy the full app (`npm run build` + `server.ts`) to a WebSocket-capable Node host on port `3000` (or `PORT`) and share your domain or room invite link (`/?room=CODE`).

---

## Project Structure

```text
├── index.html                  # HTML entry, PWA meta tags & Google Fonts (including Yatra One for Carnos)
├── metadata.json               # Applet metadata
├── server.ts                   # Express + WebSocket multiplayer server, bot AI, & export endpoints
├── exportStandalone.ts         # Self-contained single-file HTML5 bundler (for offline & itch.io ZIP)
├── vite.config.ts              # Vite + Tailwind + VitePWA Workbox configuration
├── public/                     # PWA icons, SVG emblem, and Kalikkalam-Gameplay-Trailer.mp4
└── src/
    ├── App.tsx                 # Main shell, routing between Title, Lobby, Loading & 3D Match
    ├── index.css               # Theme typography & Carnos wordmark styling
    ├── components/             # TitleScreen, GameHUD, SettingsModal, OnboardingTutorialModal,
    │                           # ShareGameModal, GameplayTrailerModal, OldTrivandrumAlbumModal, etc.
    └── game/                   # 3D engine, Three.js scene builder, procedural audio, A* pathfinding,
                                # maps, tasks, i18n (EN/ML), settings, avatar system & trailer director
```
