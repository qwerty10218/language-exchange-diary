CREATE TABLE IF NOT EXISTS named_profile (
  username TEXT PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS named_progress_event (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL REFERENCES named_profile(username),
  event_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE(username,event_id)
);
CREATE INDEX IF NOT EXISTS named_progress_feed ON named_progress_event(username,seq);
