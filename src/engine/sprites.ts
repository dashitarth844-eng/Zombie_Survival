export interface SpriteMap {
  soldier: HTMLImageElement | null;
  normal: HTMLImageElement | null;
  runner: HTMLImageElement | null;
  tank: HTMLImageElement | null;
}

const spriteMap: SpriteMap = {
  soldier: null,
  normal: null,
  runner: null,
  tank: null,
};

let loadingStarted = false;

function loadImage(src: string, onLoad: (img: HTMLImageElement) => void) {
  const img = new Image();
  img.onload = () => onLoad(img);
  img.onerror = () => {
    // Graceful fallback to vector rendering (matching Python fallback)
  };
  img.src = src;
}

export function ensureSpritesLoaded(): SpriteMap {
  if (!loadingStarted) {
    loadingStarted = true;
    loadImage('/assets/characters/soldier.png', (img) => {
      spriteMap.soldier = img;
    });
    loadImage('/assets/zombies/normal.png', (img) => {
      spriteMap.normal = img;
    });
    loadImage('/assets/zombies/runner.png', (img) => {
      spriteMap.runner = img;
    });
    loadImage('/assets/zombies/tank.png', (img) => {
      spriteMap.tank = img;
    });
  }
  return spriteMap;
}
