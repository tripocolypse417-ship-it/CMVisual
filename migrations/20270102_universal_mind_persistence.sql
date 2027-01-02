BEGIN;
CREATE TABLE IF NOT EXISTS universal_mind_events (
  sequence BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  previous_hash CHAR(64),
  event_hash CHAR(64) NOT NULL CHECK (event_hash ~ '^[0-9a-f]{64}$'),
  event_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (previous_hash IS NULL OR previous_hash ~ '^[0-9a-f]{64}$')
);
CREATE INDEX IF NOT EXISTS universal_mind_events_aggregate_idx
  ON universal_mind_events ((event_json->>'aggregateId'), sequence);
CREATE TABLE IF NOT EXISTS universal_mind_memories (
  memory_id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  record_sha256 CHAR(64) NOT NULL CHECK (record_sha256 ~ '^[0-9a-f]{64}$'),
  record_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (goal_id, attempt_id)
);
CREATE INDEX IF NOT EXISTS universal_mind_memories_goal_idx
  ON universal_mind_memories (goal_id, created_at DESC);
CREATE TABLE IF NOT EXISTS universal_mind_checkpoints (
  checkpoint_id TEXT PRIMARY KEY,
  goal_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  stage TEXT NOT NULL,
  adapter_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('INCOMPLETE','COMPLETE')),
  checkpoint_json JSONB NOT NULL,
  result_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  UNIQUE (goal_id, attempt_id),
  CHECK (
    (state = 'INCOMPLETE' AND completed_at IS NULL AND result_json IS NULL)
    OR
    (state = 'COMPLETE' AND completed_at IS NOT NULL AND result_json IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS universal_mind_checkpoints_incomplete_idx
  ON universal_mind_checkpoints (created_at) WHERE state='INCOMPLETE';
COMMIT;
