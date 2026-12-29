# GLACIER APERTURE

A responsive 2D glacial chamber navigation game built strictly with **HTML, CSS, and vanilla JavaScript** (`index.html`, `style.css`, `game.js`).

## Project Development Rules

- **Allowed files:** `index.html`, `style.css`, `game.js` for the game, and `README.md` for documentation.
- **Incremental phases:** Every phase builds on the previous phase without deleting, replacing, or breaking completed functionality.
- **Level structure:** Every level contains **exactly two obstacle types**, with unique layouts, objectives, and increasing difficulty.
- **Quality:** Tested every phase with responsive Windows/desktop and mobile support, committed separately per phase.

## Phase 01 – Project Foundation

- Clean state machine: `BOOT`, `MENU`, `PLAYING`, `PAUSED`, `LEVEL_COMPLETE`, `GAME_OVER`, `VICTORY`.
- Configuration-driven **five-level architecture** with startup validation enforcing exactly two obstacle types per level.
- Responsive `devicePixelRatio` Canvas scaling (`960 × 540` logical 16:9 viewport).
- Reliable initialization with desktop keyboard controls (WASD / Arrows, Space for Pulse, P/Esc to Pause) and mobile touch controls (pointer drag + D-pad + Pulse button).

### Five-Level Plan

| Level | Name | Obstacle Types (Exactly 2) | Objective |
| --- | --- | --- | --- |
| 1 | Frostline Entry | Ice Wall + Wind Gust | 3 Cryo-Cores |
| 2 | Shattered Drift | Falling Icicle + Slip Patch | 4 Cryo-Cores |
| 3 | Fracture Corridor | Moving Glacier + Frost Vent | 2 Seals + 3 Cryo-Cores |
| 4 | Mirror Abyss | Cryo Prism + Cracking Floe | 5 Cryo-Cores |
| 5 | Core Aperture | Vortex Well + Shifting Gate | 3 Seals + 5 Cryo-Cores |

## Phase 02 – Player and Physics

- Fixed-timestep physics loop (`60 Hz` accumulator with frame delta clamping).
- Gravity, responsive jumping (`coyoteTime` + `jumpBuffer`), and fast-fall.
- Solid ice platforms with clean top-landing collision and `grounded` detection.
- Accurate arena boundaries (left/right walls, ceiling, floor) with desktop keyboard, mouse drag, and mobile touch controls.

## Phase 03 – Arctic Environment

- Layered glacier silhouettes with subtle player-driven horizontal parallax.
- Animated aurora borealis ribbons and soft overhead glacial light shaft.
- Snowy ice platforms with drop shadows, crisp snow caps, and hanging mini-icicle trim.
- Dual-layer optimized snowfall with gentle sinusoidal drift.

## Phase 04 – Aperture Mechanics

- Interactive 6-blade **iris shutter** that smoothly opens when level objectives are complete.
- **Aperture rotation** (`Q` / `E` keys) with live target notch (amber) vs. player alignment notch (cyan/emerald).
- **Alignment detection** and **exposure timing** meter (`0% → 100%`) displayed both on the canvas and in the HUD (`APERTURE` readout).
- Accurate **silhouette capture** triggers only when both alignment and exposure conditions are satisfied.

## Phase 05 – Shadow and Core Obstacles

- Exact **3-second trailing shadow** driven by recorded player positions (`SHADOW_DELAY = 3.0s`).
- Accurate shadow collision detection with fair respawn (resets shadow buffer, player velocity, and transient hazards like cracking floes).
- All five levels maintain **exactly two obstacle types per level**, with hazard timers and the shadow pausing, resuming, and resetting cleanly with the game state machine.

## Phase 06 – Level 01: Frostbound Ridge

- Rebuilt Level 01 as **Frostbound Ridge** with a guided tutorial platform layout, mid-level **checkpoints**, and aperture silhouette capture victory conditions.
- Enforces **exactly two obstacle types**: **Crevasse Gaps** and the **3-second Trailing Shadow**.
- Touching a checkpoint activates its beacon and updates the respawn location.

## Phase 07 – Level 02: Shiver Pass

- Rebuilt Level 02 as **Shiver Pass** with narrower platforms, mid-level checkpoints, additional objectives (`1 Seal + 4 Cryo-Cores`), and higher aperture exposure pressure.
- Enforces **exactly two obstacle types**: **Moving Shearing Snow Cornices** and the **3-second Trailing Shadow**.

## Phase 08 – Level 03: Crystal Veil

- Rebuilt Level 03 as **Crystal Veil** with a crystal cavern palette, elevated challenging platforms, mid-level checkpoints, and aperture objectives (`2 Seals + 3 Cryo-Cores`).
- Enforces **exactly two obstacle types**: **Rotating Crystal Barriers** and the **3-second Trailing Shadow**.

## Phase 09 – Level 04: Frostfall Abyss

- Rebuilt Level 04 as **Frostfall Abyss** with vertical glacier exploration, moving ice platforms, mid-level checkpoints, and `5 Cryo-Cores + Aperture` objectives.
- Enforces **exactly two obstacle types**: **Falling Icicles** and the **3-second Trailing Shadow**.

