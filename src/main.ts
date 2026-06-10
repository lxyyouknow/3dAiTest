import "./styles.css";
import type * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Game } from "./game/Game";
import { CFG_TABLE_URLS, GameDataManager } from "./game_data/GameDataManager";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing #app root");
}

const BOOT_ASSETS = [
  "/game-assets/ai-generated/environment/loading-corefall-v1.png",
  "/game-assets/ai-generated/characters/hero-basic-lowpoly.png",
  "/game-assets/ai-generated/enemies/monster-small-turquoise.png",
  "/game-assets/ai-generated/enemies/monster-strong-orange.png",
  "/game-assets/ai-generated/enemies/boss-red-demon-crown.png",
  "/game-assets/ai-generated/equipment/weapon-golden-sci-fi-rifle.png",
  "/game-assets/ai-generated/equipment/armor-blue-chest-vest.png",
  "/game-assets/ai-generated/equipment/wings-golden-fantasy-pair.png",
  "/game-assets/ai-generated/environment/grass-lowpoly-tile.png",
  "/game-assets/placeholders/equip-shoes.svg",
  "/game-assets/placeholders/hero-base.svg",
  "/game-assets/placeholders/enemy-small.svg",
  "/game-assets/placeholders/enemy-strong.svg",
  "/game-assets/placeholders/boss.svg",
  "/game-assets/optimized/ui/skills/skill-empty-slot-256.png",
  "/game-assets/optimized/ui/skills/skill-crystal-jump-256.png",
  "/game-assets/optimized/ui/skills/skill-crystal-bomb-256.png",
  "/game-assets/optimized/ui/skills/skill-blink-bomb-256.png",
  "/game-assets/optimized/ui/frames/skill-slot-mint-frame-512.png",
  "/game-assets/optimized/ui/hud-panel.png"
];

const BOOT_MODELS = [
  { key: "tree", url: "/game-assets/models/environment/props/tree.glb" },
  { key: "ground", url: "/game-assets/models/environment/props/ground.glb" },
  { key: "rock", url: "/game-assets/models/environment/props/rock.glb" },
  { key: "bush", url: "/game-assets/models/environment/props/bush.glb" },
  { key: "lamp", url: "/game-assets/models/environment/props/lamp.glb" }
] as const;

const BOOT_AUDIO = [
  "/game-assets/audio/bgm/bgm_normal_loop.wav",
  "/game-assets/audio/bgm/bgm_boss_loop.wav",
  "/game-assets/audio/sfx/system/boss_intro.wav",
  "/game-assets/audio/sfx/system/win.wav",
  "/game-assets/audio/sfx/system/lose.wav",
  "/game-assets/audio/sfx/hero/hero_attack_1.wav",
  "/game-assets/audio/sfx/hero/hero_attack_2.wav",
  "/game-assets/audio/sfx/hero/hero_attack_3.wav",
  "/game-assets/audio/sfx/hero/hero_attack_4.wav",
  "/game-assets/audio/sfx/hero/hero_hit.wav",
  "/game-assets/audio/sfx/hero/hero_death.wav",
  "/game-assets/audio/sfx/monster/monster_hit_small.wav",
  "/game-assets/audio/sfx/monster/monster_hit_heavy.wav",
  "/game-assets/audio/sfx/monster/monster_death_small.wav",
  "/game-assets/audio/sfx/monster/monster_death_heavy.wav",
  "/game-assets/audio/sfx/monster/monster_contact.wav",
  "/game-assets/audio/sfx/boss/boss_attack_fireball.wav",
  "/game-assets/audio/sfx/boss/boss_hit.wav",
  "/game-assets/audio/sfx/boss/boss_death.wav",
  "/game-assets/audio/sfx/skill/skill_jump_cast.wav",
  "/game-assets/audio/sfx/skill/skill_bomb_cast.wav",
  "/game-assets/audio/sfx/skill/skill_bomb_impact.wav",
  "/game-assets/audio/sfx/skill/skill_blink_cast.wav"
] as const;

type BootModelKey = (typeof BOOT_MODELS)[number]["key"];
type PreloadedModels = Partial<Record<BootModelKey, THREE.Object3D>>;

