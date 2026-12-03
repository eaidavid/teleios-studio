// Teste rápido: sobe o servidor por stdio e chama todas as ferramentas.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'teste', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: 'node', args: ['src/stdio.js'] }));
const { tools } = await client.listTools();
console.log('ferramentas:', tools.map((t) => t.name).join(', '));
const chamadas = [
  ['sobre_a_agencia', {}], ['servicos', {}], ['servicos', { id: 'trafego' }], ['como_funciona', {}], ['por_que_teleios', {}],
  ['perguntas_frequentes', { busca: 'contrato' }], ['cases', {}], ['contato', {}],
  ['link_whatsapp', { nome: 'Ana', empresa: 'Clínica Sol', interesses: ['Site'] }], ['identidade_e_voz', { parte: 'voz' }],
  ['site_completo', {}], ['search', { query: 'quanto custa' }], ['fetch', { id: 'servico-site' }],
];
for (const [nome, args] of chamadas) {
  const r = await client.callTool({ name: nome, arguments: args });
  if (r.isError) throw new Error(`${nome} falhou: ${r.content[0].text}`);
  console.log(`ok ${nome} (${r.content[0].text.length} caracteres)`);
}
const { resources } = await client.listResources();
for (const r of resources) await client.readResource({ uri: r.uri });
const { prompts } = await client.listPrompts();
await client.getPrompt({ name: 'escrever_como_teleios', arguments: { pedido: 'legenda' } });
console.log(`ok ${resources.length} recursos, ${prompts.length} prompt`);
await client.close();
