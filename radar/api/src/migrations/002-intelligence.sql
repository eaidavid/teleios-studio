create table if not exists radar_jobs (
  id bigserial primary key, kind text not null check(kind in ('scan','enrich','diagnosis')),
  lead_id int references leads(id) on delete cascade,
  campaign_id int references campaigns(id) on delete cascade,
  state text not null default 'queued' check(state in ('queued','running','paused','done','partial','error','cancelled')),
  payload jsonb not null default '{}', checkpoint jsonb not null default '{}', result jsonb,
  error text, attempts int not null default 0, unique_key text unique not null,
  next_at timestamptz not null default now(), lease_until timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists radar_jobs_due on radar_jobs(next_at, id) where state in ('queued','running');
create index if not exists radar_jobs_campaign on radar_jobs(campaign_id, id);
create table if not exists lead_snapshots (
  id bigserial primary key, lead_id int not null references leads(id) on delete cascade,
  fingerprint text not null, data jsonb not null, at timestamptz not null default now()
);
create index if not exists lead_snapshots_recent on lead_snapshots(lead_id,at desc);
create table if not exists diagnosticos (
  id bigserial primary key, lead_id int not null references leads(id) on delete cascade,
  slug text unique not null, published boolean not null default false, expires_at timestamptz,
  version int not null default 1, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists diagnosticos_lead on diagnosticos(lead_id,id desc);
create table if not exists diagnostico_versions (
  diagnosis_id bigint not null references diagnosticos(id) on delete cascade,
  version int not null, data jsonb not null, at timestamptz not null default now(), primary key(diagnosis_id,version)
);
create table if not exists diagnostico_events (
  id bigserial primary key, diagnosis_id bigint not null references diagnosticos(id) on delete cascade,
  version int not null, kind text not null, section text not null default '',
  visit text not null, at timestamptz not null default now(), unique(diagnosis_id,version,kind,section,visit)
);
create index if not exists diagnostico_events_recent on diagnostico_events(diagnosis_id,at desc);
create index if not exists leads_identity_phone on leads((data->'identity'->>'phone'));
