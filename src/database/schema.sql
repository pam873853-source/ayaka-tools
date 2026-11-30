-- AYAKA SYNC — Neon PostgreSQL schema
-- Runnable on Neon PostgreSQL. Uses UUID primary keys, foreign keys, indexes, timestamps, constraints.

-- UUID extension (pgcrypto provides gen_random_uuid on older PG; core since PG13).
-- Wrapped so it's a no-op on engines where the extension isn't available.
DO $$
BEGIN
    BEGIN
        CREATE EXTENSION IF NOT EXISTS pgcrypto;
    EXCEPTION WHEN OTHERS THEN
        NULL; -- gen_random_uuid() is built-in on PostgreSQL 13+
    END;
END $$;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username                      TEXT NOT NULL,
    email                         TEXT NOT NULL,
    password_hash                 TEXT NOT NULL,
    account_status                TEXT NOT NULL DEFAULT 'active'
                                    CHECK (account_status IN ('active','disabled','pending_verification','deleted')),
    email_verified                BOOLEAN NOT NULL DEFAULT FALSE,
    email_verification_token_hash TEXT,
    email_verification_expires    TIMESTAMPTZ,
    password_reset_token_hash     TEXT,
    password_reset_expires        TIMESTAMPTZ,
    role                          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
    created_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at                 TIMESTAMPTZ,
    CONSTRAINT users_username_len CHECK (char_length(username) BETWEEN 3 AND 32),
    CONSTRAINT users_email_lower CHECK (email = lower(email))
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_key ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_key ON users (lower(email));
CREATE INDEX IF NOT EXISTS users_account_status_idx ON users (account_status);
CREATE INDEX IF NOT EXISTS users_created_at_idx ON users (created_at DESC);

-- ---------------------------------------------------------------------------
-- sessions (connect-pg-simple compatible + PostgreSQL session store)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
    sid     VARCHAR NOT NULL PRIMARY KEY,
    sess    JSONB NOT NULL,
    expire  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expire_idx ON sessions (expire);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions ((sess->>'userId'));

-- ---------------------------------------------------------------------------
-- categories
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon        TEXT NOT NULL DEFAULT 'folder',
    kind        TEXT NOT NULL DEFAULT 'platform'
                  CHECK (kind IN ('platform','tool','other')),
    sort_order  INTEGER NOT NULL DEFAULT 0,
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS categories_slug_idx ON categories (slug);
CREATE INDEX IF NOT EXISTS categories_active_idx ON categories (is_active, sort_order);

-- ---------------------------------------------------------------------------
-- services (API registry; docs are generated from this table)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug             TEXT NOT NULL UNIQUE,
    name             TEXT NOT NULL,
    description      TEXT NOT NULL DEFAULT '',
    category_id      UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
    method           TEXT NOT NULL CHECK (method IN ('GET','POST','PUT','PATCH','DELETE')),
    endpoint         TEXT NOT NULL,
    parameters       JSONB NOT NULL DEFAULT '[]'::jsonb,
    request_example  JSONB NOT NULL DEFAULT '{}'::jsonb,
    response_example JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_response   JSONB NOT NULL DEFAULT '{}'::jsonb,
    provider         TEXT NOT NULL DEFAULT 'internal',
    is_active        BOOLEAN NOT NULL DEFAULT TRUE,
    requires_auth    BOOLEAN NOT NULL DEFAULT FALSE,
    rate_limit       TEXT,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS services_category_idx ON services (category_id);
CREATE INDEX IF NOT EXISTS services_active_idx ON services (is_active);
CREATE INDEX IF NOT EXISTS services_method_idx ON services (method);
CREATE INDEX IF NOT EXISTS services_name_idx ON services (lower(name));

