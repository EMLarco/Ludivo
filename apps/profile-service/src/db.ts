import { Pool } from 'pg';

export const PG = Symbol('PG');

export const createPool = () => new Pool({ connectionString: process.env.DATABASE_URL });

// Idempotente: se ejecuta en cada arranque. Una sola instancia de profile-service por BD.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  id           UUID PRIMARY KEY,               -- = id del usuario o invitado en auth-service
  display_name VARCHAR(120) NOT NULL,
  is_guest     BOOLEAN NOT NULL,
  avatar       JSONB NOT NULL,
  coins        BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0),
  migrated_to  UUID,                           -- invitado ya migrado a esta cuenta de estudiante
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS owned_cosmetics (
  profile_id  UUID NOT NULL REFERENCES profiles (id),
  cosmetic_id VARCHAR(32) NOT NULL,
  PRIMARY KEY (profile_id, cosmetic_id)
);
-- Libro de monedas: la clave única hace idempotentes los créditos (reintentos, mensajes duplicados).
CREATE TABLE IF NOT EXISTS coin_transactions (
  id           BIGSERIAL PRIMARY KEY,
  profile_id   UUID NOT NULL REFERENCES profiles (id),
  amount       BIGINT NOT NULL,
  origin       VARCHAR(32) NOT NULL,
  reference_id VARCHAR(64) NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (profile_id, origin, reference_id)
);
`;
