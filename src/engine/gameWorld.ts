import {
  CHARACTER_ARCHETYPES,
  COLORS,
  COMBO_WINDOW_MS,
  CharacterType,
  Difficulty,
  PickupKind,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  UpgradeKey,
  ZOMBIE_SETTINGS,
  ZombieType,
} from '../types';
import { SfxKey } from './audioManager';
import { ensureSpritesLoaded } from './sprites';

export interface PlayerEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
  characterType: CharacterType;
  playerName: string;
  speed: number;
  maxHealth: number;
  health: number;
  bulletDamage: number;
  shootCooldown: number;
  accent: string;
  shield: number;
  scrap: number;
  angle: number;
  dashDuration: number;
  dashCooldown: number;
  lastDashTime: number;
  dashUntil: number;
  dashDirX: number;
  dashDirY: number;
  dashDistanceSpeed: number;
  rapidFireUntil: number;
  spreadShotUntil: number;
}

export interface ZombieEntity {
  id: number;
  x: number;
  y: number;
  zombieType: ZombieType;
  isElite: boolean;
  damage: number;
  lastAttackTime: number;
  attackCooldown: number;
  hitFlashUntil: number;
  speed: number;
  health: number;
  maxHealth: number;
  radius: number;
  color: string;
  scoreValue: number;
  scrapValue: number;
  spriteSize: number;
}

export interface BulletEntity {
  x: number;
  y: number;
  dx: number;
  dy: number;
  speed: number;
  damage: number;
  radius: number;
  color: string;
  pierce: number;
  hitZombieIds: Set<number>;
}

export interface PickupEntity {
  x: number;
  y: number;
  kind: PickupKind;
  radius: number;
  expiresAt: number;
}

export interface ParticleEntity {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export interface InputState {
  keys: Set<string>;
  mouseX: number;
  mouseY: number;
  mouseDown: boolean;
}

export class GameWorld {
  player: PlayerEntity | null = null;
  playerName = 'Player';
  selectedCharacter: CharacterType = 'Soldier';
  selectedDifficulty: Difficulty = 'Easy';

  zombies: ZombieEntity[] = [];
  bullets: BulletEntity[] = [];
  pickups: PickupEntity[] = [];
  particles: ParticleEntity[] = [];
  floatingTexts: FloatingTextEntity[] = [];

  wave = 1;
  score = 0;
  kills = 0;
  comboCount = 0;
  comboExpiresAt = 0;

  activePlayMs = 0;
  lastShotTime = -1000;
  damageVignetteUntil = -1;
  nextGrowlAtMs = 2500;
  gameSaved = false;

  onSfx?: (key: SfxKey) => void;
  onBossStateChange?: (isBoss: boolean) => void;

  upgradeLevels: Record<UpgradeKey, number> = {
    damage: 0,
    fire_rate: 0,
    health: 0,
    speed: 0,
  };

  private nextZombieId = 1;

  getZombieDamage(): number {
    if (this.selectedDifficulty === 'Easy') return 1;
    if (this.selectedDifficulty === 'Medium') return 3;
    return 5;
  }

  getAvailableZombieTypes(): ZombieType[] {
    if (this.selectedDifficulty === 'Easy') return ['Normal'];
    if (this.selectedDifficulty === 'Medium') return ['Normal', 'Runner'];
    return ['Normal', 'Runner', 'Tank'];
  }

  getUpgradeCost(key: UpgradeKey): number {
    const baseCosts: Record<UpgradeKey, number> = {
      damage: 6,
      fire_rate: 6,
      health: 5,
      speed: 6,
    };
    return baseCosts[key] + this.upgradeLevels[key] * 5;
  }

