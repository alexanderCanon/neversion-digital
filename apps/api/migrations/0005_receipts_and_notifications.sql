CREATE TABLE receipts (
  id TEXT PRIMARY KEY NOT NULL,
  subscription_id TEXT REFERENCES subscriptions(id),
  bank TEXT NOT NULL,
  reference TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
  paid_on TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE(bank, reference)
);
CREATE INDEX receipts_created ON receipts(created_at DESC);

CREATE TABLE notification_log (
  id TEXT PRIMARY KEY NOT NULL,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  stage TEXT NOT NULL,
  sent_at INTEGER NOT NULL,
  UNIQUE(subscription_id, stage)
);
