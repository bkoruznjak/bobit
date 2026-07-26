import { CONFIG } from './config.js';

/**
 * Level / contract definitions.
 * Only Contract 001 for the prototype.
 */
export const LEVELS = {
  contract_001: {
    id: 'contract_001',
    title: 'Contract 001: First Crossing',
    subtitle: 'Anyone can cross. Engineers optimize.',
    /* Wide gap; cliff height ~2/3 of prior */
    gapWidth: 740,
    platformHeight: 240,
    worldWidth: CONFIG.WORLD_W,
    worldHeight: CONFIG.WORLD_H,
    leftPlatformWidth: 150,
    rightPlatformWidth: 170,
    startX: 78,
    recommendedCost: 280,
    gravity: CONFIG.GRAVITY,
    wagon: {
      mass: CONFIG.WAGON_MASS,
      motor: CONFIG.MOTOR,
      maxSpeed: CONFIG.MAX_SPEED,
    },
    medals: {
      bronze: { complete: true },
      silver: { maxCost: 380, minIntegrity: 0.35 },
      gold: { maxCost: 280, minIntegrity: 0.65 },
      perfect: { maxCost: 190, maxTime: 10, minIntegrity: 0.85 },
    },
    /* Anchors at gap edges (topY = 620 - 240 = 380) */
    anchors: [
      { id: 'L0', x: 126, y: 380 },
      { id: 'L1', x: 150, y: 380 },
      { id: 'L2', x: 150, y: 404 },
      { id: 'R0', x: 890, y: 380 },
      { id: 'R1', x: 914, y: 380 },
      { id: 'R2', x: 890, y: 404 },
    ],
  },
};

export const DEFAULT_LEVEL_ID = 'contract_001';

export function getLevel(id) {
  return LEVELS[id] || LEVELS[DEFAULT_LEVEL_ID];
}

export function getGeom(level) {
  var leftW = level.leftPlatformWidth;
  var gap = level.gapWidth;
  var rightW = level.rightPlatformWidth;
  var topY = level.worldHeight - level.platformHeight;
  var rightX = leftW + gap;
  return {
    topY: topY,
    left: { x: 0, y: topY, w: leftW, h: level.platformHeight },
    right: { x: rightX, y: topY, w: rightW, h: level.platformHeight },
    gap: { x: leftW, y: topY, w: gap },
    /* Solid ground below the cliffs — thick band so it reads in-frame */
    floorY: topY + Math.min(280, level.platformHeight - 56),
    abyssY: level.worldHeight + CONFIG.FAIL_MARGIN,
    startX: level.startX,
    goalX: rightX + 36,
    goalW: Math.max(64, rightW - 70),
  };
}
