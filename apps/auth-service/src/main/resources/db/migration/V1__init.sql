CREATE TABLE users (
    id            UUID PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    full_name     VARCHAR(120) NOT NULL,
    role          VARCHAR(16)  NOT NULL CHECK (role IN ('TEACHER', 'STUDENT')),
    created_at    TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE refresh_tokens (
    id         UUID PRIMARY KEY, -- = claim jti del refresh JWT
    user_id    UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked    BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);

CREATE TABLE guest_identities (
    id               UUID PRIMARY KEY,
    display_name     VARCHAR(40) NOT NULL,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    migrated_user_id UUID REFERENCES users (id) -- Fase 2: migración guest -> student
);
