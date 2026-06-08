import type * as THREE from "three";

export type EquipmentSlot = "weapon" | "clothes" | "wings";

export type ModelSocketName = "rightHand" | "body" | "back";

export type CharacterAnimationName = "idle" | "run" | "attack" | "hit" | "death";

export type GlbModelConfig = {
  id: string;
  url: string;
  socketMap?: Partial<Record<ModelSocketName, string>>;
  animations?: Partial<Record<CharacterAnimationName, string>>;
};

export type RuntimeCharacterModel = {
  root: THREE.Object3D;
  sockets: Record<ModelSocketName, THREE.Object3D>;
  playAnimation: (name: CharacterAnimationName, fadeSeconds?: number) => void;
};
