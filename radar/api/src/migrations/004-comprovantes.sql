-- Comprovantes de Pix que chegam pelo WhatsApp. O arquivo fica no banco para entrar no backup.
create table if not exists comprovantes (
  id bigserial primary key, lead_id int not null references leads(id) on delete restrict,
  cobranca_id bigint references cobrancas(id) on delete set null,
  mime text not null, arquivo bytea not null, hash text not null,
  situacao text not null default 'novo' check(situacao in ('novo','confere','diverge')),
  leitura jsonb, avisos jsonb not null default '[]', created_at timestamptz not null default now()
);
create index if not exists comprovantes_lead on comprovantes(lead_id, id desc);
create index if not exists comprovantes_hash on comprovantes(hash);
