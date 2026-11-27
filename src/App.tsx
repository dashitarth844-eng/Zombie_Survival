import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CHARACTER_ARCHETYPES,
  COLORS,
  CharacterType,
  Difficulty,
  GameRecord,
  LeaderboardFilter,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  ScreenName,
  StatsSummary,
  UpgradeKey,
} from './types';
import { GameWorld, InputState } from './engine/gameWorld';
import { WebAudioManager } from './engine/audioManager';

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins > 0) {
    return `${mins}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

function brightenHex(hex: string, amount = 25): string {
  const clean = hex.replace('#', '');
  const r = Math.min(255, parseInt(clean.slice(0, 2), 16) + amount);
  const g = Math.min(255, parseInt(clean.slice(2, 4), 16) + amount);
  const b = Math.min(255, parseInt(clean.slice(4, 6), 16) + amount);
  return `rgb(${r}, ${g}, ${b})`;
}

interface GameButtonProps {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
  textColor?: string;
  fontSize?: number;
  enabled?: boolean;
  onClick: () => void;
}

const GameButton: React.FC<GameButtonProps> = ({
  label,
  x,
  y,
  width,
  height,
  color = COLORS.BLUE,
  textColor = COLORS.WHITE,
  fontSize = 21,
  enabled = true,
  onClick,
}) => {
  const [hovered, setHovered] = useState(false);
  const bg = !enabled ? COLORS.DISABLED_BG : hovered ? brightenHex(color) : color;
  const fg = enabled ? textColor : COLORS.GREY;

  return (
    <button
      type="button"
      disabled={!enabled}
      onClick={enabled ? onClick : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width,
        height,
        backgroundColor: bg,
        color: fg,
        border: `2px solid ${COLORS.BORDER}`,
        borderRadius: 10,
        fontSize,
        fontWeight: 600,
        cursor: enabled ? 'pointer' : 'not-allowed',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        outline: 'none',
        transition: 'background-color 80ms ease',
      }}
    >
      {label}
    </button>
  );
};

const GridBackground: React.FC<{ children?: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      position: 'relative',
      width: SCREEN_WIDTH,
      height: SCREEN_HEIGHT,
      backgroundColor: COLORS.DARK,
      backgroundImage: `linear-gradient(to right, ${COLORS.GRID} 1px, transparent 1px), linear-gradient(to bottom, ${COLORS.GRID} 1px, transparent 1px)`,
      backgroundSize: '50px 50px',
      overflow: 'hidden',
    }}
  >
    {children}
  </div>
);

export default function App() {
  const [screen, setScreen] = useState<ScreenName>('menu');
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('Easy');
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterType>('Soldier');
  const [nameInput, setNameInput] = useState('Player');
  const [leaderboardFilter, setLeaderboardFilter] = useState<LeaderboardFilter>('All');
  const [leaderboardRecords, setLeaderboardRecords] = useState<GameRecord[]>([]);
  const [statsSummary, setStatsSummary] = useState<StatsSummary>({
    totalGames: 0,
    bestScore: 0,
    totalKills: 0,
    bestWave: 0,
  });
  const [exitNotice, setExitNotice] = useState(false);
  const [stageScale, setStageScale] = useState(1);
  const [settingsReturnScreen, setSettingsReturnScreen] = useState<'menu' | 'paused'>('menu');
  const [musicVolume, setMusicVolume] = useState(0.65);
  const [sfxVolume, setSfxVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);

  // Sync UI state snapshot for React screens (wave_complete, game_over)
  const [, setUiTick] = useState(0);

  const worldRef = useRef<GameWorld>(new GameWorld());
  const audioRef = useRef<WebAudioManager>(new WebAudioManager());
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<InputState>({
    keys: new Set<string>(),
    mouseX: SCREEN_WIDTH / 2,
    mouseY: SCREEN_HEIGHT / 2,
    mouseDown: false,
  });
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const world = worldRef.current;
    const audio = audioRef.current;
    world.onSfx = (key) => audio.playSfx(key);
    world.onBossStateChange = (isBoss) => {
      audio.playMusic(isBoss ? 'boss' : 'gameplay');
    };

    const unlockAudio = () => {
      audio.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      audio.stopMusic();
    };
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (
      screen === 'menu' ||
      screen === 'difficulty' ||
      screen === 'zombie_info' ||
      screen === 'player_setup' ||
      screen === 'leaderboard'
    ) {
      audio.playMusic('menu');
    } else if (screen === 'paused') {
      audio.pauseMusic();
    }
  }, [screen]);

  // Responsive viewport scaling keeping exact 1280x720 aspect ratio
  useEffect(() => {
    const updateScale = () => {
      const sx = window.innerWidth / SCREEN_WIDTH;
      const sy = window.innerHeight / SCREEN_HEIGHT;
      setStageScale(Math.min(sx, sy));
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  const fetchLeaderboard = useCallback(async (filter: LeaderboardFilter) => {
    try {
      const res = await fetch(
        `/api/leaderboard?difficulty=${encodeURIComponent(filter)}&limit=10`
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.summary) setStatsSummary(data.summary);
      if (Array.isArray(data.records)) setLeaderboardRecords(data.records);
    } catch {
      // Keep existing state if request fails
    }
  }, []);

  useEffect(() => {
    if (screen === 'leaderboard') {
      fetchLeaderboard(leaderboardFilter);
    }
  }, [screen, leaderboardFilter, fetchLeaderboard]);

  const saveCurrentGame = useCallback(async () => {
    const world = worldRef.current;
    if (world.gameSaved) return;
    world.gameSaved = true;

    const survivalSeconds = Math.max(0, Math.floor(world.activePlayMs / 1000));
    try {
      await fetch('/api/games', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          player_name: world.playerName,
          difficulty: world.selectedDifficulty,
          wave_reached: world.wave,
          score: world.score,
          zombies_killed: world.kills,
          survival_seconds: survivalSeconds,
        }),
      });
    } catch {
      // Ignore network errors on save
    }
  }, []);

  const beginGame = useCallback(() => {
    audioRef.current.stopMusic();
    worldRef.current.beginGame(nameInput, selectedCharacter, selectedDifficulty);
    setScreen('loading');
  }, [nameInput, selectedCharacter, selectedDifficulty]);

  // Loading screen 1000ms timer
  useEffect(() => {
    if (screen !== 'loading') return;
    const timer = window.setTimeout(() => {
      worldRef.current.startWave();
      setScreen('game');
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [screen]);

  // Game loop (60 FPS fixed step matching Pygame clock.tick(60))
  useEffect(() => {
    if (screen !== 'game' && screen !== 'paused') return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (screen === 'paused') {
      worldRef.current.render(
        ctx,
        inputRef.current.mouseX,
        inputRef.current.mouseY,
        false
      );
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;
    const FIXED_STEP = 1000 / 60;

    const loop = (now: number) => {
      const elapsed = Math.min(100, now - lastTime);
      lastTime = now;
      accumulator += elapsed;

      let steps = 0;
      while (accumulator >= FIXED_STEP && steps < 5) {
        const result = worldRef.current.stepFrame(FIXED_STEP, inputRef.current);
        accumulator -= FIXED_STEP;
        steps++;

        if (result === 'game_over') {
          worldRef.current.render(
            ctx,
            inputRef.current.mouseX,
            inputRef.current.mouseY,
            false
          );
          audioRef.current.playSfx('player_death');
          audioRef.current.stopMusic();
          saveCurrentGame();
          setUiTick((t) => t + 1);
          setScreen('game_over');
          return;
        }
        if (result === 'wave_complete') {
          worldRef.current.render(
            ctx,
            inputRef.current.mouseX,
            inputRef.current.mouseY,
            false
          );
          audioRef.current.playSfx('wave_complete');
          audioRef.current.playMusic('gameplay');
          setUiTick((t) => t + 1);
          setScreen('wave_complete');
          return;
        }
      }

      worldRef.current.render(
        ctx,
        inputRef.current.mouseX,
        inputRef.current.mouseY,
        true
      );
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [screen, saveCurrentGame]);

  // Keyboard handling matching main.py
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      inputRef.current.keys.add(e.code);

      const inputFocused =
        document.activeElement !== null &&
        document.activeElement === nameInputRef.current;

      if (e.code === 'Escape') {
        if (screen === 'game') setScreen('paused');
        else if (screen === 'paused') {
          audioRef.current.resumeMusic();
          setScreen('game');
        } else if (screen === 'audio_settings') {
          setScreen(settingsReturnScreen);
        } else if (screen === 'zombie_info') setScreen('difficulty');
        else if (screen === 'player_setup') setScreen('zombie_info');
        else if (screen === 'difficulty') setScreen('menu');
        else if (screen === 'leaderboard') setScreen('menu');
        return;
      }

      if (screen === 'audio_settings') {
        if (e.code === 'KeyM') {
          const nextMuted = audioRef.current.toggleMute();
          setMuted(nextMuted);
          audioRef.current.playSfx('menu_click');
        }
      } else if (screen === 'player_setup') {
        if (inputFocused) {
          if (e.code === 'Enter') {
            nameInputRef.current?.blur();
          }
          return;
        }
        if (e.code === 'KeyC') {
          setSelectedCharacter((prev) => (prev === 'Soldier' ? 'Survivor' : 'Soldier'));
        } else if (e.code === 'Enter') {
          beginGame();
        }
      } else if (screen === 'zombie_info') {
        if (e.code === 'Enter') {
          setScreen('player_setup');
        }
      } else if (screen === 'game') {
        if (e.code === 'KeyP') {
          setScreen('paused');
        } else if (e.code === 'KeyQ') {
          worldRef.current.resetGame();
          setScreen('menu');
        } else if (
          e.code === 'Space' ||
          e.code === 'ShiftLeft' ||
          e.code === 'ShiftRight'
        ) {
          e.preventDefault();
          worldRef.current.tryDash(inputRef.current);
        }
      } else if (screen === 'paused') {
        if (e.code === 'KeyP') {
          audioRef.current.resumeMusic();
          setScreen('game');
        } else if (e.code === 'KeyQ') {
          worldRef.current.resetGame();
          setScreen('menu');
        }
      } else if (screen === 'wave_complete') {
        if (e.code === 'KeyC') {
          worldRef.current.wave += 1;
          worldRef.current.startWave();
          setScreen('game');
        } else if (e.code === 'KeyM') {
          worldRef.current.resetGame();
          setScreen('menu');
        }
      } else if (screen === 'game_over') {
        if (e.code === 'KeyR') {
          worldRef.current.resetGame();
          setScreen('difficulty');
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      inputRef.current.keys.delete(e.code);
    };

    const onBlur = () => {
      inputRef.current.keys.clear();
      inputRef.current.mouseDown = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screen, beginGame, settingsReturnScreen]);

  const updateMousePos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * SCREEN_WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * SCREEN_HEIGHT;
    inputRef.current.mouseX = Math.max(0, Math.min(SCREEN_WIDTH, x));
    inputRef.current.mouseY = Math.max(0, Math.min(SCREEN_HEIGHT, y));
  };

  const getEnemyDamageForDifficulty = (diff: Difficulty) => {
    if (diff === 'Easy') return 1;
    if (diff === 'Medium') return 3;
    return 5;
  };

  const world = worldRef.current;
  const archetype = CHARACTER_ARCHETYPES[selectedCharacter];

  const upgradeSpecs: Array<{ key: UpgradeKey; title: string; color: string }> = [
    { key: 'damage', title: 'DAMAGE +5', color: COLORS.RED },
    { key: 'fire_rate', title: 'FIRE RATE +12%', color: COLORS.YELLOW },
    { key: 'health', title: 'HEAL +30 & +10 HP', color: COLORS.GREEN },
    { key: 'speed', title: 'MOVE SPEED +0.4', color: COLORS.CYAN },
  ];

  const filterOptions: LeaderboardFilter[] = ['All', 'Easy', 'Medium', 'Hard', 'Extreme'];

  return (
    <div
      style={{
        width: '100vw',
        height: '100vh',
        backgroundColor: COLORS.BLACK,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: SCREEN_WIDTH,
          height: SCREEN_HEIGHT,
          transform: `scale(${stageScale})`,
          transformOrigin: 'center center',
          position: 'relative',
          flexShrink: 0,
        }}
      >
        {screen === 'menu' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 145,
                width: '100%',
                textAlign: 'center',
                fontSize: 58,
                fontWeight: 800,
                color: COLORS.RED,
                letterSpacing: 1,
              }}
            >
              ZOMBIE SURVIVAL
            </div>
            <div
              style={{
                position: 'absolute',
                top: 215,
                width: '100%',
                textAlign: 'center',
                fontSize: 28,
                fontWeight: 600,
                color: COLORS.GREY,
              }}
            >
              A 2D Top-Down Survival Shooter
            </div>

            <GameButton
              label="START GAME"
              x={SCREEN_WIDTH / 2 - 130}
              y={300}
              width={260}
              height={55}
              color={COLORS.GREEN}
              onClick={() => {
                audioRef.current.playSfx('menu_click');
                setExitNotice(false);
                setScreen('difficulty');
              }}
            />
            <GameButton
              label="LEADERBOARD"
              x={SCREEN_WIDTH / 2 - 130}
              y={375}
              width={260}
              height={55}
              color={COLORS.BLUE}
              onClick={() => {
                audioRef.current.playSfx('menu_click');
                setExitNotice(false);
                setScreen('leaderboard');
              }}
            />
            <GameButton
              label="AUDIO SETTINGS"
              x={SCREEN_WIDTH / 2 - 130}
              y={450}
              width={260}
              height={55}
              color={COLORS.PANEL}
              onClick={() => {
                audioRef.current.playSfx('menu_click');
                setExitNotice(false);
                setSettingsReturnScreen('menu');
                setScreen('audio_settings');
              }}
            />
            <GameButton
              label="EXIT"
              x={SCREEN_WIDTH / 2 - 130}
              y={525}
              width={260}
              height={55}
              color={COLORS.RED}
              onClick={() => {
                audioRef.current.playSfx('menu_click');
                setExitNotice(true);
              }}
            />

            {exitNotice && (
              <div
                style={{
                  position: 'absolute',
                  top: 600,
                  width: '100%',
                  textAlign: 'center',
                  fontSize: 18,
                  color: COLORS.GREY,
                }}
              >
                Session ended. Click START GAME to play again.
              </div>
            )}
          </GridBackground>
        )}

        {screen === 'audio_settings' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 78,
                width: '100%',
                textAlign: 'center',
                fontSize: 54,
                fontWeight: 800,
                color: COLORS.CYAN,
              }}
            >
              AUDIO SETTINGS
            </div>
            <div
              style={{
                position: 'absolute',
                top: 150,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.GREY,
              }}
            >
              Adjust horror ambience and combat sound levels
            </div>

            <div
              style={{
                position: 'absolute',
                left: SCREEN_WIDTH / 2 - 280,
                top: 225,
                width: 560,
                height: 305,
                backgroundColor: COLORS.PANEL,
                border: `2px solid ${COLORS.BORDER}`,
                borderRadius: 14,
                padding: '28px 70px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: 21, fontWeight: 600, color: COLORS.WHITE, marginBottom: 10 }}>
                  Music Volume: {Math.round(musicVolume * 100)}%
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(musicVolume * 100)}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100;
                    setMusicVolume(v);
                    audioRef.current.setMusicVolume(v);
                  }}
                  style={{ width: '100%', accentColor: COLORS.PURPLE, cursor: 'pointer' }}
                />
              </div>

              <div>
                <div style={{ fontSize: 21, fontWeight: 600, color: COLORS.WHITE, marginBottom: 10 }}>
                  Sound Effects Volume: {Math.round(sfxVolume * 100)}%
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(sfxVolume * 100)}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100;
                    setSfxVolume(v);
                    audioRef.current.setSfxVolume(v);
                  }}
                  style={{ width: '100%', accentColor: COLORS.CYAN, cursor: 'pointer' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => {
                    const nextMuted = audioRef.current.toggleMute();
                    setMuted(nextMuted);
                    if (!nextMuted) audioRef.current.playSfx('menu_click');
                  }}
                  style={{
                    width: 280,
                    height: 52,
                    backgroundColor: muted ? COLORS.RED : COLORS.GREEN,
                    color: COLORS.WHITE,
                    border: `2px solid ${COLORS.BORDER}`,
                    borderRadius: 10,
                    fontSize: 20,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {muted ? 'SOUND: MUTED (M)' : 'SOUND: ON (M)'}
                </button>
              </div>
            </div>

            <GameButton
              label="BACK"
              x={SCREEN_WIDTH / 2 - 130}
              y={575}
              width={260}
              height={52}
              color={COLORS.BLUE}
              onClick={() => {
                audioRef.current.playSfx('menu_click');
                setScreen(settingsReturnScreen);
              }}
            />
          </GridBackground>
        )}

        {screen === 'difficulty' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 135,
                width: '100%',
                textAlign: 'center',
                fontSize: 56,
                fontWeight: 800,
                color: COLORS.YELLOW,
              }}
            >
              SELECT DIFFICULTY
            </div>
            <div
              style={{
                position: 'absolute',
                top: 215,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.GREY,
              }}
            >
              Choose your survival challenge
            </div>

            <GameButton
              label="EASY"
              x={220}
              y={330}
              width={180}
              height={60}
              color={COLORS.GREEN}
              onClick={() => {
                setSelectedDifficulty('Easy');
                setScreen('zombie_info');
              }}
            />
            <GameButton
              label="MEDIUM"
              x={440}
              y={330}
              width={180}
              height={60}
              color={COLORS.YELLOW}
              onClick={() => {
                setSelectedDifficulty('Medium');
                setScreen('zombie_info');
              }}
            />
            <GameButton
              label="HARD"
              x={660}
              y={330}
              width={180}
              height={60}
              color={COLORS.RED}
              onClick={() => {
                setSelectedDifficulty('Hard');
                setScreen('zombie_info');
              }}
            />
            <GameButton
              label="EXTREME"
              x={880}
              y={330}
              width={180}
              height={60}
              color={COLORS.EXTREME_RED}
              onClick={() => {
                setSelectedDifficulty('Extreme');
                setScreen('zombie_info');
              }}
            />
            <GameButton
              label="BACK"
              x={30}
              y={30}
              width={130}
              height={45}
              color={COLORS.PANEL}
              onClick={() => setScreen('menu')}
            />
          </GridBackground>
        )}

        {screen === 'zombie_info' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 32,
                width: '100%',
                textAlign: 'center',
                fontSize: 54,
                fontWeight: 800,
                color: COLORS.RED,
              }}
            >
              KNOW YOUR ENEMIES
            </div>
            <div
              style={{
                position: 'absolute',
                top: 102,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                fontWeight: 600,
                color: COLORS.YELLOW,
              }}
            >
              Difficulty: {selectedDifficulty}
            </div>

            {[
              {
                title: 'NORMAL ZOMBIE',
                img: '/assets/zombies/normal.png',
                size: 100,
                desc: 'Balanced movement',
                hp: 'Health: 100',
                spd: 'Speed: Normal',
              },
              {
                title: 'RUNNER ZOMBIE',
                img: '/assets/zombies/runner.png',
                size: 100,
                desc: 'Fast and dangerous',
                hp: 'Health: 60',
                spd: 'Speed: High',
              },
              {
                title: 'TANK ZOMBIE',
                img: '/assets/zombies/tank.png',
                size: 120,
                desc: 'Slow but powerful',
                hp: 'Health: 250',
                spd: 'Speed: Low',
              },
            ].map((card, index) => {
              const cardW = 320;
              const gap = 30;
              const startX = (SCREEN_WIDTH - (cardW * 3 + gap * 2)) / 2;
              const x = startX + index * (cardW + gap);
              return (
                <div
                  key={card.title}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: 165,
                    width: cardW,
                    height: 280,
                    backgroundColor: COLORS.PANEL,
                    border: `2px solid ${COLORS.BORDER}`,
                    borderRadius: 14,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    paddingTop: 18,
                  }}
                >
                  <div style={{ fontSize: 26, fontWeight: 700, color: COLORS.WHITE }}>
                    {card.title}
                  </div>
                  <div
                    style={{
                      height: 112,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <img
                      src={card.img}
                      alt={card.title}
                      style={{
                        width: card.size,
                        height: card.size,
                        objectFit: 'contain',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 17, color: COLORS.GREY, marginBottom: 6 }}>
                    {card.desc}
                  </div>
                  <div style={{ fontSize: 17, color: COLORS.WHITE, marginBottom: 6 }}>
                    {card.hp}
                  </div>
                  <div style={{ fontSize: 17, color: COLORS.WHITE }}>{card.spd}</div>
                </div>
              );
            })}

            <div
              style={{
                position: 'absolute',
                top: 488,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                fontWeight: 600,
                color: COLORS.YELLOW,
              }}
            >
              Enemy damage per attack: {getEnemyDamageForDifficulty(selectedDifficulty)} HP
            </div>
            <div
              style={{
                position: 'absolute',
                top: 525,
                width: '100%',
                textAlign: 'center',
                fontSize: 17,
                color: COLORS.GREY,
              }}
            >
              Collect power-ups &amp; press SPACE/SHIFT to dash!
            </div>

            <GameButton
              label="CONTINUE"
              x={SCREEN_WIDTH / 2 - 120}
              y={590}
              width={240}
              height={55}
              color={COLORS.GREEN}
              onClick={() => setScreen('player_setup')}
            />
            <GameButton
              label="BACK"
              x={30}
              y={30}
              width={120}
              height={45}
              color={COLORS.PANEL}
              onClick={() => setScreen('difficulty')}
            />
          </GridBackground>
        )}

        {screen === 'player_setup' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 85,
                width: '100%',
                textAlign: 'center',
                fontSize: 56,
                fontWeight: 800,
                color: COLORS.CYAN,
              }}
            >
              PLAYER SETUP
            </div>
            <div
              style={{
                position: 'absolute',
                top: 165,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.GREY,
              }}
            >
              Enter your name and choose your survivor class
            </div>

            <div
              style={{
                position: 'absolute',
                left: 390,
                top: 245,
                fontSize: 22,
                fontWeight: 600,
                color: COLORS.WHITE,
              }}
            >
              Player Name:
            </div>

            <input
              ref={nameInputRef}
              type="text"
              maxLength={18}
              value={nameInput}
              placeholder="Type your name..."
              onChange={(e) => setNameInput(e.target.value)}
              style={{
                position: 'absolute',
                left: 570,
                top: 235,
                width: 320,
                height: 48,
                backgroundColor: COLORS.PANEL,
                color: COLORS.WHITE,
                border: `2px solid ${COLORS.BORDER}`,
                borderRadius: 8,
                padding: '0 12px',
                fontSize: 18,
                outline: 'none',
              }}
            />

            <GameButton
              label={`Character: ${selectedCharacter} (C to change)`}
              x={SCREEN_WIDTH / 2 - 210}
              y={315}
              width={420}
              height={50}
              color={COLORS.PANEL}
              onClick={() =>
                setSelectedCharacter((prev) => (prev === 'Soldier' ? 'Survivor' : 'Soldier'))
              }
            />

            <div
              style={{
                position: 'absolute',
                left: SCREEN_WIDTH / 2 - 260,
                top: 382,
                width: 520,
                height: 110,
                backgroundColor: COLORS.PANEL,
                border: `2px solid ${archetype.accent}`,
                borderRadius: 10,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
              }}
            >
              <div style={{ fontSize: 21, fontWeight: 600, color: archetype.accent }}>
                {archetype.description}
              </div>
              <div style={{ fontSize: 17, color: COLORS.WHITE }}>
                HP: {archetype.max_health} &nbsp; | &nbsp; Speed: {archetype.speed} &nbsp; | &nbsp;
                Damage: {archetype.bullet_damage} &nbsp; | &nbsp; Fire Rate:{' '}
                {archetype.shoot_cooldown}ms
              </div>
            </div>

            <GameButton
              label="START SURVIVING"
              x={SCREEN_WIDTH / 2 - 140}
              y={525}
              width={280}
              height={55}
              color={COLORS.GREEN}
              onClick={beginGame}
            />
            <GameButton
              label="BACK"
              x={30}
              y={30}
              width={120}
              height={45}
              color={COLORS.PANEL}
              onClick={() => setScreen('zombie_info')}
            />
          </GridBackground>
        )}

        {screen === 'loading' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: SCREEN_HEIGHT / 2 - 75,
                width: '100%',
                textAlign: 'center',
                fontSize: 54,
                fontWeight: 800,
                color: COLORS.RED,
              }}
            >
              PREPARING THE APOCALYPSE...
            </div>
            <div
              style={{
                position: 'absolute',
                top: SCREEN_HEIGHT / 2 + 5,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.GREY,
              }}
            >
              Get ready to survive!
            </div>
          </GridBackground>
        )}

        {(screen === 'game' || screen === 'paused') && (
          <div style={{ position: 'relative', width: SCREEN_WIDTH, height: SCREEN_HEIGHT }}>
            <canvas
              ref={canvasRef}
              width={SCREEN_WIDTH}
              height={SCREEN_HEIGHT}
              onMouseMove={updateMousePos}
              onMouseDown={(e) => {
                if (e.button === 0 && screen === 'game') {
                  updateMousePos(e);
                  inputRef.current.mouseDown = true;
                  worldRef.current.firePlayerWeapon(
                    inputRef.current.mouseX,
                    inputRef.current.mouseY
                  );
                }
              }}
              onMouseUp={(e) => {
                if (e.button === 0) {
                  inputRef.current.mouseDown = false;
                }
              }}
              onMouseLeave={() => {
                inputRef.current.mouseDown = false;
              }}
              style={{
                display: 'block',
                width: SCREEN_WIDTH,
                height: SCREEN_HEIGHT,
                cursor: screen === 'game' ? 'none' : 'default',
              }}
            />

            {screen === 'paused' && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: 'rgba(0, 0, 0, 0.725)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 185,
                    width: '100%',
                    textAlign: 'center',
                    fontSize: 56,
                    fontWeight: 800,
                    color: COLORS.YELLOW,
                  }}
                >
                  PAUSED
                </div>
                <GameButton
                  label="RESUME"
                  x={SCREEN_WIDTH / 2 - 130}
                  y={310}
                  width={260}
                  height={55}
                  color={COLORS.GREEN}
                  onClick={() => {
                    audioRef.current.playSfx('menu_click');
                    audioRef.current.resumeMusic();
                    setScreen('game');
                  }}
                />
                <GameButton
                  label="AUDIO SETTINGS"
                  x={SCREEN_WIDTH / 2 - 130}
                  y={385}
                  width={260}
                  height={55}
                  color={COLORS.PANEL}
                  onClick={() => {
                    audioRef.current.playSfx('menu_click');
                    setSettingsReturnScreen('paused');
                    setScreen('audio_settings');
                  }}
                />
                <GameButton
                  label="MAIN MENU"
                  x={SCREEN_WIDTH / 2 - 130}
                  y={460}
                  width={260}
                  height={55}
                  color={COLORS.BLUE}
                  onClick={() => {
                    audioRef.current.playSfx('menu_click');
                    worldRef.current.resetGame();
                    setScreen('menu');
                  }}
                />
              </div>
            )}
          </div>
        )}

        {screen === 'wave_complete' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 72,
                width: '100%',
                textAlign: 'center',
                fontSize: 56,
                fontWeight: 800,
                color: COLORS.GREEN,
              }}
            >
              WAVE {world.wave} COMPLETED!
            </div>
            <div
              style={{
                position: 'absolute',
                top: 148,
                width: '100%',
                textAlign: 'center',
                fontSize: 28,
                fontWeight: 600,
                color: COLORS.WHITE,
              }}
            >
              Current score: {world.score} &nbsp; | &nbsp; Scrap available:{' '}
              {world.player ? world.player.scrap : 0}
            </div>
            <div
              style={{
                position: 'absolute',
                top: 205,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.YELLOW,
              }}
            >
              FIELD ARMORY - Upgrade before the next wave (or press C)
            </div>

            {upgradeSpecs.map((spec, idx) => {
              const cardW = 240;
              const gap = 24;
              const startX = (SCREEN_WIDTH - (cardW * 4 + gap * 3)) / 2;
              const x = startX + idx * (cardW + gap);
              const cost = world.getUpgradeCost(spec.key);
              const canAfford = world.player !== null && world.player.scrap >= cost;

              return (
                <div
                  key={spec.key}
                  style={{
                    position: 'absolute',
                    left: x,
                    top: 265,
                    width: cardW,
                    height: 150,
                    backgroundColor: COLORS.PANEL,
                    border: `2px solid ${COLORS.BORDER}`,
                    borderRadius: 12,
                  }}
                >
                  <div
                    style={{
                      marginTop: 20,
                      textAlign: 'center',
                      fontSize: 17,
                      fontWeight: 700,
                      color: spec.color,
                    }}
                  >
                    {spec.title}
                  </div>
                  <div
                    style={{
                      marginTop: 12,
                      textAlign: 'center',
                      fontSize: 16,
                      color: COLORS.GREY,
                    }}
                  >
                    Level {world.upgradeLevels[spec.key]}
                  </div>
                  <GameButton
                    label={`BUY (${cost} Scrap)`}
                    x={20}
                    y={92}
                    width={cardW - 40}
                    height={42}
                    fontSize={16}
                    color={COLORS.BLUE}
                    enabled={canAfford}
                    onClick={() => {
                      if (worldRef.current.applyUpgrade(spec.key)) {
                        setUiTick((t) => t + 1);
                      }
                    }}
                  />
                </div>
              );
            })}

            <GameButton
              label="NEXT WAVE"
              x={SCREEN_WIDTH / 2 - 140}
              y={470}
              width={280}
              height={55}
              color={COLORS.GREEN}
              onClick={() => {
                worldRef.current.wave += 1;
                worldRef.current.startWave();
                setScreen('game');
              }}
            />
            <GameButton
              label="MAIN MENU"
              x={SCREEN_WIDTH / 2 - 140}
              y={545}
              width={280}
              height={55}
              color={COLORS.BLUE}
              onClick={() => {
                worldRef.current.resetGame();
                setScreen('menu');
              }}
            />
          </GridBackground>
        )}

        {screen === 'game_over' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 118,
                width: '100%',
                textAlign: 'center',
                fontSize: 58,
                fontWeight: 800,
                color: COLORS.RED,
              }}
            >
              GAME OVER
            </div>
            <div
              style={{
                position: 'absolute',
                top: 205,
                width: '100%',
                textAlign: 'center',
                fontSize: 30,
                fontWeight: 600,
                color: COLORS.WHITE,
              }}
            >
              Final score: {world.score}
            </div>
            <div
              style={{
                position: 'absolute',
                top: 262,
                width: '100%',
                textAlign: 'center',
                fontSize: 22,
                color: COLORS.GREY,
              }}
            >
              Wave reached: {world.wave} &nbsp; | &nbsp; Zombies defeated: {world.kills} &nbsp; |
              &nbsp; Survived: {formatDuration(Math.floor(world.activePlayMs / 1000))}
            </div>

            <GameButton
              label="PLAY AGAIN"
              x={SCREEN_WIDTH / 2 - 140}
              y={360}
              width={280}
              height={55}
              color={COLORS.GREEN}
              onClick={() => {
                worldRef.current.resetGame();
                setScreen('difficulty');
              }}
            />
            <GameButton
              label="MAIN MENU"
              x={SCREEN_WIDTH / 2 - 140}
              y={435}
              width={280}
              height={55}
              color={COLORS.BLUE}
              onClick={() => {
                worldRef.current.resetGame();
                setScreen('menu');
              }}
            />
          </GridBackground>
        )}

        {screen === 'leaderboard' && (
          <GridBackground>
            <div
              style={{
                position: 'absolute',
                top: 26,
                width: '100%',
                textAlign: 'center',
                fontSize: 52,
                fontWeight: 800,
                color: COLORS.YELLOW,
              }}
            >
              LEADERBOARD
            </div>
            <div
              style={{
                position: 'absolute',
                top: 94,
                width: '100%',
                textAlign: 'center',
                fontSize: 17,
                color: COLORS.GREY,
              }}
            >
              Total Runs: {statsSummary.totalGames} &nbsp; | &nbsp; High Score:{' '}
              {statsSummary.bestScore} &nbsp; | &nbsp; Best Wave: {statsSummary.bestWave} &nbsp; |
              &nbsp; Total Kills: {statsSummary.totalKills}
            </div>

            {filterOptions.map((diffName, idx) => {
              const tabW = 110;
              const tabGap = 14;
              const tabsStartX =
                (SCREEN_WIDTH -
                  (tabW * filterOptions.length + tabGap * (filterOptions.length - 1))) /
                2;
              const tx = tabsStartX + idx * (tabW + tabGap);
              const isActive = leaderboardFilter === diffName;
              return (
                <GameButton
                  key={diffName}
                  label={diffName.toUpperCase()}
                  x={tx}
                  y={132}
                  width={tabW}
                  height={34}
                  fontSize={15}
                  color={isActive ? COLORS.BLUE : COLORS.PANEL}
                  onClick={() => setLeaderboardFilter(diffName)}
                />
              );
            })}

            {[
              { label: 'Rank', x: 90 },
              { label: 'Player', x: 220 },
              { label: 'Difficulty', x: 480 },
              { label: 'Wave', x: 670 },
              { label: 'Score', x: 800 },
              { label: 'Kills', x: 940 },
              { label: 'Time', x: 1080 },
            ].map((col) => (
              <div
                key={col.label}
                style={{
                  position: 'absolute',
                  left: col.x,
                  top: 190,
                  fontSize: 21,
                  fontWeight: 700,
                  color: COLORS.CYAN,
                }}
              >
                {col.label}
              </div>
            ))}

            {leaderboardRecords.length === 0 ? (
              <div
                style={{
                  position: 'absolute',
                  top: 300,
                  width: '100%',
                  textAlign: 'center',
                  fontSize: 21,
                  color: COLORS.GREY,
                }}
              >
                No saved games yet for this filter. Complete a game first.
              </div>
            ) : (
              leaderboardRecords.map((record, index) => {
                const y = 235 + index * 38;
                const cells = [
                  { val: String(index + 1), x: 90 },
                  { val: record.player_name.slice(0, 16), x: 220 },
                  { val: record.difficulty, x: 480 },
                  { val: String(record.wave_reached), x: 670 },
                  { val: String(record.score), x: 800 },
                  { val: String(record.zombies_killed), x: 940 },
                  { val: formatDuration(record.survival_seconds), x: 1080 },
                ];
                return cells.map((cell, ci) => (
                  <div
                    key={`${index}-${ci}`}
                    style={{
                      position: 'absolute',
                      left: cell.x,
                      top: y,
                      fontSize: 17,
                      color: COLORS.WHITE,
                    }}
                  >
                    {cell.val}
                  </div>
                ));
              })
            )}

            <GameButton
              label="BACK TO MENU"
              x={SCREEN_WIDTH / 2 - 140}
              y={635}
              width={280}
              height={50}
              color={COLORS.BLUE}
              onClick={() => setScreen('menu')}
            />
          </GridBackground>
        )}
      </div>
    </div>
  );
}
