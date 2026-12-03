// Cópia de trabalho do repositório + GitHub. É assim que as IAs mexem no site:
//   editam arquivos num RASCUNHO (uma branch) → salvam (commit + push + pull request)
//   → a Vercel monta a prévia → publicar = mesclar na main = agenciateleios.com.br no ar.
// O site nunca muda sem passar pela prévia e pelo "publicar".
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const run = promisify(execFile);

export const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
export const REPO = process.env.GITHUB_REPO || 'eaidavid/teleios-studio';
const API = (process.env.GITHUB_API || 'https://api.github.com').replace(/\/$/, '');
const REMOTE = process.env.GIT_REMOTE || `https://github.com/${REPO}.git`;
const PRINCIPAL = process.env.GITHUB_BRANCH || 'main';
export const DIR = path.resolve(process.env.WORK_DIR || path.join(os.homedir(), '.teleios-site-mcp', 'repo'));
export const edicaoLigada = Boolean(GITHUB_TOKEN);
const PREFIXO = 'site/';

// O que as IAs podem ler e mudar. Fora disso (Radar, backend, segredos), nada.
const PERMITIDOS = [/^frontend\/(src|public)\//, /^frontend\/(package\.json|tailwind\.config\.js|craco\.config\.js|vercel\.json)$/, /^DESIGN\.md$/, /^brand\//, /^site-mcp\/src\/pagina\.js$/];
const PROIBIDOS = [/(^|\/)\.env/, /(^|\/)node_modules\//, /\.(pem|key)$/];

export function caminhoSeguro(rel) {
  const limpo = path.posix.normalize(String(rel || '').replace(/\\/g, '/').replace(/^\/+/, ''));
  if (limpo.startsWith('..') || !PERMITIDOS.some((r) => r.test(limpo)) || PROIBIDOS.some((r) => r.test(limpo))) {
    throw new Error(`Caminho não permitido: "${rel}". Dá para mexer em frontend/src, frontend/public, DESIGN.md, brand/ e site-mcp/src/pagina.js.`);
  }
  return limpo;
}
export const permitido = (rel) => { try { caminhoSeguro(rel); return true; } catch { return false; } };

/* ------------------------------------------------------------ git */

const esconder = (s) => (GITHUB_TOKEN ? String(s).split(GITHUB_TOKEN).join('***') : String(s));
const auth = () => (GITHUB_TOKEN && REMOTE.startsWith('https://')
  ? ['-c', `http.extraHeader=Authorization: Basic ${Buffer.from(`x-access-token:${GITHUB_TOKEN}`).toString('base64')}`]
  : []);

async function git(...args) {
  try {
    const { stdout } = await run('git', [...auth(), '-C', DIR, ...args], { maxBuffer: 20 * 1024 * 1024 });
    return stdout.trim();
  } catch (e) {
    throw new Error(`git ${args[0]} falhou: ${esconder(e.stderr || e.message).trim().split('\n').slice(-3).join(' ')}`);
  }
}

// Uma operação por vez na cópia de trabalho.
let fila = Promise.resolve();
export const emOrdem = (fn) => { const p = fila.then(fn, fn); fila = p.catch(() => {}); return p; };

let pronto = null;
export function preparar() {
  pronto ||= (async () => {
    if (!existsSync(path.join(DIR, '.git'))) {
      mkdirSync(path.dirname(DIR), { recursive: true });
      try {
        await run('git', [...auth(), 'clone', '--quiet', '--branch', PRINCIPAL, REMOTE, DIR], { maxBuffer: 20 * 1024 * 1024 });
      } catch (e) {
        pronto = null;
        throw new Error(`Não consegui clonar ${REPO}: ${esconder(e.stderr || e.message).trim()}`);
      }
    }
    await git('config', 'user.name', process.env.GIT_AUTHOR_NAME || 'MCP do site Teleios');
    await git('config', 'user.email', process.env.GIT_AUTHOR_EMAIL || 'site-mcp@agenciateleios.com.br');
    return DIR;
  })();
  return pronto;
}

export const branchAtual = () => git('rev-parse', '--abbrev-ref', 'HEAD');
export const emRascunho = async () => (await branchAtual()).startsWith(PREFIXO);

/** Sem rascunho aberto: atualiza a main para ler sempre a versão no ar. */
export async function atualizarPrincipal() {
  if (await emRascunho()) return;
  await git('fetch', '--quiet', 'origin', PRINCIPAL);
  await git('checkout', '--quiet', '-B', PRINCIPAL, `origin/${PRINCIPAL}`);
  await git('reset', '--quiet', '--hard', `origin/${PRINCIPAL}`);
}

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ajustes';

export async function novoRascunho(titulo) {
  if (await emRascunho()) throw new Error(`Já existe um rascunho aberto (${await branchAtual()}). Publique ou descarte antes de abrir outro.`);
  await git('fetch', '--quiet', 'origin', PRINCIPAL);
  const data = new Date().toISOString().slice(0, 10);
  const nome = `${PREFIXO}${slug(titulo)}-${data}-${Math.random().toString(36).slice(2, 6)}`;
  await git('checkout', '--quiet', '-B', nome, `origin/${PRINCIPAL}`);
  writeFileSync(path.join(DIR, '.git', 'teleios-rascunho.json'), JSON.stringify({ titulo, branch: nome, pr: null }));
  return nome;
}

export const lerEstado = () => {
  try { return JSON.parse(readFileSync(path.join(DIR, '.git', 'teleios-rascunho.json'), 'utf8')); } catch { return null; }
};
const gravarEstado = (e) => writeFileSync(path.join(DIR, '.git', 'teleios-rascunho.json'), JSON.stringify(e));

/** Garante um rascunho aberto (abre um automaticamente na primeira edição). */
export async function garantirRascunho() {
  if (!(await emRascunho())) await novoRascunho('Ajustes no site');
  return lerEstado();
}

export const arquivoAbs = (rel) => path.join(DIR, caminhoSeguro(rel));

export function ler(rel) {
  const abs = arquivoAbs(rel);
  if (!existsSync(abs) || statSync(abs).isDirectory()) throw new Error(`Arquivo não existe: ${rel}`);
  return readFileSync(abs, 'utf8');
}

export function escrever(rel, conteudo) {
  const abs = arquivoAbs(rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, conteudo);
}

export function apagar(rel) {
  const abs = arquivoAbs(rel);
  if (!existsSync(abs)) throw new Error(`Arquivo não existe: ${rel}`);
  rmSync(abs);
}

export function listar(pasta = '') {
  if (String(pasta).split(/[\\/]/).includes('..')) throw new Error('Pasta inválida.');
  const base = path.join(DIR, pasta);
  const fora = [];
  const andar = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const abs = path.join(dir, e.name);
      const rel = path.relative(DIR, abs).split(path.sep).join('/');
      if (e.isDirectory()) andar(abs);
      else if (permitido(rel)) fora.push({ caminho: rel, bytes: statSync(abs).size });
    }
  };
  if (existsSync(base)) andar(base);
  return fora.sort((a, b) => a.caminho.localeCompare(b.caminho));
}

