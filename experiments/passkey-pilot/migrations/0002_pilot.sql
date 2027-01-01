CREATE UNIQUE INDEX pilot_credential ON passkey(credentialID);
CREATE TABLE pilot_note (
  owner TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  label TEXT NOT NULL
);
