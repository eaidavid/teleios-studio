// Login por e-mail e senha, com sessão em cookie httpOnly.
import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { q, tx } from './db.js';
import { lembrarIp, marcarEquipe } from './equipe.js';

const scrypt = promisify(_scrypt);
const COOKIE = 'radar_session';
const DAYS = 30;
const LIMITE = 5; // tentativas erradas a cada 15 minutos, por e-mail e por IP
const sha = (v) => createHash('sha256').update(v).digest('hex');

export async function hashPassword(pw) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function verify(pw, stored) {
  const [salt, hash] = stored.split(':');
  const key = await scrypt(pw, Buffer.from(salt, 'hex'), 64);
  return timingSafeEqual(key, Buffer.from(hash, 'hex'));
}
const senhaFalsa = hashPassword(randomBytes(16).toString('hex')); // e-mail que não existe leva o mesmo tempo

/* Cria o primeiro administrador a partir das variáveis de ambiente */
export async function ensureAdmin() {
  const email = process.env.ADMIN_EMAIL;
  const pw = process.env.ADMIN_PASSWORD;
  if (!email || !pw) return;
  const { rows } = await q('select id from users where email = $1', [email.toLowerCase()]);
  if (!rows.length) {
    await q('insert into users(email, name, password_hash) values ($1, $2, $3)', [email.toLowerCase(), email.split('@')[0], await hashPassword(pw)]);
    console.log(`Administrador criado: ${email}`);
  }
}

export async function currentUser(req) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;
  const { rows } = await q('select u.id, u.email, u.name, u.role from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires_at > now()', [token]);
  return rows[0] || null;
}

/* Reserva a tentativa antes de conferir a senha: pedidos em paralelo não furam o limite */
async function reservar(chaves) {
  return tx(async (t) => {
    for (const c of [...chaves].sort()) await t('select pg_advisory_xact_lock(hashtext($1))', [`login:${c}`]);
    const { rows } = await t("select chave, count(*)::int n, extract(epoch from min(at) + interval '15 minutes' - now())::int falta from login_tentativas where chave = any($1) and at > now() - interval '15 minutes' group by chave", [chaves]);
    const cheia = rows.filter((r) => r.n >= LIMITE);
    if (cheia.length) return { espera: Math.max(60, ...cheia.map((r) => Number(r.falta))) };
    const { rows: ids } = await t('insert into login_tentativas(chave) select unnest($1::text[]) returning id', [chaves]);
    return { ids: ids.map((r) => r.id) };
  });
}

/* Link de troca de senha: vale 30 minutos e uma vez só; no banco fica só o hash */
export async function criarLinkSenha(email) {
  const { rows } = await q('select id, email from users where email = $1', [String(email).toLowerCase().trim()]);
  if (!rows[0]) return null;
  const token = randomBytes(32).toString('hex');
  await q("insert into senha_resets(token_hash, user_id, expires_at) values ($1, $2, now() + interval '30 minutes')", [sha(token), rows[0].id]);
  return { email: rows[0].email, url: `${(process.env.PUBLIC_URL || '').replace(/\/$/, '')}/#senha-${token}` };
}
const emailLigado = () => !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
async function mandarEmail(para, url) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' }, signal: AbortSignal.timeout(12000),
    body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [para], subject: 'Trocar a senha do Radar', text: `Abra este link para criar uma senha nova. Ele vale por 30 minutos:\n\n${url}\n\nSe não foi você, ignore este e-mail.` }),
  });
  if (!res.ok) throw new Error(`E-mail não enviado: HTTP ${res.status}`);
}

