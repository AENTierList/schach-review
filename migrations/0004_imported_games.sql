-- Per PGN importierte Partien eines Nutzers (erscheinen in seiner Partieliste)
CREATE TABLE IF NOT EXISTS imported_games (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id TEXT NOT NULL,
  pgn TEXT NOT NULL,
  user_color TEXT NOT NULL CHECK (user_color IN ('white', 'black')),
  end_time INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game_id)
);
CREATE INDEX IF NOT EXISTS idx_imported_games_user_time ON imported_games(user_id, end_time DESC);
