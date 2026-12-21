-- =============================================================================
-- Social Ops Command Center — PostgreSQL 16 Bootstrap Script
-- Creates shared databases (ops_db, n8n_db, postiz_db), all 9 ops_db tables,
-- constraints, indexes, and the singleton security_state row (NOMINAL).
-- =============================================================================

SELECT 'CREATE DATABASE ops_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'ops_db')\gexec

SELECT 'CREATE DATABASE n8n_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'n8n_db')\gexec

SELECT 'CREATE DATABASE postiz_db'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'postiz_db')\gexec

\connect ops_db

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. content_queue
CREATE TABLE IF NOT EXISTS content_queue (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title             VARCHAR(255) NOT NULL,
    video_url         TEXT NOT NULL,
    caption           TEXT,
    platforms         TEXT[] NOT NULL DEFAULT '{}'
                      CHECK (platforms <@ ARRAY['youtube', 'instagram', 'facebook', 'tiktok', 'x']::TEXT[]),
    scheduled_at      TIMESTAMPTZ,
    status            VARCHAR(16) NOT NULL DEFAULT 'DRAFT'
                      CHECK (status IN ('DRAFT', 'SCHEDULED', 'PROCESSING', 'PUBLISHED', 'FAILED')),
    external_post_ids JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_log         TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_content_queue_status_scheduled
    ON content_queue (status, scheduled_at);

-- 2. keyword_rules
CREATE TABLE IF NOT EXISTS keyword_rules (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform       VARCHAR(16) NOT NULL
                   CHECK (platform IN ('youtube', 'instagram', 'facebook', 'tiktok', 'x', 'ALL')),
    keyword        VARCHAR(120) NOT NULL
                   CHECK (keyword = LOWER(keyword)),
    match_type     VARCHAR(20) NOT NULL DEFAULT 'WORD_BOUNDARY'
                   CHECK (match_type IN ('EXACT', 'WORD_BOUNDARY')),
    reply_template TEXT NOT NULL,
    is_active      BOOLEAN NOT NULL DEFAULT TRUE,
    trigger_count  INTEGER NOT NULL DEFAULT 0 CHECK (trigger_count >= 0),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_keyword_rules_active_platform
    ON keyword_rules (is_active, platform);

-- 3. processed_comments
CREATE TABLE IF NOT EXISTS processed_comments (
    comment_id      VARCHAR(255) PRIMARY KEY,
    platform        VARCHAR(32) NOT NULL,
    post_id         VARCHAR(255) NOT NULL,
    matched_rule_id UUID REFERENCES keyword_rules(id) ON DELETE SET NULL,
    replied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_processed_comments_post_platform
    ON processed_comments (platform, post_id);

-- 4. post_metrics
CREATE TABLE IF NOT EXISTS post_metrics (
    id                  BIGSERIAL PRIMARY KEY,
    post_id             VARCHAR(255) NOT NULL,
    platform            VARCHAR(32) NOT NULL,
    views               BIGINT NOT NULL DEFAULT 0 CHECK (views >= 0),
    likes               BIGINT NOT NULL DEFAULT 0 CHECK (likes >= 0),
    comments_count      BIGINT NOT NULL DEFAULT 0 CHECK (comments_count >= 0),
    replies_sent        INTEGER NOT NULL DEFAULT 0 CHECK (replies_sent >= 0),
    monetization_status VARCHAR(16) NOT NULL DEFAULT 'N_A'
                        CHECK (monetization_status IN ('ELIGIBLE', 'LIMITED', 'INELIGIBLE', 'N_A')),
    recorded_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_post_metrics_post_platform_recorded
    ON post_metrics (post_id, platform, recorded_at DESC);

-- 5. provider_configs
CREATE TABLE IF NOT EXISTS provider_configs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider          VARCHAR(32) NOT NULL UNIQUE
                      CHECK (provider IN ('tiktok', 'youtube', 'instagram', 'facebook', 'x', 'telegram', 'postiz')),
    client_id_enc     TEXT,
    client_secret_enc TEXT,
    extra_config_enc  TEXT,
    redirect_uri      TEXT,
    is_configured     BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by        VARCHAR(255),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. social_channels
CREATE TABLE IF NOT EXISTS social_channels (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    platform              VARCHAR(16) NOT NULL
                          CHECK (platform IN ('tiktok', 'youtube', 'instagram', 'facebook', 'x')),
    account_name          VARCHAR(255) NOT NULL,
    account_handle        VARCHAR(255),
    avatar_url            TEXT,
    postiz_integration_id VARCHAR(255),
    access_token_enc      TEXT,
    refresh_token_enc     TEXT,
    scopes                TEXT[] NOT NULL DEFAULT '{}',
    status                VARCHAR(20) NOT NULL DEFAULT 'CONNECTED'
                          CHECK (status IN ('CONNECTED', 'EXPIRED', 'DISCONNECTED', 'MISSING_SCOPES')),
    expires_at            TIMESTAMPTZ,
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_channels_platform_status
    ON social_channels (platform, status);

-- 7. user_preferences
CREATE TABLE IF NOT EXISTS user_preferences (
    user_email       VARCHAR(255) PRIMARY KEY,
    dismissed_guides TEXT[] NOT NULL DEFAULT '{}',
    completed_guides TEXT[] NOT NULL DEFAULT '{}',
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. security_state (singleton row enforced by CHECK (id = 1))
CREATE TABLE IF NOT EXISTS security_state (
    id                  INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    mode                VARCHAR(16) NOT NULL DEFAULT 'NOMINAL'
                        CHECK (mode IN ('NOMINAL', 'CONTAINMENT', 'LOCKDOWN')),
    reason              TEXT,
    triggered_by        VARCHAR(255),
    sessions_revoked_at TIMESTAMPTZ,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO security_state (id, mode, reason, triggered_by)
VALUES (1, 'NOMINAL', 'Initial bootstrap state', 'system')
ON CONFLICT (id) DO NOTHING;

-- 9. security_audit_log
CREATE TABLE IF NOT EXISTS security_audit_log (
    id         BIGSERIAL PRIMARY KEY,
    event_type VARCHAR(32) NOT NULL
               CHECK (event_type IN (
                   'KILL_SWITCH_ARMED',
                   'CONTAINMENT_ENABLED',
                   'LOCKDOWN_ENABLED',
                   'DISARM_ATTEMPT',
                   'SESSIONS_REVOKED',
                   'AUTH_DENIED',
                   'SSRF_BLOCKED'
               )),
    actor      VARCHAR(255) NOT NULL,
    source_ip  INET,
    metadata   JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_security_audit_log_created_at
    ON security_audit_log (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_security_audit_log_event_type
    ON security_audit_log (event_type);
