export const SCREEN_WIDTH = 1280;
export const SCREEN_HEIGHT = 720;
export const COMBO_WINDOW_MS = 2600;

export const COLORS = {
  WHITE: '#f5f5f5',
  BLACK: '#0a0c12',
  DARK: '#121824',
  GRID: '#19212f',
  PANEL: '#1d2637',
  BORDER: '#414e64',
  RED: '#e64141',
  GREEN: '#46d26e',
  BLUE: '#4191f0',
  YELLOW: '#fac841',
  GREY: '#9ba5b4',
  CYAN: '#46d2e6',
  PURPLE: '#a569f5',
  ORANGE: '#f59137',
  EXTREME_RED: '#962d37',
  DISABLED_BG: '#2d3442',
} as const;

export type ScreenName =
  | 'menu'
  | 'audio_settings'
  | 'difficulty'
  | 'zombie_info'
  | 'player_setup'
  | 'loading'
  | 'game'
  | 'wave_complete'
  | 'paused'
  | 'game_over'
  | 'leaderboard';

export type Difficulty = 'Easy' | 'Medium' | 'Hard' | 'Extreme';
export type LeaderboardFilter = 'All' | Difficulty;
export type CharacterType = 'Soldier' | 'Survivor';
export type ZombieType = 'Normal' | 'Runner' | 'Tank';
export type PickupKind = 'medkit' | 'rapid_fire' | 'spread_shot' | 'shield';
export type UpgradeKey = 'damage' | 'fire_rate' | 'health' | 'speed';

export interface CharacterArchetype {
  description: string;
  max_health: number;
  speed: number;
  bullet_damage: number;
  shoot_cooldown: number;
  dash_cooldown: number;
  accent: string;
}

export const CHARACTER_ARCHETYPES: Record<CharacterType, CharacterArchetype> = {
  Soldier: {
    description: 'Balanced combat specialist',
    max_health: 100,
    speed: 4.0,
    bullet_damage: 20,
    shoot_cooldown: 280,
    dash_cooldown: 2200,
    accent: '#4191f0',
  },
  Survivor: {
    description: 'Fast survivor with improved mobility',
    max_health: 85,
    speed: 4.8,
    bullet_damage: 18,
    shoot_cooldown: 240,
    dash_cooldown: 1800,
    accent: '#46d26e',
  },
};

export interface ZombieSetting {
  speed: number;
  health: number;
  radius: number;
  color: string;
  image: string;
  size: number;
  score_value: number;
  scrap_value: number;
}

export const ZOMBIE_SETTINGS: Record<ZombieType, ZombieSetting> = {
  Normal: {
    speed: 1.5,
    health: 100,
    radius: 22,
    color: '#46be5a',
    image: '/assets/zombies/normal.png',
    size: 64,
    score_value: 1,
    scrap_value: 1,
  },
  Runner: {
    speed: 3.0,
    health: 60,
    radius: 18,
    color: '#f5d23c',
    image: '/assets/zombies/runner.png',
    size: 56,
    score_value: 2,
    scrap_value: 2,
  },
  Tank: {
    speed: 0.8,
    health: 250,
    radius: 30,
    color: '#be4141',
    image: '/assets/zombies/tank.png',
    size: 84,
    score_value: 5,
    scrap_value: 4,
  },
};

export interface GameRecord {
  id?: number;
  player_name: string;
  difficulty: Difficulty;
  wave_reached: number;
  score: number;
  zombies_killed: number;
  survival_seconds: number;
  played_at: string;
}

export interface StatsSummary {
  totalGames: number;
  bestScore: number;
  totalKills: number;
  bestWave: number;
}

export interface HudSnapshot {
  health: number;
  maxHealth: number;
  shield: number;
  scrap: number;
  wave: number;
  score: number;
  kills: number;
  zombiesLeft: number;
  activePlayMs: number;
}
