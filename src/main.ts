import "./styles.css";
import { Game } from "./game/Game";
import { CFG_TABLE_URLS, GameDataManager } from "./game_data/GameDataManager";

const app = document.querySelector<HTMLDivElement>("#app");

if (!app) {
  throw new Error("Missing #app root");
}

const BOOT_ASSETS = [
  "/game-assets/ai-generated/environment/loading-screen-lowpoly-survival-2026-06-07.png",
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
  "/game-assets/optimized/ui/skill-wing-jump-256.png",
  "/game-assets/optimized/ui/pause-button-256.png",
  "/game-assets/optimized/ui/restart-button-256.png",
  "/game-assets/ai-generated/ui/cropped/hud-ammo-button.png"
];

const BOOT_TOTAL = BOOT_ASSETS.length + CFG_TABLE_URLS.length;

void showBootScreen(app);

async function showBootScreen(root: HTMLDivElement) {
  const boot = document.createElement("main");
  boot.className = "boot-screen";
  boot.innerHTML = `
    <div class="boot-bg" aria-hidden="true"></div>
    <section class="boot-content">
      <div class="boot-title">
        <p class="boot-kicker">SURVIVAL UPGRADE</p>
        <h1>3D 升级割草</h1>
        <p class="boot-copy">击杀怪物，升级武器、战衣和翅膀</p>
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
    let loadedTables = 0;
    const updateProgress = () => {
      const percent = `${Math.round(((loadedImages + loadedTables) / BOOT_TOTAL) * 100)}%`;
      progressText.textContent = percent;
      progressBar.style.width = percent;
    };
    const gameData = new GameDataManager();
    await Promise.all([
      preloadImages(BOOT_ASSETS, (loaded) => {
        loadedImages = loaded;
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
    startButton.textContent = "进入游戏";
    startButton.addEventListener(
      "click",
      () => {
        const game = new Game(root, gameData);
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
