import * as THREE from "three";

export function createTextSprite(
  text: string,
  options: {
    fontSize?: number;
    color?: string;
    background?: string;
    width?: number;
    height?: number;
  } = {}
) {
  const width = options.width ?? 192;
  const height = options.height ?? 96;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const maybeContext = canvas.getContext("2d");
  if (!maybeContext) {
    throw new Error("Unable to create label canvas");
  }
  const context = maybeContext;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width / 96, height / 96, 1);

  function setText(nextText: string) {
    context.clearRect(0, 0, width, height);
    context.fillStyle = options.background ?? "rgba(15, 23, 42, 0.78)";
    roundRect(context, 12, 10, width - 24, height - 20, 18);
    context.fill();
    context.strokeStyle = "rgba(255, 255, 255, 0.35)";
    context.lineWidth = 4;
    context.stroke();

    context.fillStyle = options.color ?? "#ffffff";
    context.font = `800 ${options.fontSize ?? 44}px Inter, Arial, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(nextText, width / 2, height / 2 + 2);
    texture.needsUpdate = true;
  }

  setText(text);

  return {
    sprite,
    setText,
    dispose() {
      texture.dispose();
      material.dispose();
    }
  };
}

function roundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}
