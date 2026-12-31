-- Universal Mind portable core schema (PostgreSQL 15+).
-- No provider secrets or plaintext invitation tokens are stored here.
CREATE TABLE IF NOT EXISTS um_principals (
 principal_id TEXT PRIMARY KEY,
 principal_type TEXT NOT NULL CHECK (principal_type IN ('owner','collaborator','service')),
 status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUSPENDED','REVOKED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS um_memories (
 owner_id TEXT NOT NULL REFERENCES um_principals(principal_id),
 memory_id TEXT NOT NULL, title VARCHAR(180) NOT NULL,
 content TEXT NOT NULL CHECK (length(content)<=20000),
 kind TEXT NOT NULL CHECK (kind IN ('fact','decision','preference','research','evidence','procedure')),
 classification TEXT NOT NULL DEFAULT 'INTERNAL' CHECK (classification IN ('INTERNAL','CONFIDENTIAL','RESTRICTED')),
 egress_policy TEXT NOT NULL DEFAULT 'LOCAL_ONLY' CHECK (egress_policy='LOCAL_ONLY'),
 status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ARCHIVED')),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,memory_id)
);
CREATE INDEX IF NOT EXISTS um_memories_owner_created_idx ON um_memories(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS um_tasks (
 owner_id TEXT NOT NULL REFERENCES um_principals(principal_id),
 task_id TEXT NOT NULL, title VARCHAR(180) NOT NULL,
 objective TEXT NOT NULL CHECK (length(objective)<=8000),
 acceptance_criteria JSONB NOT NULL CHECK (jsonb_typeof(acceptance_criteria)='array'),
 status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PROGRESS','BLOCKED','DONE','CANCELLED')),
 operational_eligible BOOLEAN NOT NULL DEFAULT FALSE CHECK (operational_eligible=FALSE),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,task_id)
);
CREATE INDEX IF NOT EXISTS um_tasks_owner_created_idx ON um_tasks(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS um_events (
 owner_id TEXT NOT NULL REFERENCES um_principals(principal_id),
 event_id TEXT NOT NULL, event_type VARCHAR(100) NOT NULL,
 summary VARCHAR(4000) NOT NULL,
 sensitivity TEXT NOT NULL DEFAULT 'project' CHECK (sensitivity IN ('project','restricted')),
 payload_digest TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,event_id)
);
CREATE INDEX IF NOT EXISTS um_events_owner_created_idx ON um_events(owner_id,created_at DESC);
CREATE OR REPLACE FUNCTION um_reject_event_mutation() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'UM_EVENT_LOG_APPEND_ONLY'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS um_events_no_update ON um_events;
CREATE TRIGGER um_events_no_update BEFORE UPDATE OR DELETE ON um_events
FOR EACH ROW EXECUTE FUNCTION um_reject_event_mutation();
ALTER TABLE um_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE um_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE um_events ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS um_memories_owner_policy ON um_memories;
CREATE POLICY um_memories_owner_policy ON um_memories
 USING (owner_id=current_setting('app.owner_id',true))
 WITH CHECK (owner_id=current_setting('app.owner_id',true));
DROP POLICY IF EXISTS um_tasks_owner_policy ON um_tasks;
CREATE POLICY um_tasks_owner_policy ON um_tasks
 USING (owner_id=current_setting('app.owner_id',true))
 WITH CHECK (owner_id=current_setting('app.owner_id',true));
DROP POLICY IF EXISTS um_events_owner_policy ON um_events;
CREATE POLICY um_events_owner_policy ON um_events
 USING (owner_id=current_setting('app.owner_id',true))
 WITH CHECK (owner_id=current_setting('app.owner_id',true));
-- Runtime DB role must not own these tables or have BYPASSRLS.
-- Set LOCAL app.owner_id only after server-side authentication, inside each transaction.
