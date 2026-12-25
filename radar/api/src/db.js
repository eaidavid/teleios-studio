// Banco de dados (Postgres). Cada coleção guarda o objeto completo em JSONB,
// com colunas de índice para o que precisa de filtro. Assim o formato do painel
// pode evoluir sem migração a cada mudança.
import pg from 'pg';
import { readFile } from 'node:fs/promises';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
export const q = (text, params) => pool.query(text, params);

const SCHEMA = `
create table if not exists users (
  id serial primary key,
  email text unique not null,
  name text not null default '',
  password_hash text not null,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token text primary key,
  user_id int not null references users(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists leads (
  id serial primary key,
  stage text not null default 'found',
  campaign_id int,
  place_key text unique,
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leads_stage_idx on leads(stage);
create table if not exists campaigns (
  id serial primary key,
  data jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists sites (
  id serial primary key,
  lead_id int not null references leads(id) on delete cascade,
  slug text unique not null,
  data jsonb not null,
  direction jsonb,
  html text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists sites_lead_idx on sites(lead_id);
create table if not exists conversations (
  lead_id int primary key references leads(id) on delete cascade,
  control text not null default 'bot',
  messages jsonb not null default '[]'
);
create table if not exists kv (
  key text primary key,
  value jsonb not null
);
create table if not exists requests (
  id serial primary key,
  kind text not null,
  lead_id int references leads(id) on delete cascade,
  payload jsonb not null default '{}',
  status text not null default 'pending',
  result jsonb,
  created_at timestamptz not null default now(),
  done_at timestamptz
);
create index if not exists requests_status_idx on requests(status);
create table if not exists outbox (
  id serial primary key,
  lead_id int not null references leads(id) on delete cascade,
  text text not null,
  by text not null default 'Redator',
  status text not null default 'pending',
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index if not exists outbox_status_idx on outbox(status);
create table if not exists presentes (
  id serial primary key,
  lead_id int not null references leads(id) on delete cascade,
  slug text unique not null,
  data jsonb not null,
  eventos jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists presentes_lead_idx on presentes(lead_id);
create table if not exists activity (
  id serial primary key,
  bot text not null,
  text text not null,
  at timestamptz not null default now()
);
`;

export async function migrate() {
  await q(SCHEMA);
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock(728190)');
    await client.query('create table if not exists schema_migrations(version text primary key, applied_at timestamptz not null default now())');
    // A 003 e a 004 só acrescentam tabelas e colunas; por isso não pedem a confirmação de backup da 002.
    for (const { version, needsBackup } of [{ version: '002-intelligence', needsBackup: true }, { version: '003-vfinal' }, { version: '004-comprovantes' }]) {
      const applied = await client.query('select 1 from schema_migrations where version=$1', [version]);
      if (applied.rows.length) continue;
      if (needsBackup && process.env.NODE_ENV === 'production' && process.env.RADAR2_BACKUP_CONFIRMED !== '1') throw Error('Radar 2.0: faça backup e confirme RADAR2_BACKUP_CONFIRMED=1 antes da primeira migration.');
      await client.query(await readFile(new URL(`./migrations/${version}.sql`, import.meta.url), 'utf8'));
      await client.query('insert into schema_migrations(version) values($1)', [version]);
    }
    await client.query('commit');
  } catch (error) { await client.query('rollback'); throw error; }
  finally { client.release(); }
}

/* Converte uma linha em objeto do painel */
export const leadRow = (r) => ({ ...r.data, id: r.id, stage: r.stage, campaign: r.campaign_id, createdAt: new Date(r.created_at).getTime() });
export const siteRow = (r) => ({ id: r.id, lead: r.lead_id, slug: r.slug, data: r.data, direction: r.direction, html: r.html || undefined, sent: r.sent_at ? new Date(r.sent_at).getTime() : undefined });

export async function kvGet(key, fallback) {
  const { rows } = await q('select value from kv where key = $1', [key]);
  return rows[0] ? rows[0].value : fallback;
}
export async function kvSet(key, value) {
  await q('insert into kv(key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [key, JSON.stringify(value)]);
}

export const requestRow = (r) => ({ id: r.id, kind: r.kind, lead: r.lead_id, payload: r.payload, status: r.status, result: r.result, createdAt: new Date(r.created_at).getTime(), doneAt: r.done_at ? new Date(r.done_at).getTime() : null });

/* Fecha os pedidos pendentes de um tipo para um lead (ex.: prévia criada) */
export async function completeRequests(kind, lead, result) {
  await q("update requests set status = 'done', result = $3, done_at = now() where kind = $1 and lead_id = $2 and status = 'pending'", [kind, lead, result || {}]);
}

/* Executa tudo ou nada */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn((text, params) => client.query(text, params));
    await client.query('commit');
    return out;
  } catch (error) { await client.query('rollback'); throw error; } finally { client.release(); }
}

/* Erros do servidor numa tela simples (Configurações → Erros), sem depender do Coolify */
export async function registrarErro(onde, err) {
  console.error(onde, err);
  await q('insert into erros(onde, mensagem) values ($1, $2)', [String(onde).slice(0, 200), String(err?.message || err).slice(0, 500)]).catch(() => {});
}
