/* ==========================================================================
   GLACIER APERTURE — Phase 01: Project Foundation
   Single-file engine with configuration-driven 5-level architecture,
   clean game state machine, responsive DPR Canvas scaling, and reliable init.
   Each level defines EXACTLY two obstacle types.
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "glacier_aperture_progress_v1";

  function loadProgress() {
    const fallback = {
      schemaVersion: 2,
      completedLevels: [],
      achievements: [],
      bestTimes: {},
      levelRetries: {},
      stats: { totalCaptures: 0, totalDeaths: 0, totalRestarts: 0 },
    };
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return fallback;
      // Safe migration from v1 to v2 preserving all existing progress
      return {
        schemaVersion: 2,
        completedLevels: Array.isArray(parsed.completedLevels)
          ? Array.from(new Set(parsed.completedLevels.filter((n) => Number.isInteger(n) && n >= 1 && n <= 5)))
          : [],
        achievements: Array.isArray(parsed.achievements)
          ? Array.from(new Set(parsed.achievements.filter((a) => typeof a === "string")))
          : [],
        bestTimes: parsed.bestTimes && typeof parsed.bestTimes === "object" ? { ...parsed.bestTimes } : {},
        levelRetries: parsed.levelRetries && typeof parsed.levelRetries === "object" ? { ...parsed.levelRetries } : {},
        stats: {
          totalCaptures: Math.max(0, Number(parsed.stats?.totalCaptures) || 0),
          totalDeaths: Math.max(0, Number(parsed.stats?.totalDeaths) || 0),
          totalRestarts: Math.max(0, Number(parsed.stats?.totalRestarts) || 0),
        },
      };
    } catch {
      return fallback;
    }
  }

  function saveProgress(progress) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage quota/privacy mode errors
    }
  }

  // Logical coordinate system (16:9)
  const WORLD_WIDTH = 960;
  const WORLD_HEIGHT = 540;
  const FLOOR_Y = WORLD_HEIGHT - 28;
  const MAX_DT = 0.05; // Clamp frame delta to prevent tunneling
  const FIXED_DT = 1 / 60; // Fixed-timestep physics tick
  const GRAVITY = 980;
  const JUMP_VELOCITY = -470;
  const COYOTE_TIME = 0.12;
  const JUMP_BUFFER_TIME = 0.12;
  const SHADOW_DELAY = 3.0; // Exact 3-second trailing shadow
  const SHADOW_RADIUS = 12;

  // Clean Game States
  const GameState = Object.freeze({
    BOOT: "BOOT",
    MENU: "MENU",
    PLAYING: "PLAYING",
    PAUSED: "PAUSED",
    LEVEL_COMPLETE: "LEVEL_COMPLETE",
    GAME_OVER: "GAME_OVER",
    VICTORY: "VICTORY",
  });

  // Obstacle type metadata (for HUD display and level validation)
  const OBSTACLE_LABELS = Object.freeze({
    crevasse_gap: "Crevasse Gap",
    snow_cornice: "Shearing Snow Cornice",
    crystal_barrier: "Rotating Crystal Barrier",
    rotating_ice_gate: "Rotating Ice Gate",
    trailing_shadow: "3s Trailing Shadow",
    ice_wall: "Ice Wall",
    wind_gust: "Wind Gust",
    falling_icicle: "Falling Icicle",
    slip_patch: "Slip Patch",
    moving_glacier: "Moving Glacier",
    frost_vent: "Frost Vent",
    cryo_prism: "Cryo Prism",
    cracking_floe: "Cracking Floe",
    vortex_well: "Vortex Well",
    shifting_gate: "Shifting Gate",
  });

  // ========================================================================
  // FIVE-LEVEL CONFIGURATION ARCHITECTURE
  // Rule: Every level has EXACTLY two obstacle types, unique layout,
  //       distinct objective, and increasing difficulty.
  // ========================================================================
  const LEVELS = Object.freeze([
    {
      id: 1,
      name: "Frostbound Ridge",
      difficulty: 1,
      palette: { top: "#082038", bottom: "#04111e", accent: "#67e8f9" },
      obstacleTypes: ["crevasse_gap", "trailing_shadow"],
      objective: { cores: 3, seals: 0, label: "3 Cryo-Cores + Aperture" },
      spawn: { x: 80, y: 470 },
      aperture: { x: 874, y: 210, r: 30 },
      platforms: [
        { x: 130, y: 420, w: 160, h: 16 },
        { x: 350, y: 345, w: 190, h: 16 },
        { x: 600, y: 270, w: 170, h: 16 },
        { x: 785, y: 250, w: 135, h: 16 },
      ],
      checkpoints: [
        { x: 445, y: 345 },
        { x: 685, y: 270 },
      ],
      cores: [
        { x: 210, y: 378 },
        { x: 445, y: 302 },
        { x: 685, y: 226 },
      ],
      seals: [],
      obstacles: [
        { type: "crevasse_gap", x: 290, y: FLOOR_Y, w: 84, h: 28 },
        { type: "crevasse_gap", x: 565, y: FLOOR_Y, w: 92, h: 28 },
        { type: "trailing_shadow", delay: 3.0 },
      ],
    },
    {
      id: 2,
      name: "Shiver Pass",
      difficulty: 2,
      palette: { top: "#0a2540", bottom: "#051424", accent: "#38bdf8" },
      obstacleTypes: ["snow_cornice", "trailing_shadow"],
      objective: { cores: 4, seals: 1, label: "1 Seal + 4 Cores" },
      spawn: { x: 76, y: 470 },
      aperture: { x: 874, y: 150, r: 30 },
      platforms: [
        { x: 140, y: 418, w: 120, h: 16 },
        { x: 325, y: 345, w: 115, h: 16 },
        { x: 515, y: 272, w: 110, h: 16 },
        { x: 705, y: 205, w: 110, h: 16 },
        { x: 805, y: 195, w: 115, h: 16 },
      ],
      checkpoints: [
        { x: 382, y: 345 },
        { x: 760, y: 205 },
      ],
      cores: [
        { x: 200, y: 376 },
        { x: 382, y: 302 },
        { x: 570, y: 230 },
        { x: 760, y: 162 },
      ],
      seals: [{ x: 465, y: 470 }],
      obstacles: [
        { type: "snow_cornice", x: 250, y: 295, w: 72, h: 20, range: 65, speed: 1.5, phase: 0 },
        { type: "snow_cornice", x: 495, y: 220, w: 72, h: 20, range: 78, speed: 1.85, phase: 1.2 },
        { type: "snow_cornice", x: 640, y: 365, w: 80, h: 20, range: 85, speed: 1.65, phase: 2.1 },
        { type: "trailing_shadow", delay: 3.0 },
      ],
    },
    {
      id: 3,
      name: "Crystal Veil",
      difficulty: 3,
      palette: { top: "#121b46", bottom: "#060b20", accent: "#c084fc" },
      obstacleTypes: ["crystal_barrier", "trailing_shadow"],
      objective: { cores: 3, seals: 2, label: "2 Seals + 3 Cores" },
      spawn: { x: 76, y: 470 },
      aperture: { x: 874, y: 170, r: 30 },
      platforms: [
        { x: 130, y: 418, w: 120, h: 16 },
        { x: 310, y: 342, w: 120, h: 16 },
        { x: 495, y: 265, w: 120, h: 16 },
        { x: 685, y: 215, w: 120, h: 16 },
        { x: 805, y: 215, w: 115, h: 16 },
      ],
      checkpoints: [
        { x: 370, y: 342 },
        { x: 745, y: 215 },
      ],
      cores: [
        { x: 190, y: 376 },
        { x: 555, y: 222 },
        { x: 745, y: 172 },
      ],
      seals: [
        { x: 370, y: 470 },
        { x: 680, y: 470 },
      ],
      obstacles: [
        { type: "crystal_barrier", x: 310, y: 255, beamLength: 96, speed: 1.15, phase: 0 },
        { type: "crystal_barrier", x: 615, y: 310, beamLength: 108, speed: -1.35, phase: 1.1 },
        { type: "trailing_shadow", delay: 3.0 },
      ],
    },
    {
      id: 4,
      name: "Frostfall Abyss",
      difficulty: 4,
      palette: { top: "#0b1a36", bottom: "#030916", accent: "#7dd3fc" },
      obstacleTypes: ["falling_icicle", "trailing_shadow"],
      objective: { cores: 5, seals: 0, label: "5 Cryo-Cores + Aperture" },
      spawn: { x: 82, y: 470 },
      aperture: { x: 874, y: 120, r: 30 },
      platforms: [
        { x: 140, y: 430, w: 125, h: 16 },
        { x: 315, y: 360, w: 115, h: 16, range: 45, speed: 1.4, phase: 0 },
        { x: 505, y: 290, w: 115, h: 16, range: 52, speed: 1.65, phase: 1.2 },
        { x: 685, y: 215, w: 115, h: 16 },
        { x: 790, y: 165, w: 130, h: 16 },
      ],
      checkpoints: [
        { x: 202, y: 430 },
        { x: 742, y: 215 },
      ],
      cores: [
        { x: 202, y: 386 },
        { x: 372, y: 316 },
        { x: 562, y: 246 },
        { x: 480, y: 470 },
        { x: 742, y: 172 },
      ],
      seals: [],
      obstacles: [
        { type: "falling_icicle", x: 270, y: 40, r: 15, speed: 210, interval: 2.1, phase: 0.2 },
        { type: "falling_icicle", x: 465, y: 40, r: 15, speed: 235, interval: 1.85, phase: 0.9 },
        { type: "falling_icicle", x: 650, y: 40, r: 15, speed: 250, interval: 1.65, phase: 0.5 },
        { type: "trailing_shadow", delay: 3.0 },
      ],
    },
    {
      id: 5,
      name: "Aurora Crown",
      difficulty: 5,
      palette: { top: "#0f2042", bottom: "#040814", accent: "#2dd4bf" },
      obstacleTypes: ["rotating_ice_gate", "trailing_shadow"],
      objective: { cores: 5, seals: 3, label: "3 Seals + 5 Cores" },
      spawn: { x: 74, y: 470 },
      aperture: { x: 878, y: 120, r: 32 },
      platforms: [
        { x: 130, y: 425, w: 115, h: 16 },
        { x: 295, y: 350, w: 110, h: 16, range: 40, speed: 1.5, phase: 0 },
        { x: 470, y: 278, w: 110, h: 16 },
        { x: 640, y: 205, w: 110, h: 16, range: 46, speed: 1.75, phase: 1.3 },
        { x: 790, y: 165, w: 135, h: 16 },
      ],
      checkpoints: [
        { x: 525, y: 278 },
        { x: 810, y: 165 },
      ],
      cores: [
        { x: 187, y: 382 },
        { x: 350, y: 306 },
        { x: 525, y: 234 },
        { x: 695, y: 162 },
        { x: 480, y: 470 },
      ],
      seals: [
        { x: 230, y: 470 },
        { x: 620, y: 470 },
        { x: 830, y: 470 },
      ],
      obstacles: [
        { type: "rotating_ice_gate", x: 310, y: 235, beamLength: 88, speed: 1.35, phase: 0 },
        { type: "rotating_ice_gate", x: 560, y: 315, beamLength: 96, speed: -1.55, phase: 0.9 },
        { type: "rotating_ice_gate", x: 730, y: 245, beamLength: 84, speed: 1.75, phase: 1.8 },
        { type: "trailing_shadow", delay: 3.0 },
      ],
    },
  ]);

  // Verify every level has EXACTLY two obstacle types
  function validateLevelArchitecture() {
    for (const lvl of LEVELS) {
      const uniqueTypes = new Set(lvl.obstacleTypes);
      if (uniqueTypes.size !== 2) {
        throw new Error(`Level ${lvl.id} must define exactly 2 obstacle types; found ${uniqueTypes.size}`);
      }
      for (const obs of lvl.obstacles) {
        if (!uniqueTypes.has(obs.type)) {
          throw new Error(`Level ${lvl.id} contains undeclared obstacle type "${obs.type}"`);
        }
      }
    }
  }

  // ========================================================================
  // DOM REFERENCES
  // ========================================================================
  const dom = {
    canvas: document.getElementById("game-canvas"),
    stage: document.getElementById("stage"),
    hud: document.getElementById("hud"),
    hudLevel: document.getElementById("hud-level"),
    hudObjective: document.getElementById("hud-objective"),
    hudObstacles: document.getElementById("hud-obstacles"),
    hudAperture: document.getElementById("hud-aperture"),
    hudExposureBar: document.getElementById("hud-exposure-bar"),
    hudLives: document.getElementById("hud-lives"),
    menuProgress: document.getElementById("menu-progress"),
    touchControls: document.getElementById("touch-controls"),
    levelSelectGrid: document.getElementById("level-select-grid"),
    overlays: {
      [GameState.MENU]: document.getElementById("overlay-menu"),
      [GameState.PAUSED]: document.getElementById("overlay-pause"),
      [GameState.LEVEL_COMPLETE]: document.getElementById("overlay-level-complete"),
      [GameState.GAME_OVER]: document.getElementById("overlay-gameover"),
      [GameState.VICTORY]: document.getElementById("overlay-victory"),
    },
    pauseMeta: document.getElementById("pause-meta"),
    completeMeta: document.getElementById("complete-meta"),
    gameoverMeta: document.getElementById("gameover-meta"),
    btnPlay: document.getElementById("btn-play"),
    btnFullscreen: document.getElementById("btn-fullscreen"),
    btnMute: document.getElementById("btn-mute"),
    btnPause: document.getElementById("btn-pause"),
    btnRestart: document.getElementById("btn-restart"),
    btnResume: document.getElementById("btn-resume"),
    btnPauseRestart: document.getElementById("btn-pause-restart"),
    btnMenu: document.getElementById("btn-menu"),
    btnNextLevel: document.getElementById("btn-next-level"),
    btnCompleteReplay: document.getElementById("btn-complete-replay"),
    btnCompleteMenu: document.getElementById("btn-complete-menu"),
    btnRetry: document.getElementById("btn-retry"),
    btnGameoverMenu: document.getElementById("btn-gameover-menu"),
    btnPlayAgain: document.getElementById("btn-play-again"),
    btnVictoryMenu: document.getElementById("btn-victory-menu"),
    btnPulseTouch: document.getElementById("btn-pulse-touch"),
    btnRotLeftTouch: document.getElementById("btn-rot-left-touch"),
    btnRotRightTouch: document.getElementById("btn-rot-right-touch"),
    btnLightTouch: document.getElementById("btn-light-touch"),
  };

  // ========================================================================
  // PROCEDURAL WEB AUDIO SYSTEM (Zero external assets)
  // ========================================================================
  const audio = {
    ctx: null,
    muted: false,
    ambienceGain: null,
    ambienceStarted: false,
  };

  function ensureAudio() {
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audio.ctx = new AC();
    }
    if (audio.ctx.state === "suspended" && !audio.muted && engine.state === GameState.PLAYING) {
      audio.ctx.resume().catch(() => {});
    }
    return audio.ctx;
  }

  function startAmbience() {
    if (audio.ambienceStarted || audio.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start();
    audio.ambienceGain = gain;
    audio.ambienceStarted = true;
  }

  function updateAmbienceState() {
    if (!audio.ambienceGain || !audio.ctx) return;
    const active = !audio.muted && engine.state === GameState.PLAYING;
    audio.ambienceGain.gain.setTargetAtTime(active ? 0.035 : 0.0, audio.ctx.currentTime, 0.08);
  }

  function playTone(freq, duration = 0.12, type = "sine", vol = 0.08, endFreq = null) {
    if (audio.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    const now = ctx.currentTime;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const sfx = {
    jump: () => playTone(260, 0.11, "triangle", 0.07, 460),
    collect: () => playTone(580, 0.14, "sine", 0.08, 880),
    seal: () => playTone(440, 0.22, "triangle", 0.09, 660),
    hurt: () => playTone(180, 0.24, "sawtooth", 0.08, 85),
    capture: () => {
      playTone(523.25, 0.16, "sine", 0.09);
      window.setTimeout(() => playTone(659.25, 0.18, "sine", 0.09), 90);
      window.setTimeout(() => playTone(783.99, 0.28, "sine", 0.1), 180);
    },
    victory: () => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        window.setTimeout(() => playTone(f, 0.26, "triangle", 0.09), i * 110);
      });
    },
  };

  // ========================================================================
  // GAME ENGINE STATE
  // ========================================================================
  const engine = {
    ctx: null,
    state: GameState.BOOT,
    selectedLevelIndex: 0,
    levelIndex: 0,
    level: null,
    lives: 3,
    deathsThisRun: 0,
    progress: loadProgress(),
    elapsed: 0,
    lastTimestamp: 0,
    rafId: null,
    isTouchDevice: false,
    renderScale: 1,
    invulnTimer: 0,
    pulseTimer: 0,
    pulseCooldown: 0,
    introTimer: 0,
    accumulator: 0,
    toasts: [],
    aperture: {
      angle: 0,
      targetAngle: Math.PI / 4,
      irisOpen: 0.25,
      exposure: 0,
      aligned: false,
      capturing: false,
      captured: false,
    },
    player: {
      x: 86,
      y: 470,
      vx: 0,
      vy: 0,
      r: 14,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
    },
    shadowHistory: [],
    shadow: { x: 86, y: 470, active: false },
    checkpoints: [],
    respawnPoint: { x: 86, y: 470 },
    platforms: [],
    cores: [],
    seals: [],
    obstacles: [],
    particles: [],
    input: {
      up: false,
      down: false,
      left: false,
      right: false,
      rotateLeft: false,
      rotateRight: false,
      capture: false,
      pointerActive: false,
      pointerX: 0,
      pointerY: 0,
    },
  };

  // ========================================================================
  // INITIALIZATION & RESPONSIVE CANVAS SCALING
  // ========================================================================
  function resizeCanvas() {
    const stageRect = dom.stage.getBoundingClientRect();
    const availW = Math.max(240, stageRect.width - 12);
    const availH = Math.max(160, stageRect.height - 12);

    const targetAspect = WORLD_WIDTH / WORLD_HEIGHT;
    let cssW = availW;
    let cssH = cssW / targetAspect;

    if (cssH > availH) {
      cssH = availH;
      cssW = cssH * targetAspect;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    dom.canvas.style.width = `${Math.floor(cssW)}px`;
    dom.canvas.style.height = `${Math.floor(cssH)}px`;
    dom.canvas.width = Math.floor(cssW * dpr);
    dom.canvas.height = Math.floor(cssH * dpr);

    engine.renderScale = (cssW * dpr) / WORLD_WIDTH;
  }

  function isLevelUnlocked(levelIndex) {
    if (levelIndex === 0) return true;
    const prevLevelId = LEVELS[levelIndex - 1].id;
    return engine.progress.completedLevels.includes(prevLevelId);
  }

  function buildLevelSelector() {
    dom.levelSelectGrid.innerHTML = "";
    // Ensure selected level is never a locked level
    if (!isLevelUnlocked(engine.selectedLevelIndex)) {
      engine.selectedLevelIndex = 0;
    }
    LEVELS.forEach((lvl, idx) => {
      const btn = document.createElement("button");
      const done = engine.progress.completedLevels.includes(lvl.id);
      const unlocked = isLevelUnlocked(idx);
      btn.type = "button";
      btn.disabled = !unlocked;
      btn.className = "level-chip" + (idx === engine.selectedLevelIndex ? " active" : "");
      btn.innerHTML = `L${lvl.id}${done ? " ✓" : unlocked ? "" : " 🔒"}<span>${lvl.name.split(" ")[0]}</span>`;
      btn.title = unlocked
        ? `${lvl.name} — ${lvl.objective.label}${done ? " (Completed)" : ""}`
        : `Complete Level ${lvl.id - 1} to unlock`;
      btn.addEventListener("click", () => {
        if (!unlocked) return;
        engine.selectedLevelIndex = idx;
        Array.from(dom.levelSelectGrid.children).forEach((el, i) => {
          el.classList.toggle("active", i === idx);
        });
      });
      dom.levelSelectGrid.appendChild(btn);
    });
    if (dom.menuProgress) {
      const done = engine.progress.completedLevels.length;
      const ach = engine.progress.achievements.length;
      const caps = engine.progress.stats.totalCaptures;
      dom.menuProgress.textContent = `${done} / ${LEVELS.length} Chambers Cleared • ${ach} Achievements • ${caps} Captures`;
    }
  }

  function setState(nextState) {
    engine.state = nextState;

    Object.entries(dom.overlays).forEach(([key, el]) => {
      if (el) el.classList.toggle("hidden", key !== nextState);
    });

    const showHud = nextState === GameState.PLAYING || nextState === GameState.PAUSED;
    dom.hud.classList.toggle("hidden", !showHud);

    const showTouch = engine.isTouchDevice && nextState === GameState.PLAYING;
    dom.touchControls.classList.toggle("hidden", !showTouch);
    dom.touchControls.classList.toggle("active-touch", showTouch);

    if (nextState === GameState.PAUSED && engine.level) {
      dom.pauseMeta.textContent = `Level ${engine.level.id}: ${engine.level.name} — ${engine.level.objective.label}`;
    } else if (nextState === GameState.LEVEL_COMPLETE && engine.level) {
      dom.completeMeta.textContent = `${engine.level.name} cleared. Preparing next glacial chamber.`;
    } else if (nextState === GameState.GAME_OVER && engine.level) {
      dom.gameoverMeta.textContent = `Probe lost in Level ${engine.level.id}: ${engine.level.name}.`;
    }

    updateHud();
    updateAmbienceState();
  }

  function loadLevel(index, resetLives = false) {
    const safeIdx = Math.max(0, Math.min(LEVELS.length - 1, index));
    engine.levelIndex = safeIdx;
    engine.level = LEVELS[safeIdx];
    engine.elapsed = 0;
    engine.invulnTimer = 0.6;
    engine.pulseTimer = 0;
    engine.pulseCooldown = 0;
    engine.introTimer = 2.4;
    engine.toasts = [];
    if (resetLives) engine.lives = 3;
    engine.deathsThisRun = 0;

    engine.accumulator = 0;
    engine.aperture = {
      angle: 0,
      targetAngle: ((safeIdx * 0.65) % (Math.PI * 2)),
      irisOpen: 0.25,
      exposure: 0,
      aligned: false,
      capturing: false,
      captured: false,
    };
    engine.player = {
      x: engine.level.spawn.x,
      y: engine.level.spawn.y,
      vx: 0,
      vy: 0,
      r: 14,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
    };
    engine.shadowHistory = [];
    engine.shadow = { x: engine.level.spawn.x, y: engine.level.spawn.y, active: false };
    engine.respawnPoint = { x: engine.level.spawn.x, y: engine.level.spawn.y };
    engine.checkpoints = (engine.level.checkpoints || []).map((cp) => ({
      x: cp.x,
      y: cp.y,
      active: false,
    }));

    engine.platforms = (engine.level.platforms || []).map((pf) => ({ ...pf, baseX: pf.x }));

    engine.cores = engine.level.cores.map((c) => ({ x: c.x, y: c.y, r: 11, collected: false }));
    engine.seals = engine.level.seals.map((s) => ({ x: s.x, y: s.y, r: 16, active: false }));
    engine.obstacles = engine.level.obstacles.map((o) => ({
      ...o,
      baseX: o.x,
      baseY: o.y,
      dropY: o.y,
      cracked: false,
      collapseTimer: 0,
      collapsed: false,
      active: false,
      open: false,
      angle: o.phase || 0,
    }));

    engine.particles = Array.from({ length: 42 }, (_, idx) => {
      const near = idx % 3 === 0;
      return {
        x: Math.random() * WORLD_WIDTH,
        y: Math.random() * WORLD_HEIGHT,
        vx: near ? -18 - Math.random() * 14 : -7 - Math.random() * 8,
        vy: near ? 22 + Math.random() * 18 : 9 + Math.random() * 10,
        r: near ? 1.8 + Math.random() * 1.4 : 0.9 + Math.random() * 1.0,
        a: near ? 0.45 + Math.random() * 0.25 : 0.16 + Math.random() * 0.2,
        phase: Math.random() * Math.PI * 2,
      };
    });

    updateHud();
    updateAmbienceState();
  }

  function updateHud() {
    if (!engine.level) return;
    const collected = engine.cores.filter((c) => c.collected).length;
    const activeSeals = engine.seals.filter((s) => s.active).length;

    dom.hudLevel.textContent = `${engine.level.id} / ${LEVELS.length}`;
    if (engine.seals.length > 0) {
      dom.hudObjective.textContent = `${activeSeals}/${engine.seals.length} Seals • ${collected}/${engine.cores.length} Cores`;
    } else {
      dom.hudObjective.textContent = `${collected} / ${engine.cores.length} Cores`;
    }
    dom.hudObstacles.textContent = engine.level.obstacleTypes
      .map((t) => OBSTACLE_LABELS[t] || t)
      .join(" + ");
    if (dom.hudAperture) {
      const unlocked = engine.cores.every((c) => c.collected) && engine.seals.every((s) => s.active);
      if (!unlocked) {
        dom.hudAperture.textContent = "LOCKED";
      } else if (engine.aperture.captured) {
        dom.hudAperture.textContent = "CAPTURED";
      } else if (engine.aperture.aligned) {
        const pct = Math.round(engine.aperture.exposure * 100);
        dom.hudAperture.textContent = `ALIGNED ${pct}%`;
      } else {
        dom.hudAperture.textContent = "ROTATE Q/E";
      }
    }
    if (dom.hudExposureBar) {
      dom.hudExposureBar.style.width = `${Math.round(engine.aperture.exposure * 100)}%`;
    }
    const maxLives = 3;
    dom.hudLives.textContent =
      "●".repeat(Math.max(0, engine.lives)) + "○".repeat(Math.max(0, maxLives - engine.lives));
  }

  function triggerPulse() {
    if (engine.state !== GameState.PLAYING || engine.pulseCooldown > 0) return;
    engine.pulseTimer = 0.35;
    engine.pulseCooldown = 1.1;
  }

  function addToast(text, color = "#67e8f9", x = engine.player.x, y = engine.player.y - 24) {
    engine.toasts.push({ text, color, x, y, life: 1.5, maxLife: 1.5 });
  }

  function unlockAchievement(id, label) {
    const p = engine.progress;
    if (!p.achievements.includes(id)) {
      p.achievements.push(id);
      addToast(`ACHIEVEMENT: ${label}`, "#fbbf24", WORLD_WIDTH / 2, 120);
      return true;
    }
    return false;
  }

  function recordLevelCompletion(levelId) {
    const p = engine.progress;
    if (!p.completedLevels.includes(levelId)) {
      p.completedLevels.push(levelId);
    }
    p.stats.totalCaptures += 1;
    const prevBest = Number(p.bestTimes[levelId]);
    const runTime = Math.round(engine.elapsed * 10) / 10;
    if (!Number.isFinite(prevBest) || runTime < prevBest) {
      p.bestTimes[levelId] = runTime;
    }
    unlockAchievement("first_capture", "FIRST CAPTURE");
    if (engine.deathsThisRun === 0) {
      unlockAchievement("flawless_chamber", "FLAWLESS CHAMBER");
    }
    if (engine.elapsed < 25) {
      unlockAchievement("speed_runner", "GLACIAL SPRINT");
    }
    if (p.completedLevels.length >= LEVELS.length) {
      unlockAchievement("expedition_complete", "EXPEDITION COMPLETE");
    }
    saveProgress(p);
    buildLevelSelector();
  }

  function damagePlayer() {
    if (engine.invulnTimer > 0) return;
    engine.lives -= 1;
    engine.deathsThisRun += 1;
    engine.progress.stats.totalDeaths += 1;
    const lid = engine.level.id;
    engine.progress.levelRetries[lid] = (Number(engine.progress.levelRetries[lid]) || 0) + 1;
    saveProgress(engine.progress);
    engine.invulnTimer = 1.4;
    sfx.hurt();
    const rp = engine.respawnPoint || engine.level.spawn;
    engine.player.x = rp.x;
    engine.player.y = rp.y - engine.player.r - 2;
    engine.player.vx = 0;
    engine.player.vy = 0;
    // Fair respawn: reset trailing shadow & transient hazard states
    engine.shadowHistory = [];
    engine.shadow = { x: rp.x, y: rp.y - engine.player.r - 2, active: false };
    for (const o of engine.obstacles) {
      if (o.type === "cracking_floe") {
        o.cracked = false;
        o.collapseTimer = 0;
        o.collapsed = false;
      }
    }
    updateHud();
    if (engine.lives <= 0) {
      setState(GameState.GAME_OVER);
    }
  }

  // ========================================================================
  // INPUT HANDLING
  // ========================================================================
  function bindInputs() {
    window.addEventListener("keydown", (e) => {
      const code = e.code;
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
        e.preventDefault();
      }
      if (code === "KeyW" || code === "ArrowUp" || code === "Space") {
        engine.input.up = true;
        engine.player.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
      if (code === "KeyS" || code === "ArrowDown") engine.input.down = true;
      if (code === "KeyA" || code === "ArrowLeft") engine.input.left = true;
      if (code === "KeyD" || code === "ArrowRight") engine.input.right = true;
      if (code === "KeyQ") engine.input.rotateLeft = true;
      if (code === "KeyE") engine.input.rotateRight = true;
      if (code === "ShiftLeft" || code === "ShiftRight") {
        engine.input.capture = true;
        triggerPulse();
      }
      if (code === "KeyP" || code === "Escape") {
        if (engine.state === GameState.PLAYING) setState(GameState.PAUSED);
        else if (engine.state === GameState.PAUSED) setState(GameState.PLAYING);
      }
      if (code === "KeyR" && (engine.state === GameState.PLAYING || engine.state === GameState.PAUSED)) {
        engine.progress.stats.totalRestarts += 1;
        saveProgress(engine.progress);
        loadLevel(engine.levelIndex, false);
        setState(GameState.PLAYING);
      }
    });

    window.addEventListener("keyup", (e) => {
      const code = e.code;
      if (code === "KeyW" || code === "ArrowUp" || code === "Space") engine.input.up = false;
      if (code === "KeyS" || code === "ArrowDown") engine.input.down = false;
      if (code === "KeyA" || code === "ArrowLeft") engine.input.left = false;
      if (code === "KeyD" || code === "ArrowRight") engine.input.right = false;
      if (code === "KeyQ") engine.input.rotateLeft = false;
      if (code === "KeyE") engine.input.rotateRight = false;
      if (code === "ShiftLeft" || code === "ShiftRight") engine.input.capture = false;
    });

    // Touch / pointer drag steering directly on the canvas
    const toWorld = (clientX, clientY) => {
      const rect = dom.canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * WORLD_WIDTH,
        y: ((clientY - rect.top) / rect.height) * WORLD_HEIGHT,
      };
    };

    dom.canvas.addEventListener("pointerdown", (e) => {
      if (engine.state !== GameState.PLAYING) return;
      const pt = toWorld(e.clientX, e.clientY);
      engine.input.pointerActive = true;
      engine.input.pointerX = pt.x;
      engine.input.pointerY = pt.y;
    });

    dom.canvas.addEventListener("pointermove", (e) => {
      if (!engine.input.pointerActive || engine.state !== GameState.PLAYING) return;
      const pt = toWorld(e.clientX, e.clientY);
      engine.input.pointerX = pt.x;
      engine.input.pointerY = pt.y;
    });

    window.addEventListener("pointerup", () => {
      engine.input.pointerActive = false;
    });

    // D-pad buttons for mobile
    document.querySelectorAll(".dpad-btn").forEach((btn) => {
      const dir = btn.dataset.dir;
      const start = (e) => {
        e.preventDefault();
        engine.input[dir] = true;
      };
      const end = (e) => {
        e.preventDefault();
        engine.input[dir] = false;
      };
      btn.addEventListener("pointerdown", start);
      btn.addEventListener("pointerup", end);
      btn.addEventListener("pointerleave", end);
      btn.addEventListener("pointercancel", end);
    });

    dom.btnPulseTouch.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      engine.player.jumpBufferTimer = JUMP_BUFFER_TIME;
    });

    const bindHoldButton = (el, onChange) => {
      if (!el) return;
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onChange(true);
      });
      const release = (e) => {
        e.preventDefault();
        onChange(false);
      };
      el.addEventListener("pointerup", release);
      el.addEventListener("pointerleave", release);
      el.addEventListener("pointercancel", release);
    };
    bindHoldButton(dom.btnRotLeftTouch, (v) => (engine.input.rotateLeft = v));
    bindHoldButton(dom.btnRotRightTouch, (v) => (engine.input.rotateRight = v));
    if (dom.btnLightTouch) {
      dom.btnLightTouch.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        triggerPulse();
      });
    }

    // Clear stuck touch/key inputs on blur or visibility change
    const clearAllInputs = () => {
      engine.input.up = false;
      engine.input.down = false;
      engine.input.left = false;
      engine.input.right = false;
      engine.input.rotateLeft = false;
      engine.input.rotateRight = false;
      engine.input.capture = false;
      engine.input.pointerActive = false;
    };
    window.addEventListener("blur", clearAllInputs);
    window.addEventListener("pointercancel", clearAllInputs);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) clearAllInputs();
    });
  }

  function bindButtons() {
    dom.btnPlay.addEventListener("click", () => {
      startAmbience();
      loadLevel(engine.selectedLevelIndex, true);
      setState(GameState.PLAYING);
    });
    if (dom.btnFullscreen) {
      dom.btnFullscreen.addEventListener("click", () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
      });
    }
    if (dom.btnMute) {
      dom.btnMute.addEventListener("click", () => {
        audio.muted = !audio.muted;
        dom.btnMute.textContent = audio.muted ? "✕" : "♪";
        updateAmbienceState();
      });
    }
    dom.btnPause.addEventListener("click", () => {
      if (engine.state === GameState.PLAYING) setState(GameState.PAUSED);
    });
    dom.btnRestart.addEventListener("click", () => {
      loadLevel(engine.levelIndex, false);
      setState(GameState.PLAYING);
    });
    dom.btnResume.addEventListener("click", () => setState(GameState.PLAYING));
    dom.btnPauseRestart.addEventListener("click", () => {
      loadLevel(engine.levelIndex, false);
      setState(GameState.PLAYING);
    });
    dom.btnMenu.addEventListener("click", () => setState(GameState.MENU));
    dom.btnNextLevel.addEventListener("click", () => {
      if (engine.levelIndex + 1 < LEVELS.length) {
        loadLevel(engine.levelIndex + 1, false);
        setState(GameState.PLAYING);
      } else {
        setState(GameState.VICTORY);
      }
    });
    dom.btnCompleteReplay.addEventListener("click", () => {
      loadLevel(engine.levelIndex, false);
      setState(GameState.PLAYING);
    });
    dom.btnCompleteMenu.addEventListener("click", () => setState(GameState.MENU));
    dom.btnRetry.addEventListener("click", () => {
      loadLevel(engine.levelIndex, true);
      setState(GameState.PLAYING);
    });
    dom.btnGameoverMenu.addEventListener("click", () => setState(GameState.MENU));
    dom.btnPlayAgain.addEventListener("click", () => {
      // Restart entire game from Level 1 with fresh lock progression
      engine.progress.completedLevels = [];
      engine.selectedLevelIndex = 0;
      saveProgress(engine.progress);
      buildLevelSelector();
      loadLevel(0, true);
      setState(GameState.PLAYING);
    });
    dom.btnVictoryMenu.addEventListener("click", () => setState(GameState.MENU));
  }

  // ========================================================================
  // SIMULATION UPDATE
  // ========================================================================
  function circleRectOverlap(cx, cy, cr, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(cx, rx + rw));
    const ny = Math.max(ry, Math.min(cy, ry + rh));
    const dx = cx - nx;
    const dy = cy - ny;
    return dx * dx + dy * dy < cr * cr;
  }

  function resolveCircleRect(p, rx, ry, rw, rh) {
    const nx = Math.max(rx, Math.min(p.x, rx + rw));
    const ny = Math.max(ry, Math.min(p.y, ry + rh));
    const dx = p.x - nx;
    const dy = p.y - ny;
    const distSq = dx * dx + dy * dy;
    if (distSq < p.r * p.r) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = p.r - dist;
      p.x += (dx / dist) * overlap;
      p.y += (dy / dist) * overlap;
    }
  }

  function update(dt) {
    if (engine.state !== GameState.PLAYING || !engine.level) return;

    engine.elapsed += dt;
    if (engine.invulnTimer > 0) engine.invulnTimer = Math.max(0, engine.invulnTimer - dt);
    if (engine.pulseTimer > 0) engine.pulseTimer = Math.max(0, engine.pulseTimer - dt);
    if (engine.pulseCooldown > 0) engine.pulseCooldown = Math.max(0, engine.pulseCooldown - dt);
    if (engine.introTimer > 0) engine.introTimer = Math.max(0, engine.introTimer - dt);

    // Floating celebration toasts
    for (let i = engine.toasts.length - 1; i >= 0; i--) {
      const t = engine.toasts[i];
      t.y -= 28 * dt;
      t.life -= dt;
      if (t.life <= 0) engine.toasts.splice(i, 1);
    }

    // Ambient dual-layer snowfall particles with gentle sway
    for (const pt of engine.particles) {
      pt.x += (pt.vx + Math.sin(engine.elapsed * 1.1 + pt.phase) * 8) * dt;
      pt.y += pt.vy * dt;
      if (pt.x < -8) pt.x = WORLD_WIDTH + 8;
      if (pt.x > WORLD_WIDTH + 8) pt.x = -8;
      if (pt.y > WORLD_HEIGHT + 8) {
        pt.y = -8;
        pt.x = Math.random() * WORLD_WIDTH;
      }
    }

    // Horizontal input direction
    let ix = 0;
    if (engine.input.left) ix -= 1;
    if (engine.input.right) ix += 1;

    if (ix === 0 && engine.input.pointerActive) {
      const dx = engine.input.pointerX - engine.player.x;
      const dy = engine.input.pointerY - engine.player.y;
      if (Math.abs(dx) > 16) {
        ix = Math.max(-1, Math.min(1, dx / 48));
      }
      if (dy < -42 && engine.player.jumpBufferTimer <= 0) {
        engine.player.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    }

    // Detect if player is on a slip_patch
    const onIce = engine.obstacles.some(
      (o) =>
        o.type === "slip_patch" &&
        circleRectOverlap(engine.player.x, engine.player.y + 4, engine.player.r, o.x, o.y, o.w, o.h)
    );

    const accel = onIce ? 560 : 1450;
    const drag = onIce ? 0.96 : engine.player.grounded ? 0.8 : 0.92;
    const maxSpeed = onIce ? 320 : 250;

    engine.player.vx = (engine.player.vx + ix * accel * dt) * Math.pow(drag, dt * 60);
    if (Math.abs(engine.player.vx) > maxSpeed) {
      engine.player.vx = Math.sign(engine.player.vx) * maxSpeed;
    }

    // Coyote time & jump buffer
    if (engine.player.grounded) {
      engine.player.coyoteTimer = COYOTE_TIME;
    } else {
      engine.player.coyoteTimer = Math.max(0, engine.player.coyoteTimer - dt);
    }
    if (engine.player.jumpBufferTimer > 0) {
      engine.player.jumpBufferTimer = Math.max(0, engine.player.jumpBufferTimer - dt);
    }

    if (engine.player.jumpBufferTimer > 0 && engine.player.coyoteTimer > 0) {
      engine.player.vy = JUMP_VELOCITY;
      engine.player.grounded = false;
      engine.player.coyoteTimer = 0;
      engine.player.jumpBufferTimer = 0;
      sfx.jump();
    }

    // Gravity & optional fast-fall
    const gravityScale = engine.input.down && !engine.player.grounded ? 1.65 : 1.0;
    engine.player.vy += GRAVITY * gravityScale * dt;
    if (engine.player.vy > 720) engine.player.vy = 720;

    // Update obstacles and apply interactions
    for (const o of engine.obstacles) {
      switch (o.type) {
        case "ice_wall":
          resolveCircleRect(engine.player, o.x, o.y, o.w, o.h);
          break;
        case "wind_gust":
          if (circleRectOverlap(engine.player.x, engine.player.y, engine.player.r, o.x, o.y, o.w, o.h)) {
            engine.player.vx += o.fx * dt * 2.4;
            engine.player.vy += o.fy * dt * 2.4;
          }
          break;
        case "falling_icicle": {
          const cycle = (engine.elapsed + o.phase) % o.interval;
          o.dropY = o.baseY + Math.min(WORLD_HEIGHT - 80, cycle * o.speed * 1.4);
          if (Math.hypot(engine.player.x - o.x, engine.player.y - o.dropY) < engine.player.r + o.r * 0.8) {
            damagePlayer();
          }
          break;
        }
        case "snow_cornice":
          o.x = o.baseX + Math.sin(engine.elapsed * o.speed + o.phase) * o.range;
          if (circleRectOverlap(engine.player.x, engine.player.y, engine.player.r, o.x, o.y, o.w, o.h)) {
            damagePlayer();
          }
          break;
        case "moving_glacier":
          o.y = o.baseY + Math.sin(engine.elapsed * o.speed + o.phase) * o.range;
          resolveCircleRect(engine.player, o.x, o.y, o.w, o.h);
          break;
        case "frost_vent": {
          const t = (engine.elapsed + o.phase) % o.period;
          o.active = t < o.activeDuration;
          if (o.active && circleRectOverlap(engine.player.x, engine.player.y, engine.player.r, o.x, o.y, o.w, o.h)) {
            damagePlayer();
          }
          break;
        }
        case "rotating_ice_gate": {
          o.angle = engine.elapsed * o.speed + (o.phase || 0);
          const bx = o.x + Math.cos(o.angle) * o.beamLength;
          const by = o.y + Math.sin(o.angle) * o.beamLength;
          const segDx = bx - o.x;
          const segDy = by - o.y;
          const t = Math.max(
            0,
            Math.min(1, ((engine.player.x - o.x) * segDx + (engine.player.y - o.y) * segDy) / (segDx * segDx + segDy * segDy))
          );
          const px = o.x + t * segDx;
          const py = o.y + t * segDy;
          if (Math.hypot(engine.player.x - px, engine.player.y - py) < engine.player.r + 6) {
            damagePlayer();
          }
          break;
        }
        case "crystal_barrier": {
          o.angle = engine.elapsed * o.speed + (o.phase || 0);
          const bx = o.x + Math.cos(o.angle) * o.beamLength;
          const by = o.y + Math.sin(o.angle) * o.beamLength;
          const segDx = bx - o.x;
          const segDy = by - o.y;
          const t = Math.max(
            0,
            Math.min(1, ((engine.player.x - o.x) * segDx + (engine.player.y - o.y) * segDy) / (segDx * segDx + segDy * segDy))
          );
          const px = o.x + t * segDx;
          const py = o.y + t * segDy;
          if (Math.hypot(engine.player.x - px, engine.player.y - py) < engine.player.r + 5) {
            damagePlayer();
          }
          break;
        }
        case "cryo_prism": {
          o.angle = engine.elapsed * o.speed + (o.phase || 0);
          const bx = o.x + Math.cos(o.angle) * o.beamLength;
          const by = o.y + Math.sin(o.angle) * o.beamLength;
          const segDx = bx - o.x;
          const segDy = by - o.y;
          const t = Math.max(
            0,
            Math.min(1, ((engine.player.x - o.x) * segDx + (engine.player.y - o.y) * segDy) / (segDx * segDx + segDy * segDy))
          );
          const px = o.x + t * segDx;
          const py = o.y + t * segDy;
          if (Math.hypot(engine.player.x - px, engine.player.y - py) < engine.player.r + 4) {
            damagePlayer();
          }
          break;
        }
        case "cracking_floe":
          if (!o.collapsed) {
            if (circleRectOverlap(engine.player.x, engine.player.y, engine.player.r, o.x, o.y, o.w, o.h)) {
              o.cracked = true;
              o.collapseTimer += dt;
              if (o.collapseTimer > 0.75) o.collapsed = true;
            }
          } else if (circleRectOverlap(engine.player.x, engine.player.y, engine.player.r * 0.6, o.x, o.y, o.w, o.h)) {
            damagePlayer();
          }
          break;
        case "vortex_well": {
          const dx = o.x - engine.player.x;
          const dy = o.y - engine.player.y;
          const dist = Math.hypot(dx, dy);
          if (dist < o.r && dist > 1) {
            const strength = (1 - dist / o.r) * o.pull;
            engine.player.vx += (dx / dist) * strength * dt * 2.2;
            engine.player.vy += (dy / dist) * strength * dt * 2.2;
          }
          if (dist < 18) damagePlayer();
          break;
        }
        case "shifting_gate": {
          const t = ((engine.elapsed + o.phase) % o.period) / o.period;
          o.open = t < o.openRatio;
          if (!o.open) resolveCircleRect(engine.player, o.x, o.y, o.w, o.h);
          break;
        }
      }
    }

    // Integrate position with separate platform collision & ground detection
    const prevY = engine.player.y;
    engine.player.grounded = false;

    engine.player.x += engine.player.vx * dt;
    const padX = 24;
    if (engine.player.x < padX) {
      engine.player.x = padX;
      engine.player.vx = 0;
    } else if (engine.player.x > WORLD_WIDTH - padX) {
      engine.player.x = WORLD_WIDTH - padX;
      engine.player.vx = 0;
    }

    // Solid obstacle horizontal collision
    for (const o of engine.obstacles) {
      if (o.type === "ice_wall" || o.type === "moving_glacier" || (o.type === "shifting_gate" && !o.open)) {
        resolveCircleRect(engine.player, o.x, o.y, o.w, o.h);
      }
    }

    engine.player.y += engine.player.vy * dt;

    // Ceiling boundary
    if (engine.player.y - engine.player.r < 12) {
      engine.player.y = 12 + engine.player.r;
      if (engine.player.vy < 0) engine.player.vy = 0;
    }

    // One-way solid ice platforms (including moving platforms)
    for (const pf of engine.platforms) {
      if (pf.range) {
        pf.x = pf.baseX + Math.sin(engine.elapsed * (pf.speed || 1) + (pf.phase || 0)) * pf.range;
      }
      const withinX = engine.player.x + engine.player.r * 0.7 > pf.x && engine.player.x - engine.player.r * 0.7 < pf.x + pf.w;
      const wasAbove = prevY + engine.player.r <= pf.y + 6;
      const isBelowTop = engine.player.y + engine.player.r >= pf.y;
      if (withinX && engine.player.vy >= 0 && wasAbove && isBelowTop) {
        engine.player.y = pf.y - engine.player.r;
        engine.player.vy = 0;
        engine.player.grounded = true;
      }
    }

    // Floor ground boundary
    if (engine.player.y + engine.player.r >= FLOOR_Y) {
      engine.player.y = FLOOR_Y - engine.player.r;
      engine.player.vy = 0;
      engine.player.grounded = true;
    }

    // Re-check walls after vertical integration
    for (const o of engine.obstacles) {
      if (o.type === "ice_wall" || o.type === "moving_glacier" || (o.type === "shifting_gate" && !o.open)) {
        resolveCircleRect(engine.player, o.x, o.y, o.w, o.h);
      }
    }

    // Exact 3-second trailing shadow (recorded player positions, pauses/resets cleanly)
    engine.shadowHistory.push({ t: engine.elapsed, x: engine.player.x, y: engine.player.y });
    const targetTime = engine.elapsed - SHADOW_DELAY;
    let sample = null;
    while (engine.shadowHistory.length > 0 && engine.shadowHistory[0].t <= targetTime) {
      sample = engine.shadowHistory.shift();
    }
    if (sample) {
      engine.shadow.x = sample.x;
      engine.shadow.y = sample.y;
      engine.shadow.active = true;
    }
    if (engine.shadow.active && engine.invulnTimer <= 0) {
      const sDist = Math.hypot(engine.player.x - engine.shadow.x, engine.player.y - engine.shadow.y);
      if (sDist < engine.player.r + SHADOW_RADIUS - 3) {
        damagePlayer();
      }
    }

    // Check Crevasse Gaps (level 1 obstacle type 1)
    for (const o of engine.obstacles) {
      if (o.type === "crevasse_gap") {
        if (
          engine.player.x > o.x + 8 &&
          engine.player.x < o.x + o.w - 8 &&
          engine.player.y + engine.player.r >= FLOOR_Y - 2
        ) {
          damagePlayer();
        }
      }
    }

    // Activate Checkpoints for fair mid-level respawn
    for (const cp of engine.checkpoints) {
      if (!cp.active && Math.hypot(engine.player.x - cp.x, engine.player.y - (cp.y - 18)) < 28) {
        cp.active = true;
        engine.respawnPoint = { x: cp.x, y: cp.y };
        addToast("CHECKPOINT", "#34d399", cp.x, cp.y - 36);
      }
    }

    // Collect Cryo-Cores
    let hudDirty = false;
    for (const c of engine.cores) {
      if (!c.collected && Math.hypot(engine.player.x - c.x, engine.player.y - c.y) < engine.player.r + c.r) {
        c.collected = true;
        sfx.collect();
        addToast("+1 CORE", "#67e8f9", c.x, c.y - 14);
        hudDirty = true;
      }
    }

    // Activate Thermal Seals
    for (const s of engine.seals) {
      if (!s.active && Math.hypot(engine.player.x - s.x, engine.player.y - s.y) < engine.player.r + s.r) {
        s.active = true;
        sfx.seal();
        addToast("SEAL ACTIVE", "#fbbf24", s.x, s.y - 20);
        hudDirty = true;
      }
    }

    // Check Aperture mechanics: rotation, alignment, exposure timing & silhouette capture
    const allCores = engine.cores.every((c) => c.collected);
    const allSeals = engine.seals.every((s) => s.active);
    const unlocked = allCores && allSeals;
    const apState = engine.aperture;
    const ap = engine.level.aperture;

    // Interactive aperture rotation (Q / E keys)
    const rotSpeed = 1.9;
    if (engine.input.rotateLeft) apState.angle -= rotSpeed * dt;
    if (engine.input.rotateRight) apState.angle += rotSpeed * dt;
    apState.angle = ((apState.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

    // Smooth iris shutter opening based on unlock state
    const targetIris = unlocked ? (apState.aligned ? 0.92 : 0.62) : 0.22;
    apState.irisOpen += (targetIris - apState.irisOpen) * Math.min(1, dt * 6);

    // Angular alignment detection (within ±0.35 rad tolerance)
    let angleDiff = Math.abs(apState.angle - apState.targetAngle);
    if (angleDiff > Math.PI) angleDiff = Math.PI * 2 - angleDiff;
    apState.aligned = unlocked && angleDiff < 0.35;

    const distToAp = Math.hypot(engine.player.x - ap.x, engine.player.y - ap.y);
    const inRange = distToAp < engine.player.r + ap.r + 18;

    // Exposure builds ONLY when unlocked, aligned, and in capture range
    if (unlocked && apState.aligned && inRange) {
      apState.capturing = true;
      apState.exposure = Math.min(1, apState.exposure + dt * 0.85);
      hudDirty = true;
    } else {
      apState.capturing = false;
      if (apState.exposure > 0) {
        apState.exposure = Math.max(0, apState.exposure - dt * 0.6);
        hudDirty = true;
      }
    }

    // Accurate silhouette capture occurs ONLY when both alignment and exposure are satisfied
    if (unlocked && apState.aligned && apState.exposure >= 1 && !apState.captured) {
      apState.captured = true;
      recordLevelCompletion(engine.level.id);
      updateHud();
      if (engine.levelIndex + 1 >= LEVELS.length) {
        sfx.victory();
        setState(GameState.VICTORY);
      } else {
        sfx.capture();
        setState(GameState.LEVEL_COMPLETE);
      }
    }

    if (hudDirty) updateHud();
  }

  // ========================================================================
  // RENDERING
  // ========================================================================
  function render() {
    const ctx = engine.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.scale(engine.renderScale, engine.renderScale);

    const lvl = engine.level || LEVELS[0];

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    bg.addColorStop(0, lvl.palette.top);
    bg.addColorStop(0.55, "#08243e");
    bg.addColorStop(1, lvl.palette.bottom);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    // Atmospheric aurora borealis ribbons
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const yBase = 88 + i * 44;
      const grad = ctx.createLinearGradient(0, yBase - 40, 0, yBase + 60);
      grad.addColorStop(0, "rgba(34, 211, 238, 0)");
      grad.addColorStop(0.5, i === 0 ? `${lvl.palette.accent}18` : "rgba(56, 189, 248, 0.06)");
      grad.addColorStop(1, "rgba(34, 211, 238, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, yBase + 55);
      for (let x = 0; x <= WORLD_WIDTH; x += 60) {
        const wave = Math.sin(x * 0.008 + engine.elapsed * (0.4 + i * 0.15) + i * 2) * 22;
        ctx.lineTo(x, yBase + wave);
      }
      ctx.lineTo(WORLD_WIDTH, yBase + 65);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Soft overhead glacial light shaft
    ctx.save();
    const shaft = ctx.createRadialGradient(WORLD_WIDTH * 0.52, -40, 40, WORLD_WIDTH * 0.52, 160, 460);
    shaft.addColorStop(0, "rgba(186, 230, 253, 0.11)");
    shaft.addColorStop(1, "rgba(186, 230, 253, 0)");
    ctx.fillStyle = shaft;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.restore();

    // Layered glacier mountain silhouettes with subtle parallax
    const parallax = (engine.player.x / WORLD_WIDTH - 0.5) * 18;
    const drawRidge = (peaks, baseY, color, factor) => {
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-40, FLOOR_Y);
      for (let i = 0; i < peaks.length; i++) {
        ctx.lineTo(peaks[i][0] - parallax * factor, baseY - peaks[i][1]);
      }
      ctx.lineTo(WORLD_WIDTH + 40, FLOOR_Y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawRidge(
      [
        [0, 120],
        [110, 195],
        [230, 130],
        [360, 240],
        [500, 155],
        [640, 260],
        [790, 165],
        [960, 215],
      ],
      FLOOR_Y,
      "rgba(15, 48, 82, 0.45)",
      0.35
    );
    drawRidge(
      [
        [0, 80],
        [140, 145],
        [280, 92],
        [430, 168],
        [570, 98],
        [710, 154],
        [860, 88],
        [980, 122],
      ],
      FLOOR_Y,
      "rgba(10, 35, 62, 0.65)",
      0.7
    );

    // Subtle crystalline grid
    ctx.strokeStyle = "rgba(125, 211, 252, 0.045)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD_WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, WORLD_HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD_HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_WIDTH, y);
      ctx.stroke();
    }

    // Arena frame
    ctx.strokeStyle = "rgba(103, 232, 249, 0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, WORLD_WIDTH - 20, WORLD_HEIGHT - 20);

    // Snow particles
    for (const pt of engine.particles) {
      ctx.fillStyle = `rgba(224, 242, 254, ${pt.a})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Solid frozen ground floor with snow crust and ice detail
    const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, WORLD_HEIGHT);
    floorGrad.addColorStop(0, "#103b60");
    floorGrad.addColorStop(1, "#051324");
    ctx.fillStyle = floorGrad;
    ctx.fillRect(10, FLOOR_Y, WORLD_WIDTH - 20, WORLD_HEIGHT - FLOOR_Y - 10);
    // Crisp snow cap along ground surface
    ctx.fillStyle = "rgba(224, 242, 254, 0.72)";
    ctx.fillRect(10, FLOOR_Y, WORLD_WIDTH - 20, 4);
    ctx.strokeStyle = "rgba(103, 232, 249, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, FLOOR_Y + 4);
    ctx.lineTo(WORLD_WIDTH - 10, FLOOR_Y + 4);
    ctx.stroke();

    // Snowy Ice Platforms with soft drop shadows and hanging icicle trim
    for (const pf of engine.platforms) {
      ctx.save();
      // Drop shadow beneath platform
      ctx.fillStyle = "rgba(2, 8, 18, 0.42)";
      ctx.fillRect(pf.x + 3, pf.y + 6, pf.w, pf.h);

      // Translucent glacial body
      const pfGrad = ctx.createLinearGradient(pf.x, pf.y, pf.x, pf.y + pf.h);
      pfGrad.addColorStop(0, "rgba(125, 211, 252, 0.38)");
      pfGrad.addColorStop(1, "rgba(14, 116, 144, 0.34)");
      ctx.fillStyle = pfGrad;
      ctx.fillRect(pf.x, pf.y, pf.w, pf.h);

      // Crisp snow cap on top edge + diagonal crystal sheen
      ctx.fillStyle = "rgba(240, 249, 255, 0.85)";
      ctx.fillRect(pf.x, pf.y, pf.w, 4);
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.beginPath();
      ctx.moveTo(pf.x + 12, pf.y + 4);
      ctx.lineTo(pf.x + 28, pf.y + 4);
      ctx.lineTo(pf.x + 18, pf.y + pf.h);
      ctx.lineTo(pf.x + 4, pf.y + pf.h);
      ctx.closePath();
      ctx.fill();

      // Subtle hanging mini-icicles for arctic detail
      ctx.fillStyle = "rgba(186, 230, 253, 0.42)";
      for (let ix = pf.x + 14; ix < pf.x + pf.w - 14; ix += 32) {
        const ih = 5 + ((ix * 7) % 6);
        ctx.beginPath();
        ctx.moveTo(ix - 3, pf.y + pf.h);
        ctx.lineTo(ix + 3, pf.y + pf.h);
        ctx.lineTo(ix, pf.y + pf.h + ih);
        ctx.closePath();
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(186, 230, 253, 0.7)";
      ctx.lineWidth = 1.25;
      ctx.strokeRect(pf.x, pf.y, pf.w, pf.h);
      ctx.restore();
    }

    // Obstacles
    for (const o of engine.obstacles) {
      drawObstacle(ctx, o);
    }

    // Checkpoints (glowing beacon pillars)
    for (const cp of engine.checkpoints) {
      ctx.save();
      ctx.strokeStyle = cp.active ? "#34d399" : "rgba(148, 163, 184, 0.6)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y);
      ctx.lineTo(cp.x, cp.y - 28);
      ctx.stroke();
      ctx.fillStyle = cp.active ? "#34d399" : "rgba(251, 191, 36, 0.7)";
      ctx.beginPath();
      ctx.moveTo(cp.x, cp.y - 28);
      ctx.lineTo(cp.x + 12, cp.y - 22);
      ctx.lineTo(cp.x, cp.y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Thermal Seals
    for (const s of engine.seals) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = s.active ? "rgba(52, 211, 153, 0.28)" : "rgba(251, 191, 36, 0.14)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = s.active ? "#34d399" : "#fbbf24";
      ctx.stroke();
      ctx.restore();
    }

    // Cryo-Cores
    for (const c of engine.cores) {
      if (c.collected) continue;
      const bob = Math.sin(engine.elapsed * 3.2 + c.x) * 3;
      ctx.save();
      ctx.translate(c.x, c.y + bob);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = "#67e8f9";
      ctx.shadowColor = "#22d3ee";
      ctx.shadowBlur = 14;
      ctx.fillRect(-c.r * 0.72, -c.r * 0.72, c.r * 1.44, c.r * 1.44);
      ctx.restore();
    }

    // Interactive Iris Shutter Aperture Exit with rotation, alignment & exposure ring
    const ap = lvl.aperture;
    const apState = engine.aperture;
    const unlocked = engine.cores.every((c) => c.collected) && engine.seals.every((s) => s.active);
    ctx.save();
    ctx.translate(ap.x, ap.y);

    // Outer ambient glow
    const apGlow = ctx.createRadialGradient(0, 0, ap.r * 0.4, 0, 0, ap.r + 22);
    apGlow.addColorStop(0, unlocked ? "rgba(103, 232, 249, 0.35)" : "rgba(148, 163, 184, 0.12)");
    apGlow.addColorStop(1, "rgba(103, 232, 249, 0)");
    ctx.fillStyle = apGlow;
    ctx.beginPath();
    ctx.arc(0, 0, ap.r + 22, 0, Math.PI * 2);
    ctx.fill();

    // Iris shutter blades (6 rotating segments)
    const blades = 6;
    const innerR = ap.r * (0.25 + apState.irisOpen * 0.58);
    ctx.strokeStyle = unlocked ? (apState.aligned ? "#34d399" : "#67e8f9") : "rgba(148, 163, 184, 0.5)";
    ctx.lineWidth = 2;
    for (let i = 0; i < blades; i++) {
      const a = apState.angle + (i * Math.PI * 2) / blades;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
      ctx.lineTo(Math.cos(a + 0.45) * ap.r, Math.sin(a + 0.45) * ap.r);
      ctx.stroke();
    }

    // Target alignment notch (amber) vs player notch (cyan/green)
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ap.r + 6, apState.targetAngle - 0.18, apState.targetAngle + 0.18);
    ctx.stroke();

    ctx.strokeStyle = apState.aligned ? "#34d399" : "#67e8f9";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, ap.r + 11, apState.angle - 0.15, apState.angle + 0.15);
    ctx.stroke();

    // Exposure progress ring
    if (apState.exposure > 0) {
      ctx.strokeStyle = "#34d399";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, ap.r + 16, -Math.PI / 2, -Math.PI / 2 + apState.exposure * Math.PI * 2);
      ctx.stroke();
    }

    // Core label
    ctx.fillStyle = unlocked ? "#e0f2fe" : "#94a3b8";
    ctx.font = "700 9px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      !unlocked ? "LOCKED" : apState.aligned ? `${Math.round(apState.exposure * 100)}%` : "ALIGN",
      0,
      0
    );
    ctx.restore();

    // Player Probe
    const p = engine.player;

    // 3-Second Trailing Shadow (echo trail + dark silhouette)
    if (engine.shadow.active) {
      const s = engine.shadow;
      ctx.save();
      ctx.beginPath();
      ctx.arc(s.x, s.y, SHADOW_RADIUS + 4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(251, 113, 133, 0.16)";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.x, s.y, SHADOW_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
      ctx.strokeStyle = "#fb7185";
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fecdd3";
      ctx.font = "700 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("3s", s.x, s.y);
      ctx.restore();
    }

    ctx.save();
    if (engine.pulseTimer > 0) {
      const pr = p.r + (1 - engine.pulseTimer / 0.35) * 64;
      ctx.beginPath();
      ctx.arc(p.x, p.y, pr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(103, 232, 249, ${engine.pulseTimer * 2})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const blink = engine.invulnTimer > 0 && Math.floor(engine.elapsed * 16) % 2 === 0;
    if (p.grounded) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + p.r + 2, p.r * 0.85, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(103, 232, 249, 0.45)";
      ctx.fill();
    }
    if (!blink) {
      // Smooth squash & stretch based on velocity
      const stretch = p.grounded ? 0 : Math.min(0.18, Math.abs(p.vy) / 2600);
      const scaleX = 1 - stretch * 0.7;
      const scaleY = 1 + stretch;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(scaleX, scaleY);
      ctx.beginPath();
      ctx.arc(0, 0, p.r, 0, Math.PI * 2);
      ctx.fillStyle = "#e0f2fe";
      ctx.shadowColor = lvl.palette.accent;
      ctx.shadowBlur = 16;
      ctx.fill();
      // Directional visor highlight following horizontal movement
      const lookX = Math.max(-3.5, Math.min(3.5, p.vx * 0.015));
      ctx.beginPath();
      ctx.arc(lookX, -1, p.r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = "#0284c7";
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Floating Celebration Toasts
    for (const t of engine.toasts) {
      const alpha = Math.max(0, Math.min(1, t.life / t.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "800 12px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = t.color;
      ctx.shadowColor = "rgba(0, 0, 0, 0.8)";
      ctx.shadowBlur = 6;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    // Level Introduction Banner (fades smoothly after level start)
    if (engine.state === GameState.PLAYING && engine.introTimer > 0) {
      const alpha = Math.min(1, engine.introTimer / 0.8);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = "rgba(4, 13, 24, 0.78)";
      ctx.strokeStyle = "rgba(103, 232, 249, 0.55)";
      ctx.lineWidth = 1.5;
      const bw = 380;
      const bh = 62;
      const bx = (WORLD_WIDTH - bw) / 2;
      const by = 42;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = "#67e8f9";
      ctx.font = "700 11px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`LEVEL ${lvl.id} OF ${LEVELS.length}`, WORLD_WIDTH / 2, by + 20);
      ctx.fillStyle = "#e8f6ff";
      ctx.font = "800 18px Segoe UI, sans-serif";
      ctx.fillText(lvl.name.toUpperCase(), WORLD_WIDTH / 2, by + 40);
      ctx.fillStyle = "#93b7cf";
      ctx.font = "600 10px Segoe UI, sans-serif";
      ctx.fillText(
        lvl.obstacleTypes.map((t) => OBSTACLE_LABELS[t] || t).join("  +  "),
        WORLD_WIDTH / 2,
        by + 54
      );
      ctx.restore();
    }

    ctx.restore();
  }

  function drawObstacle(ctx, o) {
    ctx.save();
    switch (o.type) {
      case "crevasse_gap": {
        const gapGrad = ctx.createLinearGradient(0, o.y, 0, WORLD_HEIGHT);
        gapGrad.addColorStop(0, "#020617");
        gapGrad.addColorStop(1, "#000000");
        ctx.fillStyle = gapGrad;
        ctx.fillRect(o.x, o.y, o.w, o.h + 12);
        ctx.strokeStyle = "#fb7185";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x, o.y + o.h + 10);
        ctx.moveTo(o.x + o.w, o.y);
        ctx.lineTo(o.x + o.w, o.y + o.h + 10);
        ctx.stroke();
        break;
      }
      case "trailing_shadow":
        // Rendered dynamically at the recorded 3-second shadow position
        break;
      case "ice_wall":
        ctx.fillStyle = "rgba(125, 211, 252, 0.25)";
        ctx.strokeStyle = "rgba(186, 230, 253, 0.65)";
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "wind_gust":
        ctx.fillStyle = "rgba(56, 189, 248, 0.1)";
        ctx.strokeStyle = "rgba(103, 232, 249, 0.3)";
        ctx.setLineDash([6, 6]);
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "slip_patch":
        ctx.fillStyle = "rgba(186, 230, 253, 0.16)";
        ctx.strokeStyle = "rgba(224, 242, 254, 0.38)";
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "falling_icicle":
        ctx.fillStyle = "#bae6fd";
        ctx.beginPath();
        ctx.moveTo(o.x - o.r * 0.6, o.dropY - o.r);
        ctx.lineTo(o.x + o.r * 0.6, o.dropY - o.r);
        ctx.lineTo(o.x, o.dropY + o.r * 1.15);
        ctx.closePath();
        ctx.fill();
        break;
      case "snow_cornice":
        ctx.fillStyle = "rgba(224, 242, 254, 0.85)";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(o.x + o.w, o.y);
        ctx.lineTo(o.x + o.w - 10, o.y + o.h);
        ctx.lineTo(o.x + 10, o.y + o.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;
      case "moving_glacier":
        ctx.fillStyle = "rgba(56, 189, 248, 0.32)";
        ctx.strokeStyle = "#7dd3fc";
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "frost_vent":
        ctx.fillStyle = o.active ? "rgba(251, 113, 133, 0.38)" : "rgba(148, 163, 184, 0.15)";
        ctx.strokeStyle = o.active ? "#fb7185" : "rgba(148, 163, 184, 0.4)";
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "rotating_ice_gate": {
        const bx = o.x + Math.cos(o.angle) * o.beamLength;
        const by = o.y + Math.sin(o.angle) * o.beamLength;
        ctx.strokeStyle = "rgba(45, 212, 191, 0.9)";
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = "#ccfbf1";
        ctx.beginPath();
        ctx.arc(o.x, o.y, 11, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "crystal_barrier": {
        const bx = o.x + Math.cos(o.angle) * o.beamLength;
        const by = o.y + Math.sin(o.angle) * o.beamLength;
        ctx.strokeStyle = "rgba(192, 132, 252, 0.9)";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = "#f3e8ff";
        ctx.beginPath();
        ctx.arc(o.x, o.y, 10, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "cryo_prism": {
        const bx = o.x + Math.cos(o.angle) * o.beamLength;
        const by = o.y + Math.sin(o.angle) * o.beamLength;
        ctx.strokeStyle = "rgba(251, 113, 133, 0.85)";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(o.x, o.y);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.fillStyle = "#e0f2fe";
        ctx.beginPath();
        ctx.arc(o.x, o.y, 12, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case "cracking_floe":
        ctx.fillStyle = o.collapsed
          ? "rgba(2, 6, 23, 0.8)"
          : o.cracked
          ? "rgba(251, 191, 36, 0.25)"
          : "rgba(148, 163, 184, 0.22)";
        ctx.strokeStyle = o.collapsed ? "#fb7185" : o.cracked ? "#fbbf24" : "#94a3b8";
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
      case "vortex_well": {
        const grad = ctx.createRadialGradient(o.x, o.y, 8, o.x, o.y, o.r);
        grad.addColorStop(0, "rgba(14, 165, 233, 0.5)");
        grad.addColorStop(1, "rgba(14, 165, 233, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(103, 232, 249, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(o.x, o.y, 18, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case "shifting_gate":
        ctx.fillStyle = o.open ? "rgba(52, 211, 153, 0.12)" : "rgba(56, 189, 248, 0.35)";
        ctx.strokeStyle = o.open ? "rgba(52, 211, 153, 0.4)" : "#7dd3fc";
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
        break;
    }
    ctx.restore();
  }

  // ========================================================================
  // MAIN LOOP
  // ========================================================================
  function loop(timestamp) {
    if (!engine.lastTimestamp) engine.lastTimestamp = timestamp;
    const frameDt = Math.min(MAX_DT, (timestamp - engine.lastTimestamp) / 1000);
    engine.lastTimestamp = timestamp;

    // Fixed-timestep physics accumulator
    engine.accumulator += frameDt;
    while (engine.accumulator >= FIXED_DT) {
      update(FIXED_DT);
      engine.accumulator -= FIXED_DT;
    }

    render();

    engine.rafId = window.requestAnimationFrame(loop);
  }

  function init() {
    validateLevelArchitecture();

    if (!dom.canvas) {
      throw new Error("Game canvas element #game-canvas not found.");
    }
    engine.ctx = dom.canvas.getContext("2d");
    if (!engine.ctx) {
      throw new Error("Could not initialize 2D Canvas context.");
    }

    engine.isTouchDevice =
      "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;

    buildLevelSelector();
    bindInputs();
    bindButtons();
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("orientationchange", () => {
      window.setTimeout(resizeCanvas, 120);
    });

    loadLevel(0, true);
    setState(GameState.MENU);
    engine.rafId = window.requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
