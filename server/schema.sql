PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS workspaces (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL CHECK(revision>=1),
 payload TEXT NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS workspace_backups (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 revision INTEGER NOT NULL, payload TEXT NOT NULL, created_at INTEGER NOT NULL,
 PRIMARY KEY(user_id,revision)
);
CREATE TABLE IF NOT EXISTS billing_customers (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 customer_id TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS subscriptions (
 provider TEXT NOT NULL, provider_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 plan TEXT NOT NULL, status TEXT NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER,
 PRIMARY KEY(provider,provider_id)
);
CREATE INDEX IF NOT EXISTS subscription_user ON subscriptions(user_id);
CREATE TABLE IF NOT EXISTS billing_events (
 provider TEXT NOT NULL, event_id TEXT NOT NULL, processed_at INTEGER NOT NULL,
 PRIMARY KEY(provider,event_id)
);
CREATE TABLE IF NOT EXISTS checkout_attempts (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 attempt_id TEXT NOT NULL, plan TEXT NOT NULL CHECK(plan IN ('monthly','yearly')),
 expires_at INTEGER NOT NULL, checkout_url TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS mcp_identities (
 issuer TEXT NOT NULL, subject TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 allow_write INTEGER NOT NULL DEFAULT 0 CHECK(allow_write IN (0,1)), created_at INTEGER NOT NULL,
 PRIMARY KEY(issuer,subject), UNIQUE(user_id)
);
PRAGMA user_version=3;
