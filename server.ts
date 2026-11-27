import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface GameRecord {
  id: number;
  player_name: string;
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Extreme';
  wave_reached: number;
  score: number;
  zombies_killed: number;
  survival_seconds: number;
  played_at: string;
}

// Seeded with existing records from the imported SQLite database (database/game_stats.db)
const gameHistory: GameRecord[] = [
  { id: 1, player_name: 'Player', difficulty: 'Hard', wave_reached: 3, score: 10, zombies_killed: 10, survival_seconds: 40, played_at: '2026-10-12 22:06:45' },
  { id: 2, player_name: 'Hitarth', difficulty: 'Medium', wave_reached: 1, score: 0, zombies_killed: 0, survival_seconds: 22, played_at: '2026-10-14 13:19:47' },
  { id: 3, player_name: 'fan', difficulty: 'Medium', wave_reached: 2, score: 4, zombies_killed: 4, survival_seconds: 49, played_at: '2026-10-14 13:42:35' },
  { id: 4, player_name: 'Hitarth', difficulty: 'Extreme', wave_reached: 1, score: 0, zombies_killed: 0, survival_seconds: 11, played_at: '2026-11-12 11:08:40' },
  { id: 5, player_name: 'Butkii', difficulty: 'Extreme', wave_reached: 2, score: 5, zombies_killed: 5, survival_seconds: 53, played_at: '2026-11-12 11:25:30' },
  { id: 6, player_name: 'Player', difficulty: 'Extreme', wave_reached: 2, score: 4, zombies_killed: 4, survival_seconds: 58, played_at: '2026-11-12 12:44:13' },
  { id: 7, player_name: 'Hitarth', difficulty: 'Medium', wave_reached: 2, score: 6, zombies_killed: 4, survival_seconds: 19, played_at: '2026-11-17 22:30:50' },
  { id: 8, player_name: 'Hitarth', difficulty: 'Extreme', wave_reached: 1, score: 0, zombies_killed: 0, survival_seconds: 12, played_at: '2026-11-17 22:31:14' },
  { id: 9, player_name: 'Hitarth', difficulty: 'Extreme', wave_reached: 1, score: 0, zombies_killed: 0, survival_seconds: 10, played_at: '2026-11-17 22:31:37' },
];

let nextId = 10;

const VALID_DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard', 'Extreme']);

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json());

  app.get('/api/leaderboard', (req, res) => {
    const difficulty = typeof req.query.difficulty === 'string' ? req.query.difficulty : 'All';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 10;

    const filtered =
      difficulty && difficulty !== 'All'
        ? gameHistory.filter((row) => row.difficulty === difficulty)
        : [...gameHistory];

    filtered.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.wave_reached !== a.wave_reached) return b.wave_reached - a.wave_reached;
      return b.survival_seconds - a.survival_seconds;
    });

    const summary = {
      totalGames: gameHistory.length,
      bestScore: gameHistory.reduce((max, r) => Math.max(max, r.score), 0),
      totalKills: gameHistory.reduce((sum, r) => sum + r.zombies_killed, 0),
      bestWave: gameHistory.reduce((max, r) => Math.max(max, r.wave_reached), 0),
    };

    res.json({
      summary,
      records: filtered.slice(0, limit),
    });
  });

  app.get('/api/history', (req, res) => {
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
    const recent = [...gameHistory].sort((a, b) => b.id - a.id).slice(0, limit);
    res.json({ records: recent });
  });

  app.post('/api/games', (req, res) => {
    const body = req.body ?? {};
    const playerName =
      typeof body.player_name === 'string' && body.player_name.trim()
        ? body.player_name.trim().slice(0, 18)
        : 'Player';
    const difficulty = VALID_DIFFICULTIES.has(body.difficulty) ? body.difficulty : 'Easy';
    const waveReached = Math.max(1, Math.floor(Number(body.wave_reached) || 1));
    const score = Math.max(0, Math.floor(Number(body.score) || 0));
    const zombiesKilled = Math.max(0, Math.floor(Number(body.zombies_killed) || 0));
    const survivalSeconds = Math.max(0, Math.floor(Number(body.survival_seconds) || 0));

    const record: GameRecord = {
      id: nextId++,
      player_name: playerName,
      difficulty,
      wave_reached: waveReached,
      score,
      zombies_killed: zombiesKilled,
      survival_seconds: survivalSeconds,
      played_at: formatTimestamp(new Date()),
    };

    gameHistory.push(record);
    res.status(201).json({ record });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zombie Survival server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
