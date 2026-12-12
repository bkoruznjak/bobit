export const GAME_VERSION = 'v1.0.3';

export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 900;

export const PEER_PREFIX = 'bobit-snowbrawl-';

export const HEARTBEAT_INTERVAL_MS = 100;
export const DISCONNECT_TIMEOUT_MS = 2500;
export const ABANDON_REMOVE_MS = 60000;

export const GAME_MODES = [
    { id: '25', label: '25 Frags', target: 25 },
    { id: '50', label: '50 Frags', target: 50 },
    { id: '100', label: '100 Frags', target: 100 },
    { id: 'unlimited', label: 'Unlimited', target: Infinity }
];

export const MAPS = [
    { id: 'snow', label: '❄ Snow', name: 'Snow Arena' },
    { id: 'desert', label: '☀ Desert Oasis', name: 'Desert Oasis' },
    { id: 'mars', label: '✦ Red Mars', name: 'Red Mars' }
];

export const PLAYER_COLORS = [
    { name: 'Crimson', hex: '#ef4444', light: '#fca5a5', dark: '#991b1b' },
    { name: 'Cobalt', hex: '#3b82f6', light: '#93c5fd', dark: '#1e40af' },
    { name: 'Emerald', hex: '#10b981', light: '#6ee7b7', dark: '#065f46' },
    { name: 'Amber', hex: '#f59e0b', light: '#fcd34d', dark: '#92400e' },
    { name: 'Violet', hex: '#8b5cf6', light: '#c4b5fd', dark: '#5b21b6' },
    { name: 'Rose', hex: '#ec4899', light: '#f9a8d4', dark: '#9d174d' },
    { name: 'Cyan', hex: '#06b6d4', light: '#67e8f9', dark: '#155e75' },
    { name: 'Orange', hex: '#f97316', light: '#fdba74', dark: '#9a3412' }
];

export const PLAYER_CONFIG = {
    radius: 22,
    speed: 290,
    maxHp: 100,
    maxShield: 80,
    respawnDelay: 2.2,
    spawnInvuln: 1.8
};

export const WEAPONS = {
    pistol: {
        id: 'pistol',
        name: 'Pistol',
        icon: '•',
        damage: 34,
        speed: 740,
        radius: 11,
        cooldown: 0.32,
        range: 820,
        ammo: Infinity,
        autoFire: false,
        color: '#facc15'
    },
    machinegun: {
        id: 'machinegun',
        name: 'Machine Gun',
        icon: '≡',
        damage: 18,
        speed: 840,
        radius: 8,
        cooldown: 0.11,
        range: 860,
        spread: 0.1,
        ammo: Infinity,
        autoFire: true,
        color: '#fbbf24'
    },
    flamethrower: {
        id: 'flamethrower',
        name: 'Flamethrower',
        icon: '♨',
        damage: 14,
        speed: 440,
        radius: 16,
        cooldown: 0.08,
        range: 340,
        spread: 0.24,
        ammo: Infinity,
        autoFire: true,
        color: '#f97316'
    },
    bazooka: {
        id: 'bazooka',
        name: 'Bazooka',
        icon: '✪',
        damage: 85,
        splashRadius: 140,
        speed: 480,
        radius: 15,
        cooldown: 0.85,
        range: 950,
        ammo: Infinity,
        autoFire: false,
        color: '#ef4444'
    }
};

export const PICKUP_TYPES = ['bazooka', 'machinegun', 'flamethrower', 'shield'];

export const PICKUP_CONFIG = {
    radius: 22,
    maxOnMap: 5,
    spawnInterval: 5.5
};

export const FUNNY_HIT_WORDS = [
    'BONK!',
    'SPLAT!',
    'FROSTED!',
    'BRRR!',
    'CHILLY!',
    'POW!',
    'BOING!',
    'OUCH!',
    'TOASTY!'
];

export const FUNNY_KO_WORDS = [
    'FROZEN SOLID!',
    'ICE COLD!',
    'MELTED!',
    'CHILL OUT!',
    'WIPED OUT!'
];