-- ---------------------------------------------------------------------------
-- download_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS download_requests (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID REFERENCES users(id) ON DELETE SET NULL,
    service_id     UUID REFERENCES services(id) ON DELETE SET NULL,
    platform       TEXT NOT NULL DEFAULT 'other',
    source_url     TEXT,
    media_type     TEXT NOT NULL DEFAULT 'unknown'
                     CHECK (media_type IN ('video','audio','image','slideshow','metadata','unknown','converted')),
    status         TEXT NOT NULL DEFAULT 'pending'
                     CHECK (status IN ('pending','fetching','processing','completed','failed','cancelled','provider_not_configured')),
    provider       TEXT,
    request_ip_hash TEXT,
    request_meta   JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message  TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at   TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS download_requests_user_idx ON download_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS download_requests_status_idx ON download_requests (status);
CREATE INDEX IF NOT EXISTS download_requests_platform_idx ON download_requests (platform);
CREATE INDEX IF NOT EXISTS download_requests_created_idx ON download_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS download_requests_service_idx ON download_requests (service_id);

-- ---------------------------------------------------------------------------
-- download_history
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS download_history (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    download_request_id UUID REFERENCES download_requests(id) ON DELETE CASCADE,
    user_id             UUID REFERENCES users(id) ON DELETE SET NULL,
    platform            TEXT NOT NULL DEFAULT 'other',
    source_url          TEXT,
    media_type          TEXT NOT NULL DEFAULT 'unknown',
    status              TEXT NOT NULL DEFAULT 'completed',
    result              JSONB NOT NULL DEFAULT '{}'::jsonb,
    safe_result         JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS download_history_user_idx ON download_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS download_history_platform_idx ON download_history (platform);
CREATE INDEX IF NOT EXISTS download_history_status_idx ON download_history (status);
CREATE INDEX IF NOT EXISTS download_history_created_idx ON download_history (created_at DESC);

-- ---------------------------------------------------------------------------
-- activation_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activation_requests (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID REFERENCES users(id) ON DELETE SET NULL,
    provider          TEXT NOT NULL DEFAULT 'official',
    mode              TEXT NOT NULL DEFAULT 'magic_link'
                        CHECK (mode IN ('magic_link','premium_activation')),
    email             TEXT,
    status            TEXT NOT NULL DEFAULT 'idle'
                        CHECK (status IN ('idle','waiting','processing','success','failed','expired')),
    reference         TEXT,
    request_ip_hash   TEXT,
    meta              JSONB NOT NULL DEFAULT '{}'::jsonb,
    provider_response JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message     TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at      TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS activation_user_idx ON activation_requests (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS activation_status_idx ON activation_requests (status);
CREATE INDEX IF NOT EXISTS activation_email_idx ON activation_requests (lower(email));
CREATE INDEX IF NOT EXISTS activation_created_idx ON activation_requests (created_at DESC);

-- ---------------------------------------------------------------------------
-- api_logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS api_logs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
    method        TEXT NOT NULL,
    path          TEXT NOT NULL,
    route         TEXT,
    status_code   INTEGER NOT NULL,
    ip_hash       TEXT,
    user_agent    TEXT,
    duration_ms   INTEGER,
    request_meta  JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS api_logs_created_idx ON api_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS api_logs_status_idx ON api_logs (status_code);
CREATE INDEX IF NOT EXISTS api_logs_path_idx ON api_logs (path);
CREATE INDEX IF NOT EXISTS api_logs_user_idx ON api_logs (user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- visitor_logs
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS visitor_logs (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id TEXT,
    ip_hash    TEXT,
    user_id    UUID REFERENCES users(id) ON DELETE SET NULL,
    path       TEXT NOT NULL,
    referrer   TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS visitor_logs_created_idx ON visitor_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS visitor_logs_session_idx ON visitor_logs (session_id);
CREATE INDEX IF NOT EXISTS visitor_logs_ip_idx ON visitor_logs (ip_hash);
CREATE INDEX IF NOT EXISTS visitor_logs_path_idx ON visitor_logs (path);

-- ---------------------------------------------------------------------------
-- daily_statistics
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_statistics (
    stat_date           DATE PRIMARY KEY,
    visitors            INTEGER NOT NULL DEFAULT 0,
    unique_visitors     INTEGER NOT NULL DEFAULT 0,
    downloads           INTEGER NOT NULL DEFAULT 0,
    api_requests        INTEGER NOT NULL DEFAULT 0,
    failed_requests     INTEGER NOT NULL DEFAULT 0,
    activation_attempts INTEGER NOT NULL DEFAULT 0,
    activation_success  INTEGER NOT NULL DEFAULT 0,
    activation_failed   INTEGER NOT NULL DEFAULT 0,
    category_usage      JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS daily_statistics_date_idx ON daily_statistics (stat_date DESC);

-- ---------------------------------------------------------------------------
-- system_settings
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS system_settings (
    key         TEXT PRIMARY KEY,
    value       JSONB NOT NULL DEFAULT '{}'::jsonb,
    description TEXT NOT NULL DEFAULT '',
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['users','categories','services','download_requests','activation_requests','system_settings']
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON %I', t);
        EXECUTE format('CREATE TRIGGER trg_set_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t);
    END LOOP;
END $$;
