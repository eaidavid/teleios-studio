// Modo remoto (claude.ai, ChatGPT, qualquer cliente MCP por URL): Streamable HTTP, sem sessão.
//   PORT=3100 node src/http.js
// Com MCP_TOKEN definido, a URL vira /mcp/<MCP_TOKEN> (ou Authorization: Bearer <MCP_TOKEN>).
// Sem MCP_TOKEN, fica aberta em /mcp (só leitura; o conteúdo já é público no site).
// Com GITHUB_TOKEN, liga a edição e MCP_TOKEN passa a ser obrigatório.
import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { criarServidor } from './servidor.js';
import { edicaoLigada } from './repo.js';

const PORT = Number(process.env.PORT || 3100);
const TOKEN = process.env.MCP_TOKEN || '';


if (edicaoLigada && !TOKEN) {
  console.error('Com GITHUB_TOKEN (edição ligada), MCP_TOKEN é obrigatório: senão qualquer pessoa com a URL mexe no site.');
  process.exit(1);
}

await criarServidor(); // valida o conteúdo já na partida

const tokenOk = (t) => {
  if (!TOKEN) return true;
  const a = Buffer.from(t || ''); const b = Buffer.from(TOKEN);
  return a.length === b.length && timingSafeEqual(a, b);
};

const json = (res, code, body, extra = {}) => {
  res.writeHead(code, { 'content-type': 'application/json', ...extra });
  res.end(JSON.stringify(body));
};

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, DELETE, OPTIONS',
  'access-control-allow-headers': 'content-type, authorization, mcp-session-id, mcp-protocol-version',
  'access-control-expose-headers': 'mcp-session-id',
};

const lerCorpo = (req) => new Promise((ok, falha) => {
  let dados = '';
  req.on('data', (p) => { dados += p; if (dados.length > 1e6) req.destroy(); });
  req.on('end', () => { try { ok(dados ? JSON.parse(dados) : undefined); } catch (e) { falha(e); } });
  req.on('error', falha);
});

http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  if (url.pathname === '/' || url.pathname === '/saude') return json(res, 200, { ok: true, mcp: TOKEN ? '/mcp/<token>' : '/mcp' });

  const m = url.pathname.match(/^\/mcp(?:\/([^/]+))?\/?$/);
  if (!m) return json(res, 404, { error: 'Não encontrado.' });
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!tokenOk(m[1] || bearer)) return json(res, 404, { error: 'Não encontrado.' });
  if (req.method !== 'POST') return json(res, 405, { jsonrpc: '2.0', error: { code: -32000, message: 'Use POST.' }, id: null }, { allow: 'POST' });

  let corpo;
  try { corpo = await lerCorpo(req); } catch { return json(res, 400, { jsonrpc: '2.0', error: { code: -32700, message: 'JSON inválido.' }, id: null }); }
  const server = await criarServidor();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, corpo);
}).listen(PORT, () => console.log(`MCP do site da Teleios em http://localhost:${PORT}${TOKEN ? '/mcp/<token>' : '/mcp'}`));
