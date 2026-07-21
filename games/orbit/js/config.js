/** Central gameplay and visual tuning for Orbit. */
export const CONFIG = {
  DEBUG: false,

  /* Player */
  PLAYER_RADIUS: 20,
  PLAYER_ACCEL: 520,
  PLAYER_DRAG: 1.8,
  PLAYER_MAX_SPEED: 280,
  PLAYER_MAX_HP: 100,
  PLAYER_INVULN_TIME: 0.65,
  POINTER_ACCEL_SCALE: 1.15,
  PLAYER_SPIN_SPEED: 0.55,

  /* Earth globe colors */
  COLOR_OCEAN: '#1b4f8c',
  COLOR_OCEAN_DEEP: '#0d2f57',
  COLOR_LAND: '#3dffa8',
  COLOR_LAND_DIM: '#2bc484',
  COLOR_CLOUD: 'rgba(238, 242, 248, 0.22)',
  COLOR_ATMOSPHERE: 'rgba(61, 255, 168, 0.35)',
  COLOR_GLOBE_SHADE: 'rgba(11, 15, 20, 0.35)',

  /* Gravity — inverse-square base, extra punch when close */
  GRAVITY_STRENGTH: 420000,
  GRAVITY_RADIUS: 360,
  GRAVITY_MIN_DISTANCE: 42,
  GRAVITY_MAX_ACCEL: 1600,
  /* How much stronger pull gets near the planet (0 = flat 1/r^2) */
  GRAVITY_CLOSE_BOOST: 3.5,

  /* Asteroids — start sparse, ramp over time */
  ASTEROID_MAX: 160,
  ASTEROID_SPAWN_RATE_START: 0.35,
  ASTEROID_SPAWN_RATE_MAX: 1.4,
  ASTEROID_SPAWN_RAMP_TIME: 90,
  ASTEROID_SPAWN_BURST: 1,
  ASTEROID_INITIAL_DELAY: 1.2,
  ASTEROID_MIN_SPEED: 55,
  ASTEROID_MAX_SPEED: 130,
  ASTEROID_CULL_PADDING: 80,
  ASTEROID_SPAWN_PADDING: 40,
  ASTEROID_TRAIL_SPEED: 100,
  ASTEROID_VS_ASTEROID: true,
  ASTEROID_BREAK_MIN_SPEED: 40,
  ASTEROID_SPLIT_SPEED: 70,
  ASTEROID_CHILD_COUNT: 2,
  /* New fragments ignore asteroid-asteroid breaks briefly so they can separate */
  ASTEROID_BREAK_COOLDOWN: 0.45,

  /*
   * Size chart (largest → smallest).
   * Tier 0 is dust: any hit shatters it into particles only.
   */
  ASTEROID_TIERS: [
    { tier: 0, radius: 5,  color: '#6d7789' },
    { tier: 1, radius: 9,  color: '#8b96a8' },
    { tier: 2, radius: 14, color: '#9aa5b5' },
    { tier: 3, radius: 20, color: '#aeb6c2' },
  ],
  /* Weighted spawn tiers: large / medium / small (never spawn dust) */
  ASTEROID_SPAWN_TIER_WEIGHTS: [0, 0.25, 0.45, 0.3],

  /* Collision / scoring */
  COLLISION_DAMAGE: 18,
  SCORE_PER_SECOND: 10,
  SCORE_NEAR_MISS: 2,
  SCORE_BREAK: 5,
  SCORE_SHATTER: 3,
  NEAR_MISS_DIST: 48,

  /* Particles */
  PARTICLE_MAX: 700,
  PARTICLE_BURST_HIT: 12,
  PARTICLE_BURST_DEATH: 24,
  PARTICLE_BURST_ASTEROID: 6,
  PARTICLE_BURST_BREAK: 16,
  PARTICLE_BURST_SHATTER: 22,
  PARTICLE_LIFE_MIN: 0.2,
  PARTICLE_LIFE_MAX: 0.55,
  PARTICLE_SPEED_MIN: 40,
  PARTICLE_SPEED_MAX: 200,
  PARTICLE_SHARD_LIFE_MIN: 0.35,
  PARTICLE_SHARD_LIFE_MAX: 0.85,
  PARTICLE_SHARD_SPEED_MIN: 60,
  PARTICLE_SHARD_SPEED_MAX: 280,

  /* Satellites — launch every interval into unique circular orbits */
  SATELLITE_SPAWN_INTERVAL: 5,
  SATELLITE_FIRST_DELAY: 5,
  SATELLITE_ORBIT_MIN: 78,
  SATELLITE_ORBIT_MAX: 210,
  /* Ellipse axis ratio vs primary radius (1 = circle) */
  SATELLITE_ELLIPSE_MIN: 0.55,
  SATELLITE_ELLIPSE_MAX: 1.0,
  SATELLITE_CIRCLE_CHANCE: 0.3,
  SATELLITE_BODY_RADIUS: 4.5,
  SATELLITE_WING_W: 7,
  SATELLITE_WING_H: 2.5,
  SATELLITE_LAUNCH_TIME: 0.9,
  SATELLITE_BASE_OMEGA: 1.35,
  SATELLITE_ORBIT_RING_ALPHA: 0.08,
  COLOR_SATELLITE: '#4da3ff',
  COLOR_SATELLITE_WING: '#7ec0ff',
  PARTICLE_BURST_SATELLITE: 18,
  SCORE_SATELLITE_LOSS: 0,

  /* Comets — rare fast strikers aimed at the planet */
  COMET_MAX: 2,
  COMET_FIRST_DELAY: 12,
  COMET_SPAWN_MIN: 14,
  COMET_SPAWN_MAX: 26,
  COMET_SPEED_MIN: 400,
  COMET_SPEED_MAX: 560,
  COMET_RADIUS: 11,
  COMET_DAMAGE: 28,
  COMET_AIM_SPREAD: 55,
  COMET_TRAIL_RATE: 110,
  COMET_CULL_PADDING: 120,
  FLAME_COLORS: ['#fff3a0', '#ffd24a', '#ff9a1f', '#ff5a1f', '#ff3b1f'],

  /* Camera */
  SHAKE_STRENGTH: 10,
  SHAKE_DECAY: 6,

  /* Loop */
  MAX_DT: 0.05,

  /* Visual (aligned with theme.css tokens) */
  COLOR_BG: '#0b0f14',
  COLOR_PRIMARY: '#3dffa8',
  COLOR_PRIMARY_DIM: 'rgba(61, 255, 168, 0.12)',
  COLOR_DANGER: '#ff5c7a',
  COLOR_WARNING: '#ffc14d',
  COLOR_SECONDARY: '#7c6bff',
  COLOR_ASTEROID: '#8b96a8',
  COLOR_STAR: 'rgba(238, 242, 248, 0.35)',
  COLOR_GRID: 'rgba(61, 255, 168, 0.035)',
  COLOR_GRAVITY_RING: 'rgba(61, 255, 168, 0.14)',
  STAR_COUNT: 80,
  GRID_STEP: 48,
  SHOW_GRAVITY_RING: true,
};
