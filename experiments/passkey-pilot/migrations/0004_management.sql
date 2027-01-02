CREATE TABLE management (
  sid TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  nonce TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL,
  label TEXT NOT NULL, proof TEXT NOT NULL, expires INTEGER NOT NULL
);
CREATE TABLE management_limit (
  sid TEXT PRIMARY KEY REFERENCES session(id) ON DELETE CASCADE,
  minute INTEGER NOT NULL, attempts INTEGER NOT NULL
);
CREATE TABLE management_event (
  category TEXT NOT NULL, outcome TEXT NOT NULL, occurred INTEGER NOT NULL
);