export function registerAuth(app) {
  app.post('/api/login', async (req, reply) => {
    const email = String(req.body?.email || '').toLowerCase().trim().slice(0, 200);
    const chaves = [`e:${email}`, `ip:${req.ip}`];
    const vaga = await reservar(chaves);
    if (vaga.espera) return reply.code(429).header('retry-after', String(vaga.espera)).send({ error: `Muitas tentativas. Tente de novo em ${Math.ceil(vaga.espera / 60)} min.` });
    const { rows } = await q('select * from users where email = $1', [email]);
    const user = rows[0];
    const ok = await verify(String(req.body?.password || '').slice(0, 500), user?.password_hash || await senhaFalsa);
    if (!user || !ok) return reply.code(401).send({ error: 'E-mail ou senha incorretos.' });
    await q('delete from login_tentativas where chave = $1 or id = any($2::bigint[])', [chaves[0], vaga.ids]);
    const token = randomBytes(32).toString('hex');
    await q("insert into sessions(token, user_id, expires_at) values ($1, $2, now() + interval '30 days')", [token, user.id]);
    reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: DAYS * 86400 });
    await marcarEquipe(req, reply);
    return { id: user.id, email: user.email, name: user.name, role: user.role };
  });

  app.post('/api/logout', async (req, reply) => {
    const token = req.cookies?.[COOKIE];
    if (token) await q('delete from sessions where token = $1', [token]);
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async (req, reply) => {
    const u = await currentUser(req);
    if (!u) return reply.code(401).send({ error: 'Faça login.' });
    await marcarEquipe(req, reply);
    return u;
  });

  /* A resposta é igual exista ou não o e-mail, para não revelar quem tem conta */
  app.post('/api/senha/esqueci', async (req, reply) => {
    const vaga = await reservar([`r:${req.ip}`]);
    if (vaga.espera) return reply.code(429).send({ error: 'Muitos pedidos. Tente de novo em 15 min.' });
    if (!emailLigado()) return { modo: 'comando' };
    criarLinkSenha(req.body?.email || '').then((l) => l && mandarEmail(l.email, l.url)).catch((e) => req.log?.error({ error: e.message }, 'esqueci a senha'));
    return { modo: 'email' };
  });
  app.post('/api/senha/nova', async (req, reply) => {
    const vaga = await reservar([`n:${req.ip}`]);
    if (vaga.espera) return reply.code(429).send({ error: 'Muitas tentativas. Tente de novo em 15 min.' });
    const senha = String(req.body?.password || '');
    if (senha.length < 10) return reply.code(400).send({ error: 'Use uma senha com pelo menos 10 caracteres.' });
    const hash = await hashPassword(senha);
    const ok = await tx(async (t) => {
      const { rows } = await t('update senha_resets set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning user_id', [sha(String(req.body?.token || ''))]);
      if (!rows[0]) return false;
      await t('update users set password_hash = $1 where id = $2', [hash, rows[0].user_id]);
      await t('delete from sessions where user_id = $1', [rows[0].user_id]); // sai de todos os aparelhos
      await t('delete from login_tentativas where chave = (select \'e:\' || email from users where id = $1)', [rows[0].user_id]);
      return true;
    });
    return ok ? { ok: true } : reply.code(400).send({ error: 'Esse link venceu ou já foi usado. Peça outro.' });
  });

  app.post('/api/password', async (req, reply) => {
    const u = await currentUser(req);
    if (!u) return reply.code(401).send({ error: 'Faça login.' });
    const vaga = await reservar([`p:${u.id}`]);
    if (vaga.espera) return reply.code(429).send({ error: 'Muitas tentativas. Tente de novo em 15 min.' });
    const { password, atual } = req.body || {};
    const { rows } = await q('select password_hash from users where id = $1', [u.id]);
    if (!(await verify(String(atual || ''), rows[0].password_hash))) return reply.code(400).send({ error: 'A senha atual não confere.' });
    if (!password || String(password).length < 10) return reply.code(400).send({ error: 'Use uma senha com pelo menos 10 caracteres.' });
    await q('update users set password_hash = $1 where id = $2', [await hashPassword(String(password)), u.id]);
    await q('delete from sessions where user_id = $1 and token <> $2', [u.id, req.cookies[COOKIE]]);
    await q('delete from login_tentativas where id = any($1::bigint[])', [vaga.ids]);
    return { ok: true };
  });
  app.get('/api/equipe', async () => (await q('select id, email, name, role from users order by id')).rows);
}

/* Protege as rotas /api (menos login e público) */
const LIVRES = ['/api/login', '/api/logout', '/api/health', '/api/senha/esqueci', '/api/senha/nova'];
export function guard(app) {
  app.addHook('preHandler', async (req, reply) => {
    const url = req.url.split('?')[0];
    if (!url.startsWith('/api/') || LIVRES.includes(url) || url.startsWith('/api/public/')) return;
    const u = await currentUser(req);
    if (!u) return reply.code(401).send({ error: 'Faça login.' });
    req.user = u;
    lembrarIp(req.ip).catch(() => {});
  });
}