  applyUpgrade(key: UpgradeKey): boolean {
    if (!this.player) return false;
    const cost = this.getUpgradeCost(key);
    if (this.player.scrap < cost) return false;

    this.player.scrap -= cost;
    this.upgradeLevels[key] += 1;

    if (key === 'damage') {
      this.player.bulletDamage += 5;
    } else if (key === 'fire_rate') {
      this.player.shootCooldown = Math.max(110, Math.floor(this.player.shootCooldown * 0.88));
    } else if (key === 'health') {
      this.player.maxHealth += 10;
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 30);
    } else if (key === 'speed') {
      this.player.speed = Math.round((this.player.speed + 0.4) * 100) / 100;
    }

    return true;
  }

  resetGame() {
    this.player = null;
    this.zombies = [];
    this.bullets = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];

    this.wave = 1;
    this.score = 0;
    this.kills = 0;
    this.comboCount = 0;
    this.comboExpiresAt = 0;

    this.activePlayMs = 0;
    this.lastShotTime = -1000;
    this.damageVignetteUntil = -1;
    this.nextGrowlAtMs = 2500;
    this.gameSaved = false;

    this.upgradeLevels = {
      damage: 0,
      fire_rate: 0,
      health: 0,
      speed: 0,
    };
  }

  beginGame(nameInput: string, character: CharacterType, difficulty: Difficulty) {
    this.playerName = nameInput.trim() || 'Player';
    this.selectedCharacter = character;
    this.selectedDifficulty = difficulty;
    this.resetGame();

    const stats = CHARACTER_ARCHETYPES[character];
    this.player = {
      x: SCREEN_WIDTH / 2,
      y: SCREEN_HEIGHT / 2,
      width: 48,
      height: 48,
      radius: 20,
      characterType: character,
      playerName: this.playerName,
      speed: stats.speed,
      maxHealth: stats.max_health,
      health: stats.max_health,
      bulletDamage: stats.bullet_damage,
      shootCooldown: stats.shoot_cooldown,
      accent: stats.accent,
      shield: 0,
      scrap: 0,
      angle: 0,
      dashDuration: 180,
      dashCooldown: stats.dash_cooldown,
      lastDashTime: -10000,
      dashUntil: 0,
      dashDirX: 0,
      dashDirY: 0,
      dashDistanceSpeed: 12,
      rapidFireUntil: 0,
      spreadShotUntil: 0,
    };
  }

  startWave() {
    this.zombies = [];
    this.bullets = [];
    this.pickups = [];

    const availableTypes = this.getAvailableZombieTypes();
    const damage = this.getZombieDamage();

    const normalCount = 3 + this.wave;
    const runnerCount = Math.max(0, this.wave - 1);
    const tankCount = Math.max(0, Math.floor((this.wave - 2) / 2));

    const zombieTypes: ZombieType[] = Array(normalCount).fill('Normal');
    if (availableTypes.includes('Runner')) {
      zombieTypes.push(...Array(runnerCount).fill('Runner'));
    }
    if (availableTypes.includes('Tank')) {
      zombieTypes.push(...Array(tankCount).fill('Tank'));
    }

    // Fisher-Yates shuffle
    for (let i = zombieTypes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [zombieTypes[i], zombieTypes[j]] = [zombieTypes[j], zombieTypes[i]];
    }

    zombieTypes.forEach((zombieType, idx) => {
      const side = Math.floor(Math.random() * 4);
      let x = 0;
      let y = 0;
      if (side === 0) {
        x = 20 + Math.random() * (SCREEN_WIDTH - 40);
        y = -30;
      } else if (side === 1) {
        x = 20 + Math.random() * (SCREEN_WIDTH - 40);
        y = SCREEN_HEIGHT + 30;
      } else if (side === 2) {
        x = -30;
        y = 20 + Math.random() * (SCREEN_HEIGHT - 40);
      } else {
        x = SCREEN_WIDTH + 30;
        y = 20 + Math.random() * (SCREEN_HEIGHT - 40);
      }

      const isElite = this.wave % 5 === 0 && idx === 0;
      const eliteType: ZombieType =
        isElite && availableTypes.includes('Tank') ? 'Tank' : zombieType;

      const settings = ZOMBIE_SETTINGS[eliteType];
      const baseHealth = settings.health * (isElite ? 1.75 : 1.0);
      const speedIncrease = (this.wave - 1) * 0.08;
      let speed = settings.speed * (isElite ? 1.15 : 1.0);
      speed += eliteType === 'Tank' ? speedIncrease * 0.5 : speedIncrease;

      this.zombies.push({
        id: this.nextZombieId++,
        x,
        y,
        zombieType: eliteType,
        isElite,
        damage: damage + (isElite ? 1 : 0),
        lastAttackTime: -1000,
        attackCooldown: 1000,
        hitFlashUntil: -1,
        speed,
        health: baseHealth,
        maxHealth: baseHealth,
        radius: settings.radius + (isElite ? 4 : 0),
        color: settings.color,
        scoreValue: settings.score_value * (isElite ? 3 : 1),
        scrapValue: settings.scrap_value * (isElite ? 3 : 1),
        spriteSize: settings.size + (isElite ? 12 : 0),
      });
    });

    if (this.wave % 5 === 0) {
      this.addFloatingText(
        SCREEN_WIDTH / 2,
        130,
        `WAVE ${this.wave} - ALPHA BOSS INCOMING!`,
        COLORS.YELLOW
      );
      this.onSfx?.('zombie_growl');
    } else {
      this.addFloatingText(SCREEN_WIDTH / 2, 130, `WAVE ${this.wave}`, COLORS.CYAN);
    }

    this.nextGrowlAtMs = this.activePlayMs + 2400 + Math.random() * 2400;
    this.onBossStateChange?.(this.hasBossEncounter());
  }

  hasBossEncounter(): boolean {
    return this.zombies.some((z) => z.isElite || z.zombieType === 'Tank');
  }

  spawnParticles(
    x: number,
    y: number,
    color: string,
    count = 8,
    speedRange: [number, number] = [1.5, 4.5],
    radius = 3
  ) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedRange[0] + Math.random() * (speedRange[1] - speedRange[0]);
      this.particles.push({
        x,
        y,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 14 + Math.floor(Math.random() * 13),
        maxLife: 26,
        color,
        radius,
      });
    }
  }

  addFloatingText(x: number, y: number, text: string, color: string = COLORS.WHITE) {
    this.floatingTexts.push({ x, y, text, color, life: 42 });
  }

  maybeSpawnPickup(x: number, y: number, zombieType: ZombieType, isElite: boolean) {
    let chance = 0.2;
    if (zombieType === 'Tank') chance = 0.45;
    if (isElite) chance = 0.85;
    if (Math.random() > chance) return;

    const r = Math.random() * 100;
    let kind: PickupKind = 'shield';
    if (r < 35) kind = 'medkit';
    else if (r < 60) kind = 'rapid_fire';
    else if (r < 80) kind = 'spread_shot';

    this.pickups.push({
      x,
      y,
      kind,
      radius: 15,
      expiresAt: this.activePlayMs + 11000,
    });
  }

  applyPickup(pickup: PickupEntity) {
    if (!this.player) return;
    const { kind, x: px, y: py } = pickup;

    if (kind === 'medkit') {
      const healed = Math.min(20, this.player.maxHealth - this.player.health);
      this.player.health = Math.min(this.player.maxHealth, this.player.health + 20);
      const label = healed > 0 ? `+${Math.floor(healed)} HP` : 'FULL HP';
      this.addFloatingText(px, py - 12, label, COLORS.GREEN);
      this.spawnParticles(px, py, COLORS.GREEN, 10);
      this.onSfx?.('pickup_medkit');
    } else if (kind === 'rapid_fire') {
      this.player.rapidFireUntil = this.activePlayMs + 6500;
      this.addFloatingText(px, py - 12, 'RAPID FIRE!', COLORS.YELLOW);
      this.spawnParticles(px, py, COLORS.YELLOW, 10);
      this.onSfx?.('pickup_rapid_fire');
    } else if (kind === 'spread_shot') {
      this.player.spreadShotUntil = this.activePlayMs + 6500;
      this.addFloatingText(px, py - 12, 'SPREAD SHOT!', COLORS.PURPLE);
      this.spawnParticles(px, py, COLORS.PURPLE, 10);
      this.onSfx?.('pickup_spread_shot');
    } else if (kind === 'shield') {
      this.player.shield = Math.min(40, this.player.shield + 15);
      this.addFloatingText(px, py - 12, 'SHIELD +15', COLORS.CYAN);
      this.spawnParticles(px, py, COLORS.CYAN, 10);
      this.onSfx?.('pickup_shield');
    }
  }

  tryDash(input: InputState): boolean {
    if (!this.player) return false;
    if (this.activePlayMs - this.player.lastDashTime < this.player.dashCooldown) {
      return false;
    }

    let dx = 0;
    let dy = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) dy -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) dy += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) dx -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) dx += 1;

    if (dx === 0 && dy === 0) {
      dx = input.mouseX - this.player.x;
      dy = input.mouseY - this.player.y;
    }

    const distance = Math.hypot(dx, dy);
    if (distance === 0) return false;

    this.player.dashDirX = dx / distance;
    this.player.dashDirY = dy / distance;
    this.player.lastDashTime = this.activePlayMs;
    this.player.dashUntil = this.activePlayMs + this.player.dashDuration;

    this.spawnParticles(this.player.x, this.player.y, COLORS.CYAN, 10, [1.5, 4.0]);
    return true;
  }

  getDashProgress(): number {
    if (!this.player) return 1;
    const elapsed = this.activePlayMs - this.player.lastDashTime;
    if (elapsed >= this.player.dashCooldown) return 1;
    return Math.max(0, Math.min(1, elapsed / this.player.dashCooldown));
  }

  getEffectiveShootCooldown(): number {
    if (!this.player) return 280;
    let cooldown = this.player.shootCooldown;
    if (this.activePlayMs < this.player.rapidFireUntil) {
      cooldown = Math.max(80, Math.floor(cooldown * 0.45));
    }
    return cooldown;
  }

  firePlayerWeapon(targetX: number, targetY: number) {
    if (!this.player) return;
    const cooldown = this.getEffectiveShootCooldown();
    if (this.activePlayMs - this.lastShotTime < cooldown) return;

    const muzzleDist = this.player.radius + 10;
    const baseAngle = Math.atan2(targetY - this.player.y, targetX - this.player.x);
    const sx = this.player.x + Math.cos(baseAngle) * muzzleDist;
    const sy = this.player.y + Math.sin(baseAngle) * muzzleDist;

    const spread = this.activePlayMs < this.player.spreadShotUntil;
    const angles = spread ? [baseAngle - 0.16, baseAngle, baseAngle + 0.16] : [baseAngle];
    const color = angles.length > 1 ? '#be82ff' : '#ffdc32';

    for (const angle of angles) {
      this.bullets.push({
        x: sx,
        y: sy,
        dx: Math.cos(angle),
        dy: Math.sin(angle),
        speed: 12,
        damage: this.player.bulletDamage,
        radius: 5,
        color,
        pierce: 0,
        hitZombieIds: new Set(),
      });
    }

    this.spawnParticles(sx, sy, COLORS.YELLOW, 4, [1.0, 3.0], 2);
    this.onSfx?.('gunshot');
    this.lastShotTime = this.activePlayMs;
  }

  stepFrame(dtMs: number, input: InputState): 'playing' | 'wave_complete' | 'game_over' {
    if (!this.player) return 'playing';

    this.activePlayMs += dtMs;
    this.player.angle = Math.atan2(input.mouseY - this.player.y, input.mouseX - this.player.x);

    if (input.mouseDown) {
      this.firePlayerWeapon(input.mouseX, input.mouseY);
    }

    // Move player
    let vx = 0;
    let vy = 0;
    if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) vy -= 1;
    if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) vy += 1;
    if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) vx -= 1;
    if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) vx += 1;

    if (vx !== 0 && vy !== 0) {
      vx *= 0.7071;
      vy *= 0.7071;
    }

    this.player.x += vx * this.player.speed;
    this.player.y += vy * this.player.speed;

    if (this.activePlayMs < this.player.dashUntil) {
      this.player.x += this.player.dashDirX * this.player.dashDistanceSpeed;
      this.player.y += this.player.dashDirY * this.player.dashDistanceSpeed;
    }

    // Keep inside screen
    const halfW = this.player.width / 2;
    const halfH = this.player.height / 2;
    this.player.x = Math.max(halfW, Math.min(SCREEN_WIDTH - halfW, this.player.x));
    this.player.y = Math.max(halfH, Math.min(SCREEN_HEIGHT - halfH, this.player.y));

    if (this.comboCount > 0 && this.activePlayMs >= this.comboExpiresAt) {
      this.comboCount = 0;
    }

    if (this.zombies.length > 0 && this.activePlayMs >= this.nextGrowlAtMs) {
      this.onSfx?.('zombie_growl');
      this.nextGrowlAtMs = this.activePlayMs + 2600 + Math.random() * 3000;
    }

    // Move zombies & attack
    for (const zombie of this.zombies) {
      const dx = this.player.x - zombie.x;
      const dy = this.player.y - zombie.y;
      const distance = Math.hypot(dx, dy);
      let moveX = 0;
      let moveY = 0;

      if (distance > zombie.radius + this.player.radius && distance !== 0) {
        moveX += (dx / distance) * zombie.speed;
        moveY += (dy / distance) * zombie.speed;
      }

      let sepX = 0;
      let sepY = 0;
      for (const other of this.zombies) {
        if (other === zombie) continue;
        const ox = zombie.x - other.x;
        const oy = zombie.y - other.y;
        const odist = Math.hypot(ox, oy);
        const minSep = zombie.radius + other.radius;
        if (odist > 0 && odist < minSep) {
          const push = (minSep - odist) / minSep;
          sepX += (ox / odist) * push * 0.9;
          sepY += (oy / odist) * push * 0.9;
        }
      }
      zombie.x += moveX + sepX;
      zombie.y += moveY + sepY;

      // Attack player
      const postDist = Math.hypot(this.player.x - zombie.x, this.player.y - zombie.y);
      if (
        postDist <= zombie.radius + this.player.radius &&
        this.activePlayMs - zombie.lastAttackTime >= zombie.attackCooldown
      ) {
        this.onSfx?.('zombie_attack');
        const dmg = Math.max(0, zombie.damage);
        const absorbed = Math.min(this.player.shield, dmg);
        this.player.shield -= absorbed;
        const remaining = dmg - absorbed;
        this.player.health = Math.max(0, this.player.health - remaining);
        zombie.lastAttackTime = this.activePlayMs;

        if (remaining > 0) {
          this.onSfx?.('player_damage');
          this.damageVignetteUntil = this.activePlayMs + 160;
          this.addFloatingText(this.player.x, this.player.y - 30, `-${Math.floor(remaining)}`, COLORS.RED);
        }
      }
    }

    // Collect pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];
      if (
        Math.hypot(this.player.x - pickup.x, this.player.y - pickup.y) <=
        this.player.radius + pickup.radius
      ) {
        this.applyPickup(pickup);
        this.pickups.splice(i, 1);
      }
    }

    // Update bullets & collisions
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const bullet = this.bullets[bi];
      bullet.x += bullet.dx * bullet.speed;
      bullet.y += bullet.dy * bullet.speed;

      if (
        bullet.x < -10 ||
        bullet.x > SCREEN_WIDTH + 10 ||
        bullet.y < -10 ||
        bullet.y > SCREEN_HEIGHT + 10
      ) {
        this.bullets.splice(bi, 1);
        continue;
      }

      let bulletRemoved = false;
      for (let zi = this.zombies.length - 1; zi >= 0; zi--) {
        const zombie = this.zombies[zi];
        if (bullet.hitZombieIds.has(zombie.id)) continue;

        const dist = Math.hypot(bullet.x - zombie.x, bullet.y - zombie.y);
        if (dist <= zombie.radius + bullet.radius) {
          zombie.health -= bullet.damage;
          zombie.hitFlashUntil = this.activePlayMs + 90;
          bullet.hitZombieIds.add(zombie.id);

          this.spawnParticles(bullet.x, bullet.y, zombie.color, 4, [1.0, 3.0], 2);

          if (bullet.pierce > 0) {
            bullet.pierce -= 1;
          } else {
            this.bullets.splice(bi, 1);
            bulletRemoved = true;
          }

          if (zombie.health <= 0) {
            this.zombies.splice(zi, 1);
            this.onSfx?.('zombie_death');
            this.kills += 1;
            this.comboCount += 1;
            this.comboExpiresAt = this.activePlayMs + COMBO_WINDOW_MS;
            const multiplier = Math.min(5, 1 + Math.floor(this.comboCount / 3));
            const gainedScore = zombie.scoreValue * multiplier;
            this.score += gainedScore;
            this.player.scrap += zombie.scrapValue;

            this.spawnParticles(zombie.x, zombie.y, zombie.color, 12, [1.5, 5.0], 3);
            const scoreLabel = multiplier > 1 ? `+${gainedScore} (x${multiplier})` : `+${gainedScore}`;
            this.addFloatingText(zombie.x, zombie.y - 10, scoreLabel, COLORS.YELLOW);
            this.maybeSpawnPickup(zombie.x, zombie.y, zombie.zombieType, zombie.isElite);
            if (this.zombies.length > 0) {
              this.onBossStateChange?.(this.hasBossEncounter());
            }
          }

          if (bulletRemoved) break;
        }
      }
    }

    // Update particles, floating texts, expired pickups
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.dx;
      p.y += p.dy;
      p.dx *= 0.93;
      p.dy *= 0.93;
      p.life -= 1;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.7;
      ft.life -= 1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      if (this.activePlayMs >= this.pickups[i].expiresAt) {
        this.pickups.splice(i, 1);
      }
    }

    if (this.player.health <= 0) return 'game_over';
    if (this.zombies.length === 0) return 'wave_complete';
    return 'playing';
  }

  render(ctx: CanvasRenderingContext2D, mouseX: number, mouseY: number, showCrosshair: boolean) {
    const sprites = ensureSpritesLoaded();

    // Background + 50px grid
    ctx.fillStyle = COLORS.DARK;
    ctx.fillRect(0, 0, SCREEN_WIDTH, SCREEN_HEIGHT);

    ctx.strokeStyle = COLORS.GRID;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x < SCREEN_WIDTH; x += 50) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, SCREEN_HEIGHT);
    }
    for (let y = 0; y < SCREEN_HEIGHT; y += 50) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(SCREEN_WIDTH, y + 0.5);
    }
    ctx.stroke();

    // Pickups
    const pickupStyles: Record<PickupKind, { color: string; symbol: string }> = {
      medkit: { color: COLORS.GREEN, symbol: '+' },
      rapid_fire: { color: COLORS.YELLOW, symbol: 'R' },
      spread_shot: { color: COLORS.PURPLE, symbol: 'S' },
      shield: { color: COLORS.CYAN, symbol: 'A' },
    };

    for (const pickup of this.pickups) {
      const remaining = pickup.expiresAt - this.activePlayMs;
      if (remaining < 2500 && Math.floor(remaining / 150) % 2 === 0) continue;

      const { color, symbol } = pickupStyles[pickup.kind];
      const bob = Math.sin(this.activePlayMs * 0.008) * 3.0;
      const cx = Math.round(pickup.x);
      const cy = Math.round(pickup.y + bob);

      ctx.fillStyle = COLORS.PANEL;
      ctx.beginPath();
      ctx.arc(cx, cy, pickup.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, pickup.radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, cx, cy + 1);
    }

    // Bullets
    for (const bullet of this.bullets) {
      const tailX = bullet.x - bullet.dx * 14;
      const tailY = bullet.y - bullet.dy * 14;

      ctx.strokeStyle = '#ffb428';
      ctx.lineWidth = Math.max(2, bullet.radius - 1);
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();

      ctx.fillStyle = bullet.color;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Zombies
    for (const zombie of this.zombies) {
      const cx = Math.round(zombie.x);
      const cy = Math.round(zombie.y);

      if (zombie.isElite) {
        ctx.strokeStyle = COLORS.YELLOW;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, zombie.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }

      const sprite =
        zombie.zombieType === 'Normal'
          ? sprites.normal
          : zombie.zombieType === 'Runner'
            ? sprites.runner
            : sprites.tank;

      if (sprite) {
        ctx.drawImage(
          sprite,
          cx - zombie.spriteSize / 2,
          cy - zombie.spriteSize / 2,
          zombie.spriteSize,
          zombie.spriteSize
        );
      } else {
        ctx.fillStyle = zombie.color;
        ctx.beginPath();
        ctx.arc(cx, cy, zombie.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = COLORS.WHITE;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (this.activePlayMs < zombie.hitFlashUntil) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, zombie.radius + 2, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Zombie health bar
      const barW = zombie.radius * 2;
      const barH = 6;
      const barX = Math.round(zombie.x - zombie.radius);
      const barY = Math.round(zombie.y - zombie.radius - 12);
      ctx.fillStyle = '#461414';
      ctx.fillRect(barX, barY, barW, barH);

      const ratio = Math.max(0, Math.min(1, zombie.health / zombie.maxHealth));
      const curW = Math.floor(barW * ratio);
      if (curW > 0) {
        ctx.fillStyle = zombie.isElite ? '#fac337' : '#46e65a';
        ctx.fillRect(barX, barY, curW, barH);
      }
    }

    // Player
    if (this.player) {
      const px = Math.round(this.player.x);
      const py = Math.round(this.player.y);

      const playerSprite =
        this.player.characterType === 'Soldier' ? sprites.soldier : null;

      if (playerSprite) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(this.player.angle);
        ctx.drawImage(
          playerSprite,
          -this.player.width / 2,
          -this.player.height / 2,
          this.player.width,
          this.player.height
        );
        ctx.restore();
      } else {
        ctx.fillStyle = this.player.accent;
        ctx.beginPath();
        ctx.arc(px, py, this.player.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      if (this.player.shield > 0) {
        ctx.strokeStyle = COLORS.CYAN;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, this.player.radius + 8, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (this.activePlayMs < this.player.dashUntil) {
        ctx.strokeStyle = COLORS.CYAN;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, this.player.radius + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Particles & floating texts
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(Math.round(p.x), Math.round(p.y), p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }

    // HUD: Health Bar
    if (this.player) {
      const hx = 25;
      const hy = 25;
      const hw = 240;
      const hh = 24;

      this.drawRoundRect(ctx, hx, hy, hw, hh, 5, '#4b191e');
      const hpRatio = Math.max(0, Math.min(1, this.player.health / this.player.maxHealth));
      if (hpRatio > 0) {
        this.drawRoundRect(
          ctx,
          hx,
          hy,
          Math.floor(hw * hpRatio),
          hh,
          5,
          hpRatio > 0.3 ? COLORS.GREEN : COLORS.RED
        );
      }
      this.strokeRoundRect(ctx, hx, hy, hw, hh, 5, COLORS.WHITE, 2);

      let healthLabel = `Health: ${Math.floor(this.player.health)}/${this.player.maxHealth}`;
      if (this.player.shield > 0) {
        healthLabel += `  (+${Math.floor(this.player.shield)} Shield)`;
      }
      ctx.fillStyle = COLORS.WHITE;
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(healthLabel, hx, hy + 31);

      // Dash cooldown bar
      const dx = 285;
      const dy = 25;
      const dw = 140;
      const dh = 24;
      const dashRatio = this.getDashProgress();
      this.drawRoundRect(ctx, dx, dy, dw, dh, 5, COLORS.PANEL);
      if (dashRatio > 0) {
        this.drawRoundRect(
          ctx,
          dx,
          dy,
          Math.floor(dw * dashRatio),
          dh,
          5,
          dashRatio >= 1 ? COLORS.CYAN : COLORS.BLUE
        );
      }
      this.strokeRoundRect(ctx, dx, dy, dw, dh, 5, COLORS.BORDER, 2);
      ctx.fillStyle = COLORS.WHITE;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dashRatio >= 1 ? 'DASH READY' : 'RECHARGING', dx + dw / 2, dy + dh / 2);

      // Active buffs & combo (top-right)
      const activeBuffs: Array<[string, string]> = [];
      if (this.activePlayMs < this.player.rapidFireUntil) {
        const secs = (this.player.rapidFireUntil - this.activePlayMs) / 1000;
        activeBuffs.push([`RAPID FIRE ${secs.toFixed(1)}s`, COLORS.YELLOW]);
      }
      if (this.activePlayMs < this.player.spreadShotUntil) {
        const secs = (this.player.spreadShotUntil - this.activePlayMs) / 1000;
        activeBuffs.push([`SPREAD SHOT ${secs.toFixed(1)}s`, COLORS.PURPLE]);
      }
      if (this.comboCount >= 2 && this.activePlayMs < this.comboExpiresAt) {
        const mult = Math.min(5, 1 + Math.floor(this.comboCount / 3));
        activeBuffs.push([`COMBO ${this.comboCount} (x${mult})`, COLORS.ORANGE]);
      }

      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      activeBuffs.forEach(([label, color], idx) => {
        ctx.fillStyle = color;
        ctx.fillText(label, SCREEN_WIDTH - 25, 25 + idx * 26);
      });
    }

    // Stats line
    const scrapValue = this.player ? this.player.scrap : 0;
    ctx.fillStyle = COLORS.WHITE;
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(
      `Player: ${this.playerName}   Wave: ${this.wave}   Score: ${this.score}   Kills: ${this.kills}   Scrap: ${scrapValue}   Zombies left: ${this.zombies.length}`,
      25,
      90
    );

    // Controls hint
    ctx.fillStyle = COLORS.GREY;
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      'WASD: Move | Mouse: Aim & Shoot | Space/Shift: Dash | P: Pause',
      SCREEN_WIDTH / 2,
      SCREEN_HEIGHT - 15
    );

    // Damage vignette
    if (this.activePlayMs < this.damageVignetteUntil) {
      ctx.strokeStyle = COLORS.RED;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, SCREEN_WIDTH - 8, SCREEN_HEIGHT - 8);
    }

    // Custom crosshair
    if (showCrosshair) {
      ctx.strokeStyle = COLORS.CYAN;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(mouseX, mouseY, 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = COLORS.WHITE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mouseX - 13, mouseY);
      ctx.lineTo(mouseX - 5, mouseY);
      ctx.moveTo(mouseX + 5, mouseY);
      ctx.lineTo(mouseX + 13, mouseY);
      ctx.moveTo(mouseX, mouseY - 13);
      ctx.lineTo(mouseX, mouseY - 5);
      ctx.moveTo(mouseX, mouseY + 5);
      ctx.lineTo(mouseX, mouseY + 13);
      ctx.stroke();
    }
  }

  private drawRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string
  ) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  private strokeRoundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    stroke: string,
    lineWidth: number
  ) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
  }
}
