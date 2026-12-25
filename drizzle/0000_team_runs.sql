CREATE TABLE team_runs (
  id TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  lease_id TEXT,
  lease_until INTEGER NOT NULL DEFAULT 0,
  snapshot TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

--> statement-breakpoint
CREATE INDEX team_runs_expiry ON team_runs(expires_at);
