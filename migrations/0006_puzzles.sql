-- Puzzle-Fortschritt je Konto (JSON: Wertung, Runden, Bestleistungen)
CREATE TABLE IF NOT EXISTS puzzle_state (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Puzzle-Rennen: alle Teilnehmer bekommen über `seed` dieselben Aufgaben
CREATE TABLE IF NOT EXISTS puzzle_races (
  id TEXT PRIMARY KEY,
  seed INTEGER NOT NULL,
  owner_id TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  starts_at INTEGER,
  next_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_puzzle_races_created ON puzzle_races(created_at);

CREATE TABLE IF NOT EXISTS puzzle_race_players (
  race_id TEXT NOT NULL REFERENCES puzzle_races(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  score INTEGER NOT NULL DEFAULT 0,
  joined_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (race_id, user_id)
);
