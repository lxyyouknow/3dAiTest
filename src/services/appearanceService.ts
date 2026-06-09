import type { AppearanceSlot } from "../config/gameConfig";

export type PlayerAppearanceRequestState = {
  playerId: string;
  level: number;
  unlockIndex: number;
};

export type AppearanceAsset = {
  slot: AppearanceSlot;
  source: "local-preset" | "remote-ai";
  rarity: "normal" | "rare" | "epic" | "legendary";
  assetUrl: string;
  taskId?: string;
  styleSeed: string;
};

const LOCAL_PRESETS: Record<AppearanceSlot, AppearanceAsset> = {
  weapon: {
    slot: "weapon",
    source: "local-preset",
    rarity: "rare",
    assetUrl: "/game-assets/ai-generated/equipment/weapon-golden-sci-fi-rifle.png",
    styleSeed: "gold-rifle"
  },
  shoes: {
    slot: "shoes",
    source: "local-preset",
    rarity: "rare",
    assetUrl: "/game-assets/placeholders/upgrade-wings.svg",
    styleSeed: "speed-shoes"
  },
  clothes: {
    slot: "clothes",
    source: "local-preset",
    rarity: "epic",
    assetUrl: "/game-assets/ai-generated/equipment/armor-blue-chest-vest.png",
    styleSeed: "blue-armor"
  },
  wings: {
    slot: "wings",
    source: "local-preset",
    rarity: "legendary",
    assetUrl: "/game-assets/ai-generated/equipment/wings-golden-fantasy-pair.png",
    styleSeed: "sun-wing"
  },
  form: {
    slot: "form",
    source: "local-preset",
    rarity: "epic",
    assetUrl: "/game-assets/ai-generated/characters/hero-basic-lowpoly.png",
    styleSeed: "abstract-core"
  }
};

export async function requestRandomAppearance(
  slot: AppearanceSlot,
  playerState: PlayerAppearanceRequestState
): Promise<AppearanceAsset> {
  await fakeNetworkDelay(260);

  if (import.meta.env.VITE_AI_APPEARANCE_ENDPOINT) {
    return requestRemoteAppearance(slot, playerState);
  }

  return LOCAL_PRESETS[slot];
}

async function requestRemoteAppearance(
  slot: AppearanceSlot,
  playerState: PlayerAppearanceRequestState
): Promise<AppearanceAsset> {
  const response = await fetch(import.meta.env.VITE_AI_APPEARANCE_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      playerId: playerState.playerId,
      slot,
      level: playerState.level,
      rarity: "rare",
      styleSeed: `${slot}-${playerState.unlockIndex}`
    })
  });

  if (!response.ok) {
    throw new Error(`Appearance request failed: ${response.status}`);
  }

  return (await response.json()) as AppearanceAsset;
}

function fakeNetworkDelay(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
