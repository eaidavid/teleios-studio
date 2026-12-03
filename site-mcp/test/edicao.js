// Teste do fluxo de edição sem tocar no GitHub de verdade:
// um repositório "remoto" local + uma API do GitHub falsa.
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const tmp = mkdtempSync(path.join(os.tmpdir(), 'site-mcp-'));
const remoto = path.join(tmp, 'remoto.git');
execFileSync('git', ['clone', '--quiet', '--bare', '--branch', 'main', RAIZ, remoto]);

const chamadas = [];
const api = http.createServer((req, res) => {
  chamadas.push(`${req.method} ${req.url}`);
  const r = (b) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(b)); };
  if (req.url.endsWith('/pulls') && req.method === 'POST') return r({ number: 42 });
  if (req.url.includes('/deployments?')) return r([{ id: 7 }]);
  if (req.url.includes('/deployments/7/statuses')) return r([{ state: 'success', environment_url: 'https://previa.exemplo.vercel.app' }]);
  if (req.url.endsWith('/merge')) return r({ sha: 'abc123' });
  return r({});
}).listen(0);
const porta = api.address().port;

const client = new Client({ name: 'teste', version: '1.0.0' });
await client.connect(new StdioClientTransport({
  command: 'node', args: ['src/stdio.js'],
  env: { ...process.env, GITHUB_TOKEN: 'falso', GIT_REMOTE: remoto, GITHUB_API: `http://127.0.0.1:${porta}`, WORK_DIR: path.join(tmp, 'trabalho') },
}));
const chamar = async (name, args = {}, esperaErro = false) => {
  const r = await client.callTool({ name, arguments: args });
  const t = r.content[0].text;
  if (Boolean(r.isError) !== esperaErro) throw new Error(`${name}: ${t}`);
  console.log(`${esperaErro ? 'ok (erro esperado)' : 'ok'} ${name}: ${t.split('\n')[0].slice(0, 110)}`);
  return t;
};

const { tools } = await client.listTools();
console.log(`${tools.length} ferramentas`);
await chamar('situacao_do_site');
await chamar('buscar_no_codigo', { texto: 'Quanto custa' });
await chamar('ler_arquivo', { caminho: 'frontend/src/content.js', desde: 1, ate: 5 });
await chamar('ler_arquivo', { caminho: 'radar/README.md' }, true);
await chamar('ler_arquivo', { caminho: 'frontend/.env' }, true);
await chamar('editar_arquivo', { caminho: 'frontend/src/content.js', trocar: "q: 'Quanto custa?'", por: "q: 'Quanto custa o trabalho?'" });
await chamar('editar_arquivo', { caminho: 'frontend/src/content.js', trocar: 'export const faq = [', por: 'export const faq = [[' }, true);
const faq = await chamar('perguntas_frequentes', { busca: 'trabalho' });
if (!faq.includes('Quanto custa o trabalho?')) throw new Error('leitura não refletiu a edição do rascunho');
await chamar('enviar_imagem', { caminho: 'frontend/public/teste.png', base64: 'iVBORw0KGgo=' });
await chamar('ver_alteracoes');
await chamar('publicar', { confirmacao: 'publicar' }, true);
await chamar('salvar_rascunho', { descricao: 'Ajusta pergunta de preço' });
await chamar('ver_previa');
await chamar('situacao_do_site');
await chamar('publicar', { confirmacao: 'publicar' });
const depois = await chamar('situacao_do_site');
if (!depois.includes('Nenhum rascunho')) throw new Error('rascunho deveria ter fechado');
const branches = execFileSync('git', ['-C', remoto, 'branch', '--list', 'site/*']).toString().trim();
console.log('branches site/* no remoto depois de publicar:', branches || '(nenhuma)');
await chamar('novo_rascunho', { titulo: 'Teste descartar' });
await chamar('escrever_arquivo', { caminho: 'frontend/src/novo.txt', conteudo: 'oi' });
await chamar('descartar_rascunho');
await chamar('historico', { quantidade: 3 });
console.log('API do GitHub chamada:', chamadas.join(' | '));
await client.close();
api.close();
