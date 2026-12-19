-- Pro-Accounts: Freischaltung per Lizenzcode (je Code einmal nutzbar)
ALTER TABLE users ADD COLUMN pro_since INTEGER;

-- Gespeichert wird nur der SHA-256 des Codes; used_at bleibt auch nach Kontolöschung gesetzt
CREATE TABLE IF NOT EXISTS license_codes (
  code_hash TEXT PRIMARY KEY,
  used_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  used_at INTEGER
);

INSERT OR IGNORE INTO license_codes (code_hash) VALUES
  ('7eacf64f319f31fc55274de37d1c0dd79f9409d7736059b34486c6d769f97bae'),
  ('307d130ebe0d847c7630256e524bad17e9d7ad4a49464417f32bf502eb716789'),
  ('0648be103b8c74b1e2dd071ab098e2f551a60e2427f235a92f6fa7221ce28e1a'),
  ('65084860866c320dcb3a8e8f4deb64c53d91bf72aedb925158b9c15200d0e0f6'),
  ('03085ba1c898e60095925b5adde2b6936e394ce05c4a1621210f8db9c6f21d48'),
  ('18c21f6574d6493fae22939dfb5232de81a2609d6cfccd10840d5b3c436372d1'),
  ('de175f57933ca658b57cdd6bbbf4112037d84c20764b59b1fda50dae72da900f'),
  ('f065cae874fb889581ee30c1c75f900ef59050e9a9e2ac2d0e6c6d98325b637f'),
  ('d486451c7325e084481e8b8519eb08b492790297c2b60964ec063b19f5475fff'),
  ('287f37c76240656593c67aaf1c94ffce1a5839b905278417fb11d0cbfdc588a4');
