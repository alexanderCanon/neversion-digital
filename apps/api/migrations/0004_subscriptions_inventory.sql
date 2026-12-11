ALTER TABLE subscriptions ADD COLUMN profile_id TEXT REFERENCES profiles(id);
ALTER TABLE subscriptions ADD COLUMN sale_mode TEXT NOT NULL DEFAULT 'profile';
ALTER TABLE subscriptions ADD COLUMN start_date TEXT NOT NULL DEFAULT '';
ALTER TABLE subscriptions ADD COLUMN notes TEXT NOT NULL DEFAULT '';

CREATE INDEX subscriptions_profile ON subscriptions(profile_id);