## Phase 10 – Level 05: Aurora Crown

- Rebuilt Level 05 as **Aurora Crown** — the final, hardest chamber featuring moving platforms, mid-level checkpoints, complex aperture capture (`3 Seals + 5 Cryo-Cores`), and the genuine final victory state.
- Enforces **exactly two obstacle types**: **Rotating Ice Gates** and the **3-second Trailing Shadow**.

## Phase 11 – Five-Level Integration & Progression

- Integrated all five levels with reliable menu level selection, **level introduction banners** showing the chamber name and its two obstacle types, **replay level** support from the completion overlay, and seamless **next-level progression**.
- Individual level configurations load cleanly, and completing Level 5 (**Aurora Crown**) triggers the final expedition victory screen.

## Phase 12 – Persistence, Checkpoints & Instant Restarts

- Added safe `localStorage` persistence for **completed levels**, **permanent achievements** (`first_capture`, `flawless_chamber`, `expedition_complete`), and **saved statistics** (`totalCaptures`, `totalDeaths`, `totalRestarts`).
- Added instant restart hotkey (`R`) during gameplay/pause that resets temporary level data (shadow, hazards, cores, seals, checkpoints, exposure) while preserving permanent progress.
- Added completion checkmarks (`✓`) to the menu level selector.

## Phase 13 – Premium Arctic Interface & Feedback

- Added glowing **Integrity pips** (`●●●`) for clear health/retry feedback.
- Added a live **Exposure timing bar** beneath the `APERTURE` HUD readout.
- Added a persistent **Progress Summary** (`Chambers Cleared • Achievements • Captures`) on the main menu panel.

## Phase 14 – Responsive Touch Controls

- Added mobile touch buttons for **aperture rotation** (`⟲` / `⟳`), **light activation** (`LIGHT`), and **jump** (`JUMP`) alongside the D-pad for simultaneous multi-touch actions.
- Added safe input cancellation on `pointercancel`, `blur`, and `visibilitychange` plus `orientationchange` canvas resizing without affecting desktop keyboard/mouse inputs.

## Phase 15 – Visual Polish & Smooth Animations

- Level-tinted **aurora lighting** driven by each chamber's unique palette accent.
- Diagonal **crystal reflection sheen** on snowy ice platforms for enhanced depth and ice texture.
- Smooth velocity-based **player squash & stretch** animation and directional visor highlight while maintaining crisp obstacle visibility and performance.

## Phase 16 – Procedural Web Audio & Controls

- Zero-dependency Web Audio API engine for **arctic wind ambience**, **jump**, **core/seal collection**, **hazard damage**, **silhouette capture**, and **victory fanfare**.
- Added functional **Mute toggle** (`♪` / `✕`) in the HUD and automatic ambience pause/resume synchronized with game state.

## Phase 17 – Achievements & Floating Celebrations

- Added floating canvas celebration toasts for **Cryo-Core pickups**, **Thermal Seals**, **Checkpoints**, and **Achievement unlocks**.
- Preserved and expanded verified permanent achievements (`first_capture`, `flawless_chamber`, `speed_runner`, `expedition_complete`) saved in `localStorage`.

## Phase 18 – Safe Save Migration & Per-Level Records

- Upgraded persistence schema to `v2` with safe automatic migration from `v1` saves, preserving all completed levels, achievements, and statistics.
- Added per-level **best completion times** (`bestTimes`) and **checkpoint retry counts** (`levelRetries`).
- Added validation/deduplication guards to prevent save corruption or loss during refreshes and replays.

## Phase 19 – Complete Game Integration

- Integrated and verified all five levels, exact two-obstacle rules per level, aperture mechanics, 3-second trailing shadow, checkpoints, achievements, procedural audio, responsive desktop/mobile controls, and persistent schema `v2` records.

## Phase 20 – Final Polish, Cross-Device QA & Documentation

- Verified desktop (Windows), tablet, and mobile responsive canvas scaling (`16:9` logical viewport with `devicePixelRatio` clamping at `2x` for smooth performance).
- Confirmed multi-touch D-pad, rotation, light pulse, and jump controls with safe `pointercancel` / `blur` / `visibilitychange` cleanup and `orientationchange` resizing.

## Controls

| Action | Desktop (Windows) | Mobile / Tablet |
| --- | --- | --- |
| Move Left / Right | `A` / `D` or `←` / `→` | D-pad `◀` / `▶` or drag on canvas |
| Jump | `W`, `↑`, or `Space` | `JUMP` button or drag upward |
| Fast-Fall | `S` or `↓` | D-pad `▼` |
| Rotate Aperture | `Q` / `E` | `⟲` / `⟳` buttons |
| Light / Pulse | `Shift` | `LIGHT` button |
| Pause / Resume | `P` or `Esc` | HUD `II` button |
| Instant Restart | `R` | HUD `↻` button |
| Mute / Unmute Audio | — | HUD `♪` / `✕` button |
| Fullscreen | HUD `⛶` button | HUD `⛶` button |

## Running Locally

Open `index.html` in any modern desktop or mobile browser. No build step or external dependencies required.
