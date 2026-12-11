CREATE TABLE accounts (
  id TEXT PRIMARY KEY NOT NULL,
  service_id TEXT NOT NULL REFERENCES services(id),
  email TEXT NOT NULL,
  password TEXT NOT NULL DEFAULT '',
  sale_mode TEXT NOT NULL DEFAULT 'profile' CHECK (sale_mode IN ('profile', 'full')),
  plan TEXT NOT NULL DEFAULT '',
  cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
  source TEXT NOT NULL DEFAULT '',
  renewal_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'expired')),
  notes TEXT NOT NULL DEFAULT '',
  archived_at INTEGER
);
CREATE INDEX accounts_service ON accounts(service_id);
CREATE INDEX accounts_status ON accounts(status, renewal_date);

CREATE TABLE profiles (
  id TEXT PRIMARY KEY NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  name TEXT NOT NULL,
  pin TEXT NOT NULL DEFAULT '',
  is_owner INTEGER NOT NULL DEFAULT 0 CHECK (is_owner IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'inactive'))
);
CREATE INDEX profiles_account ON profiles(account_id);
CREATE INDEX profiles_status ON profiles(status);
