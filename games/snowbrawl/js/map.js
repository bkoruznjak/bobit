import { WORLD_WIDTH, WORLD_HEIGHT } from './config.js?v=1.0.6';

const MAP_OBSTACLE_TYPES = {
    snow: ['pine', 'boulder', 'snowman', 'igloo'],
    desert: ['palm', 'sandrock', 'cactus', 'oasis'],
    mars: ['marsrock', 'dome', 'crater', 'crystal']
};

export function generateSessionMap(mapId = 'snow') {
    const types = MAP_OBSTACLE_TYPES[mapId] || MAP_OBSTACLE_TYPES.snow;
    const obstacles = [];
    const marginX = 190;
    const marginY = 150;
    const count = 11 + Math.floor(Math.random() * 6); // 11-16 obstacles per session

    let attempts = 0;
    while (obstacles.length < count && attempts < 400) {
        attempts++;
        const type = types[Math.floor(Math.random() * types.length)];
        const radius =
            (type === 'igloo' || type === 'oasis' || type === 'dome') ? 46 + Math.random() * 10 :
            (type === 'boulder' || type === 'sandrock' || type === 'marsrock' || type === 'crater') ? 34 + Math.random() * 14 :
            (type === 'pine' || type === 'palm') ? 32 + Math.random() * 10 :
            26 + Math.random() * 6; // snowman, cactus, crystal

        const x = marginX + Math.random() * (WORLD_WIDTH - marginX * 2);
        const y = marginY + Math.random() * (WORLD_HEIGHT - marginY * 2);

        // Ensure comfortable walkways between obstacles
        let overlaps = false;
        for (const ob of obstacles) {
            const dx = x - ob.x;
            const dy = y - ob.y;
            const minDist = radius + ob.radius + 78;
            if (dx * dx + dy * dy < minDist * minDist) {
                overlaps = true;
                break;
            }
        }
        if (!overlaps) {
            obstacles.push({
                id: obstacles.length,
                type,
                x,
                y,
                radius,
                seed: Math.random()
            });
        }
    }

    return obstacles;
}

export function getEdgeSpawnPoint(obstacles, players = []) {
    const pad = 64;
    let best = { x: pad, y: WORLD_HEIGHT / 2 };
    let bestScore = -Infinity;

    for (let i = 0; i < 24; i++) {
        const edge = Math.floor(Math.random() * 4);
        let x, y;
        if (edge === 0) {
            // Top
            x = pad + Math.random() * (WORLD_WIDTH - pad * 2);
            y = pad;
        } else if (edge === 1) {
            // Bottom
            x = pad + Math.random() * (WORLD_WIDTH - pad * 2);
            y = WORLD_HEIGHT - pad;
        } else if (edge === 2) {
            // Left
            x = pad;
            y = pad + Math.random() * (WORLD_HEIGHT - pad * 2);
        } else {
            // Right
            x = WORLD_WIDTH - pad;
            y = pad + Math.random() * (WORLD_HEIGHT - pad * 2);
        }

        // Check obstacle clearance
        let blocked = false;
        for (const ob of obstacles) {
            const dx = x - ob.x;
            const dy = y - ob.y;
            if (dx * dx + dy * dy < (ob.radius + 45) ** 2) {
                blocked = true;
                break;
            }
        }
        if (blocked) continue;

        // Prefer spawns farthest from alive players
        let minPlayerDist = Infinity;
        for (const p of players) {
            if (!p.alive) continue;
            const d = Math.hypot(x - p.x, y - p.y);
            if (d < minPlayerDist) minPlayerDist = d;
        }
        if (minPlayerDist > bestScore) {
            bestScore = minPlayerDist;
            best = { x, y };
        }
    }

    return best;
}

export function getPickupSpawnPoint(obstacles, pickups = []) {
    const padX = 140;
    const padY = 120;

    for (let i = 0; i < 80; i++) {
        const x = padX + Math.random() * (WORLD_WIDTH - padX * 2);
        const y = padY + Math.random() * (WORLD_HEIGHT - padY * 2);

        let clear = true;
        for (const ob of obstacles) {
            if (Math.hypot(x - ob.x, y - ob.y) < ob.radius + 46) {
                clear = false;
                break;
            }
        }
        if (!clear) continue;

        for (const pk of pickups) {
            if (Math.hypot(x - pk.x, y - pk.y) < 120) {
                clear = false;
                break;
            }
        }
        if (clear) return { x, y };
    }

    return { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
}
