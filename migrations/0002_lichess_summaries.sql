-- Lichess-Konto (optional) und kompakte Zusammenfassung je Analyse fürs Profil
ALTER TABLE users ADD COLUMN lichess_username TEXT;
ALTER TABLE analyses ADD COLUMN summary TEXT;
