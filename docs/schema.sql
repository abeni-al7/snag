-- Run once as the Neon project owner (docs/adr/0006). The API's role,
-- snag_api, has read_write access to tables in public and cannot run DDL.
create table if not exists sg_results (
  id text primary key,
  doc jsonb not null,
  delete_hash bytea not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sg_results_expires on sg_results (expires_at);
