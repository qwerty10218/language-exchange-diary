CREATE TABLE IF NOT EXISTS progress_event (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  account TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  UNIQUE(account,event_id)
);
CREATE INDEX IF NOT EXISTS progress_event_feed ON progress_event(account,seq);