const BOOT_TOTAL = BOOT_ASSETS.length + BOOT_MODELS.length + BOOT_AUDIO.length + CFG_TABLE_URLS.length;

void showBootScreen(app);

async function showBootScreen(root: HTMLDivElement) {
  const boot = document.createElement("main");
  boot.className = "boot-screen";
  boot.innerHTML = `
    <div class="boot-bg" aria-hidden="true"></div>
    <section class="boot-content">
      <div class="boot-title">
        <p class="boot-kicker">EVOLVE. SURVIVE. ASCEND.</p>
        <h1>COREFALL</h1>
      </div>
      <div class="boot-dock">
        <div class="boot-loader" aria-live="polite">
          <div class="boot-loader-top">
            <span>资源加载</span>
            <strong data-progress-text>0%</strong>
          </div>
          <div class="boot-progress"><div data-progress-bar></div></div>
        </div>
        <button class="boot-start" type="button" disabled>加载中...</button>
      </div>
    </section>
  `;
  root.innerHTML = "";
  root.append(boot);

  const progressText = boot.querySelector<HTMLElement>("[data-progress-text]");
  const progressBar = boot.querySelector<HTMLElement>("[data-progress-bar]");
  const startButton = boot.querySelector<HTMLButtonElement>(".boot-start");

  if (!progressText || !progressBar || !startButton) {
    throw new Error("Boot screen markup is incomplete");
  }

  try {
    let loadedImages = 0;
    let loadedModels = 0;
    let loadedAudio = 0;
    let loadedTables = 0;
    const updateProgress = () => {
      const percent = `${Math.round(((loadedImages + loadedModels + loadedAudio + loadedTables) / BOOT_TOTAL) * 100)}%`;
      progressText.textContent = percent;
      progressBar.style.width = percent;
    };
    const gameData = new GameDataManager();
    const [, models] = await Promise.all([
      preloadImages(BOOT_ASSETS, (loaded) => {
        loadedImages = loaded;
        updateProgress();
      }),
      preloadModels(BOOT_MODELS, (loaded) => {
        loadedModels = loaded;
        updateProgress();
      }),
      preloadFiles(BOOT_AUDIO, (loaded) => {
        loadedAudio = loaded;
        updateProgress();
      }),
      gameData.load((progress) => {
        loadedTables = Math.round(progress * CFG_TABLE_URLS.length);
        updateProgress();
      })
    ]);
    progressText.textContent = "100%";
    progressBar.style.width = "100%";
    startButton.disabled = false;
    startButton.textContent = "ENTER";
    startButton.addEventListener(
      "click",
      () => {
        const game = new Game(root, gameData, models);
        game.start();
      },
      { once: true }
    );
  } catch {
    progressText.textContent = "失败";
    startButton.disabled = false;
    startButton.textContent = "重新加载";
    startButton.addEventListener("click", () => window.location.reload(), { once: true });
  }
}

async function preloadImages(urls: string[], onProgress: (loadedCount: number) => void) {
  let loaded = 0;

  await Promise.all(
    urls.map(
      (url) =>
        new Promise<void>((resolve, reject) => {
          const image = new Image();
          image.onload = () => {
            loaded += 1;
            onProgress(loaded);
            resolve();
          };
          image.onerror = () => reject(new Error(`Unable to load ${url}`));
          image.src = url;
        })
    )
  );
}

async function preloadModels(
  models: typeof BOOT_MODELS,
  onProgress: (loadedCount: number) => void
): Promise<PreloadedModels> {
  const loader = new GLTFLoader();
  let loaded = 0;
  const entries = await Promise.all(
    models.map(async (model) => {
      const gltf = await loader.loadAsync(model.url);
      loaded += 1;
      onProgress(loaded);
      return [model.key, gltf.scene] as const;
    })
  );
  return Object.fromEntries(entries) as PreloadedModels;
}

async function preloadFiles(urls: readonly string[], onProgress: (loadedCount: number) => void) {
  let loaded = 0;
  await Promise.all(
    urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Unable to load ${url}`);
      }
      await response.arrayBuffer();
      loaded += 1;
      onProgress(loaded);
    })
  );
}
