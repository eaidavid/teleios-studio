-- Radar vFINAL: só acrescenta. Nenhuma tabela ou coluna existente é alterada ou apagada.
create table if not exists login_tentativas (id bigserial primary key, chave text not null, at timestamptz not null default now());
create index if not exists login_tentativas_chave on login_tentativas(chave, at desc);
create table if not exists senha_resets (token_hash text primary key, user_id int not null references users(id) on delete cascade, expires_at timestamptz not null, used_at timestamptz);

alter table presentes add column if not exists visitas_equipe int not null default 0;
alter table outbox add column if not exists modelo text;
alter table outbox add column if not exists versao text;
alter table outbox add column if not exists wa_id text;
alter table outbox add column if not exists entregue_at timestamptz;
create index if not exists outbox_wa_idx on outbox(wa_id) where wa_id is not null;

-- Próximos passos: retorno do robô (auto) e lembrete seu (ligar, mandar, propor)
create table if not exists retornos (
  id bigserial primary key, lead_id int not null references leads(id) on delete cascade,
  tipo text not null check(tipo in ('whatsapp','ligar','proposta')), auto boolean not null default false,
  modelo text, motivo text not null default '', due_at timestamptz not null,
  status text not null default 'pending' check(status in ('pending','done','cancelled')),
  created_at timestamptz not null default now(), done_at timestamptz
);
create index if not exists retornos_due on retornos(due_at) where status = 'pending';
create index if not exists retornos_lead on retornos(lead_id, id desc);
create table if not exists ligacoes (
  id bigserial primary key, lead_id int not null references leads(id) on delete cascade,
  user_id int references users(id) on delete set null, resultado text not null, nota text not null default '', at timestamptz not null default now()
);
create index if not exists ligacoes_lead on ligacoes(lead_id, at desc);

create table if not exists propostas (
  id bigserial primary key, lead_id int not null references leads(id) on delete cascade, slug text unique not null,
  data jsonb not null, status text not null default 'enviada' check(status in ('enviada','aceita','cancelada')),
  aberturas int not null default 0, expires_at timestamptz not null, created_at timestamptz not null default now()
);
create index if not exists propostas_lead on propostas(lead_id, id desc);
create table if not exists contratos (
  id bigserial primary key, lead_id int not null references leads(id) on delete restrict,
  proposta_id bigint unique not null references propostas(id) on delete restrict, slug text unique not null,
  texto text not null, hash text not null, aceite jsonb not null, created_at timestamptz not null default now()
);
create table if not exists cobrancas (
  id bigserial primary key, lead_id int not null references leads(id) on delete restrict, contrato_id bigint references contratos(id) on delete restrict,
  slug text unique not null, tipo text not null, descricao text not null, valor numeric(10,2) not null check(valor > 0), vence date not null,
  status text not null default 'aberta' check(status in ('aberta','paga','cancelada')),
  provedor text not null default 'pix', provedor_id text, url text, paga_em timestamptz, created_at timestamptz not null default now()
);
create unique index if not exists cobrancas_provedor on cobrancas(provedor, provedor_id) where provedor_id is not null;
create unique index if not exists cobrancas_unica on cobrancas(lead_id, tipo, vence) where status <> 'cancelada';
create table if not exists clientes (
  lead_id int primary key references leads(id) on delete restrict, contrato_id bigint references contratos(id),
  feitos jsonb not null default '{}', inicio date, entregue date, vencimento int not null default 10, renovacao date,
  relatorios jsonb not null default '{}', assinatura_id text, status text not null default 'implantacao' check(status in ('implantacao','ativo','encerrado')),
  created_at timestamptz not null default now()
);
create table if not exists erros (id bigserial primary key, onde text not null, mensagem text not null, at timestamptz not null default now());
create index if not exists erros_at on erros(at desc);