export async function alteracoes() {
  await git('add', '-A');
  const arquivos = await git('diff', '--cached', '--name-status', `origin/${PRINCIPAL}`);
  const diff = await git('diff', '--cached', `origin/${PRINCIPAL}`, '--', '.', ':(exclude)*.png', ':(exclude)*.jpg', ':(exclude)*.jpeg', ':(exclude)*.webp');
  return { arquivos, diff };
}

/* ------------------------------------------------------------ GitHub */

async function gh(metodo, rota, corpo) {
  const r = await fetch(`${API}/repos/${REPO}${rota}`, {
    method: metodo,
    headers: { authorization: `Bearer ${GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'teleios-site-mcp' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`GitHub ${metodo} ${rota}: ${r.status} ${dados.message || ''}`.trim());
  return dados;
}

/** Commit + push + pull request (cria na primeira vez). A Vercel monta a prévia sozinha. */
export async function salvar(mensagem) {
  const estado = await garantirRascunho();
  await git('add', '-A');
  const pendente = await git('status', '--porcelain');
  if (pendente) await git('commit', '--quiet', '-m', mensagem);
  const temCommit = await git('rev-list', '--count', `origin/${PRINCIPAL}..HEAD`);
  if (temCommit === '0') throw new Error('Nada para salvar: o rascunho é igual ao site no ar.');
  await git('push', '--quiet', '--force-with-lease', 'origin', `HEAD:refs/heads/${estado.branch}`);
  if (!estado.pr) {
    const pr = await gh('POST', '/pulls', {
      title: `Site: ${estado.titulo}`,
      head: estado.branch,
      base: PRINCIPAL,
      body: `Rascunho criado pelo MCP do site da Agência Teleios.\n\nPrimeira alteração: ${mensagem}\n\nA prévia da Vercel aparece neste pull request. Mesclar = publicar em agenciateleios.com.br.`,
    });
    estado.pr = pr.number;
    gravarEstado(estado);
  }
  return { ...estado, sha: await git('rev-parse', 'HEAD') };
}

/** Situação da prévia da Vercel para o último commit do rascunho. */
export async function previa() {
  const estado = lerEstado();
  if (!estado?.pr || !(await emRascunho())) return { situacao: 'sem rascunho salvo' };
  const sha = await git('rev-parse', 'HEAD');
  const deps = await gh('GET', `/deployments?sha=${sha}&per_page=5`);
  if (!deps.length) return { situacao: 'aguardando a Vercel começar (tente de novo em ~30 s)', sha };
  const [st] = await gh('GET', `/deployments/${deps[0].id}/statuses?per_page=1`);
  const mapa = { success: 'pronta', failure: 'falhou', error: 'falhou', pending: 'montando', in_progress: 'montando', queued: 'na fila' };
  return { situacao: mapa[st?.state] || st?.state || 'na fila', link: st?.environment_url || null, detalhes: st?.log_url || st?.target_url || null, sha };
}

export async function publicar() {
  const estado = lerEstado();
  if (!estado?.pr || !(await emRascunho())) throw new Error('Não há rascunho salvo para publicar. Use salvar_rascunho antes.');
  if ((await git('status', '--porcelain'))) throw new Error('Há alterações não salvas. Chame salvar_rascunho e confira a prévia antes de publicar.');
  const p = await previa();
  if (p.situacao === 'falhou') throw new Error(`A prévia falhou na Vercel (o site quebraria). Veja ${p.detalhes} e corrija antes de publicar.`);
  if (p.situacao !== 'pronta') throw new Error(`A prévia ainda não está pronta (${p.situacao}). Espere ficar pronta e confira antes de publicar.`);
  const r = await gh('PUT', `/pulls/${estado.pr}/merge`, { merge_method: 'squash', commit_title: `Site: ${estado.titulo} (#${estado.pr})` });
  await encerrar(estado.branch);
  return { ...estado, commit: r.sha };
}

export async function descartar() {
  const estado = lerEstado();
  if (!(await emRascunho())) throw new Error('Não há rascunho aberto.');
  if (estado?.pr) await gh('PATCH', `/pulls/${estado.pr}`, { state: 'closed' }).catch(() => {});
  await encerrar(estado?.branch || (await branchAtual()));
  return estado;
}

async function encerrar(branch) {
  await git('reset', '--quiet', '--hard');
  await git('clean', '-fdq');
  rmSync(path.join(DIR, '.git', 'teleios-rascunho.json'), { force: true });
  await git('fetch', '--quiet', 'origin', PRINCIPAL);
  await git('checkout', '--quiet', '-B', PRINCIPAL, `origin/${PRINCIPAL}`);
  await git('branch', '-D', branch).catch(() => {});
  // Depois de mesclar, a branch remota pode ir embora; se o GitHub não deixar, tudo bem.
  await git('push', '--quiet', 'origin', '--delete', branch).catch(() => {});
}

export async function historico(n = 10) {
  await git('fetch', '--quiet', 'origin', PRINCIPAL);
  const log = await git('log', `origin/${PRINCIPAL}`, `-${n}`, '--date=format:%d/%m/%Y %H:%M', '--pretty=%h · %ad · %s', '--', 'frontend', 'DESIGN.md', 'brand');
  return log;
}

/** Desfaz uma publicação: abre um rascunho que reverte o commit indicado. */
export async function reverter(commit) {
  if (!/^[0-9a-f]{6,40}$/i.test(commit)) throw new Error('Informe o código do commit (ex.: a1b2c3d), como aparece em historico.');
  await novoRascunho(`Desfazer ${commit}`);
  await git('revert', '--no-edit', commit).catch(async (e) => { await git('revert', '--abort').catch(() => {}); throw e; });
  return lerEstado();
}
