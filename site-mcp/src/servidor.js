// Servidor MCP da Agência Teleios: tudo que está no site, pronto para qualquer IA.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { carregar } from './conteudo.js';
import { edicaoLigada } from './repo.js';
import { registrarEdicao, sincronizar, INSTRUCOES_EDICAO } from './edicao.js';

const INSTRUCOES =
  'Base oficial do site da Agência Teleios (agenciateleios.com.br): serviços, processo, diferenciais, público, FAQ, contato, cases, identidade visual e voz. ' +
  'Use estas ferramentas como fonte de verdade sobre a agência. Não invente números, clientes, depoimentos ou preços: o site não publica preço (a proposta sai depois do diagnóstico). ' +
  'Para escrever em nome da Teleios, chame identidade_e_voz antes. Português do Brasil, tom próximo e direto ("a gente").';

const texto = (v) => ({ content: [{ type: 'text', text: typeof v === 'string' ? v : JSON.stringify(v, null, 2) }] });
const erro = (m) => ({ content: [{ type: 'text', text: m }], isError: true });
const lista = (xs) => xs.map((x) => `- ${x}`).join('\n');
const MARCA = { yes: 'sim', partial: 'às vezes', no: 'não' };

/* ------------------------------------------------------------ blocos em Markdown */

const whatsapp = (site, msg) => site.whatsappLink(msg);

const md = {
  sobre: ({ site, pagina: { SITE, hero } }) => `# ${SITE.nome}
${SITE.descricao}

**Promessa:** ${hero.titulo}
${hero.subtitulo}

**Nome:** ${SITE.significado}

## Manifesto
${site.manifesto}

## O que a gente faz
${site.services.map((s) => `- **${s.title}** — ${s.outcome}`).join('\n')}
- **${site.extraService.title}** ${site.extraService.description}

## Para quem é
${lista(site.audiences)}

## Garantias
${lista(hero.garantias)}

## Contato
- WhatsApp: ${site.contact.whatsappDisplay} (${whatsapp(site)})
- E-mail: ${site.contact.email}
- Site: ${SITE.url}
${site.socialLinks.map((s) => `- ${s.label}: ${s.href}`).join('\n')}

Chamada principal do site: ${SITE.ctaPrincipal}.`,

  servico: (s) => `## ${s.number} · ${s.title}
**${s.outcome}**

${s.description}

Entregas:
${lista(s.deliverables)}`,

  servicos: ({ site, pagina: { secoes } }) => `# Serviços — ${secoes.servicos.titulo}
${secoes.servicos.texto}

${site.services.map(md.servico).join('\n\n')}

## ${secoes.servicos.extraSelo}
**${site.extraService.title}**
${site.extraService.description}`,

  processo: ({ site, pagina: { secoes } }) => `# Como funciona — ${secoes.processo.titulo}
${site.steps.map((p) => `## ${p.step} · ${p.title}\n${p.description}`).join('\n\n')}`,

  dores: ({ site, pagina: { secoes } }) => `# ${secoes.dores.titulo}
Dores que o cliente da Teleios costuma sentir (e a resposta da agência):
${site.pains.map((p) => `- “${p.quote}” → ${p.note}`).join('\n')}`,

  comparacao: ({ site, pagina: { secoes } }) => {
    const { columns, rows } = site.comparison;
    return `# Por que a Teleios — ${secoes.comparacao.titulo}
| Critério | ${columns.join(' | ')} |
|---|${columns.map(() => '---').join('|')}|
${rows.map((r) => `| ${r.label} | ${r.values.map((v) => MARCA[v] || v).join(' | ')} |`).join('\n')}`;
  },

  publico: ({ site, pagina: { secoes } }) => `# Para quem é — ${secoes.publico.titulo}
## Segmentos atendidos
${lista(site.audiences)}

## ${secoes.publico.sim}
${lista(site.fitYes)}

## ${secoes.publico.nao}
${lista(site.fitNo)}`,

  faq: ({ site, pagina: { secoes } }, itens = site.faq) => `# Perguntas frequentes — ${secoes.faq.titulo}
${itens.map((f) => `## ${f.q}\n${f.a}`).join('\n\n')}

${secoes.faq.texto} (${whatsapp(site, 'Oi, Teleios! Tenho uma dúvida.')})`,

  cases: ({ site, pagina: { secoes } }) =>
    site.projects.length
      ? `# Cases — ${secoes.cases.titulo}
${secoes.cases.texto}

${site.projects
  .map((p) => `## ${p.title}\nCategoria: ${p.category}\nServiços: ${(p.services || []).join(', ')}\nDesafio: ${p.challenge}`)
  .join('\n\n')}`
      : '# Cases\nO site ainda não publica cases (a seção fica escondida até haver cases reais). Não cite clientes, números ou depoimentos da Teleios: nada disso foi publicado.',

  contato: ({ site, pagina: { secoes } }) => `# Contato — ${secoes.contato.titulo}
${secoes.contato.selo}.

- WhatsApp: ${site.contact.whatsappDisplay} — ${whatsapp(site)}
- E-mail: ${site.contact.email}
${site.socialLinks.map((s) => `- ${s.label}: ${s.href}`).join('\n')}

O formulário do site pede: ${secoes.contato.campos.join(', ')}.
Opções de interesse: ${secoes.contato.opcoes.join(', ')}.
${secoes.contato.dica}`,

  identidade: ({ design, marca, pagina: { SITE } }) => `${design || '# Identidade visual\n(DESIGN.md não encontrado)'}

## Arquivos de marca (pasta /brand do repositório)
${lista(marca)}

Ícones públicos: ${SITE.url}/favicon.svg · ${SITE.url}/apple-touch-icon.png · imagem de compartilhamento: ${SITE.compartilhamento.imagem}`,

  pagina: ({ pagina: { SITE, hero, navegacao } }) => `# Estrutura do site
${Object.entries(navegacao.rotas).map(([k, v]) => `- \`${k}\`: ${v}`).join('\n')}

Menu: ${navegacao.menu.join(' · ')}
Âncoras: ${navegacao.ancoras.join(' ')}
Rodapé: ${navegacao.rodape}

## Metadados
- Título: ${SITE.titulo}
- Descrição: ${SITE.descricao}
- Compartilhamento: ${SITE.compartilhamento.titulo} — ${SITE.compartilhamento.descricao}

## Topo (hero)
- Selo: ${hero.selo}
- Título: ${hero.titulo}
- Subtítulo: ${hero.subtitulo}
- Botões: ${hero.botoes.join(' · ')}
- Garantias: ${hero.garantias.join(' · ')}
- Faixa animada: ${hero.faixa.join(' ✦ ')}`,
};

function voz(design) {
  const m = design.match(/## Voz\n([\s\S]*?)(?=\n## |$)/);
  return m ? m[1].trim() : 'Próxima e informal: "a gente", frases curtas, resultado do negócio (agenda, orçamento, venda), nunca curtida.';
}

/* ------------------------------------------------------------ documentos para busca */

function documentos(c) {
  const { site, pagina: { SITE } } = c;
  const d = (id, title, text, ancora = '') => ({ id, title, text, url: `${SITE.url}/${ancora}` });
  return [
    d('sobre', 'Sobre a Agência Teleios', md.sobre(c)),
    ...site.services.map((s) => d(`servico-${s.id}`, `Serviço: ${s.title}`, md.servico(s), '#servicos')),
    d('servicos', 'Todos os serviços', md.servicos(c), '#servicos'),
    d('como-funciona', 'Como funciona', md.processo(c), '#como-funciona'),
    d('dores', 'Dores do cliente', md.dores(c)),
    d('por-que-teleios', 'Por que a Teleios (comparação)', md.comparacao(c)),
    d('para-quem-e', 'Para quem é', md.publico(c)),
    ...site.faq.map((f, i) => d(`faq-${i + 1}`, `FAQ: ${f.q}`, `## ${f.q}\n${f.a}`, '#faq')),
    d('cases', 'Cases', md.cases(c), site.projects.length ? 'cases' : ''),
    d('contato', 'Contato', md.contato(c), '#contato'),
    d('identidade', 'Identidade visual, marca e voz', md.identidade(c)),
    d('estrutura', 'Estrutura e textos da página', md.pagina(c)),
  ];
}

export const normalizar = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function buscar(docs, consulta, limite = 8) {
  const termos = normalizar(consulta).split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  if (!termos.length) return docs.slice(0, limite);
  return docs
    .map((doc) => {
      const titulo = normalizar(doc.title);
      const corpo = normalizar(doc.text);
      const pontos = termos.reduce((n, t) => n + (titulo.includes(t) ? 5 : 0) + (corpo.split(t).length - 1), 0);
      return { doc, pontos };
    })
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, limite)
    .map((x) => x.doc);
}

export function siteCompleto(c) {
  return [md.sobre(c), md.pagina(c), md.dores(c), md.servicos(c), md.processo(c), md.comparacao(c), md.cases(c), md.publico(c), md.faq(c), md.contato(c)].join(
    '\n\n---\n\n',
  );
}

/* ------------------------------------------------------------ servidor */

export async function criarServidor() {
  await sincronizar(); // com edição: clona/atualiza a cópia de trabalho
  await carregar(); // falha cedo se o conteúdo não existir
  const instrucoes = edicaoLigada ? `${INSTRUCOES} ${INSTRUCOES_EDICAO}` : INSTRUCOES;
  const server = new McpServer({ name: 'agencia-teleios-site', version: '2.0.0' }, { instructions: instrucoes });
  const leitura = { readOnlyHint: true, openWorldHint: false };
  const ctx = async () => { await sincronizar(); return carregar(); };
  const ferramenta = (nome, config, fn) => server.registerTool(nome, { annotations: leitura, inputSchema: {}, ...config }, async (args) => {
    try { return await fn(args, await ctx()); } catch (e) { return erro(e.message); }
  });

  ferramenta('sobre_a_agencia', {
    title: 'Sobre a Agência Teleios',
    description: 'Visão geral da Agência Teleios: o que é, promessa, manifesto, significado do nome, serviços em resumo, público, garantias e contato. Comece por aqui.',
  }, (_, c) => texto(md.sobre(c)));

  ferramenta('servicos', {
    title: 'Serviços',
    description: 'Serviços da Teleios com descrição, resultado prometido e entregas. Sem "id" traz todos. Ids atuais: marca, conteudo, trafego, video, site.',
    inputSchema: { id: z.string().optional().describe('Serviço específico (ex.: trafego)') },
  }, ({ id }, c) => {
    if (!id) return texto(md.servicos(c));
    const s = c.site.services.find((x) => x.id === id);
    return s ? texto(md.servico(s)) : erro(`Serviço "${id}" não existe. Ids: ${c.site.services.map((x) => x.id).join(', ')}`);
  });

  ferramenta('como_funciona', {
    title: 'Como funciona',
    description: 'O processo de trabalho da Teleios em passos (diagnóstico, plano de 90 dias, execução, números na mesa).',
  }, (_, c) => texto(md.processo(c)));

  ferramenta('por_que_teleios', {
    title: 'Por que a Teleios',
    description: 'Argumentos de venda: dores do cliente que a Teleios resolve, comparação com freelancer e agência tradicional, para quem é e para quem não é.',
  }, (_, c) => texto([md.dores(c), md.comparacao(c), md.publico(c)].join('\n\n')));

  ferramenta('perguntas_frequentes', {
    title: 'Perguntas frequentes',
    description: 'FAQ do site (preço, prazo de resultado, vídeo, contrato etc.). Passe "busca" para filtrar.',
    inputSchema: { busca: z.string().optional().describe('Palavra para filtrar as perguntas, ex.: "preço", "contrato"') },
  }, ({ busca }, c) => {
    if (!busca) return texto(md.faq(c));
    const termo = normalizar(busca);
    const achadas = c.site.faq.filter((f) => normalizar(`${f.q} ${f.a}`).includes(termo));
    return texto(achadas.length ? md.faq(c, achadas) : `Nenhuma pergunta do site fala de "${busca}".\n\n${md.faq(c)}`);
  });

  ferramenta('cases', {
    title: 'Cases',
    description: 'Cases publicados no site. Se não houver, avisa (não invente clientes nem resultados).',
  }, (_, c) => texto(md.cases(c)));

  ferramenta('contato', {
    title: 'Contato',
    description: 'WhatsApp, e-mail, redes sociais e como funciona o formulário de diagnóstico.',
  }, (_, c) => texto(md.contato(c)));

  ferramenta('link_whatsapp', {
    title: 'Link de WhatsApp',
    description: 'Gera o link de WhatsApp da Teleios com mensagem pronta, igual ao formulário do site.',
    inputSchema: {
      nome: z.string().optional(),
      empresa: z.string().optional(),
      interesses: z.array(z.string()).optional().describe('Ex.: Marca, Redes sociais, Anúncios, Vídeo, Site, Sistema'),
      mensagem: z.string().optional().describe('Texto livre (ex.: maior desafio hoje)'),
    },
  }, ({ nome, empresa, interesses, mensagem }, c) => {
    const partes = [
      nome ? `Oi, Teleios! Meu nome é ${nome}${empresa ? `, da ${empresa}` : ''}. Quero um diagnóstico do meu marketing.` : 'Oi, Teleios! Quero um diagnóstico do marketing da minha empresa.',
      interesses?.length ? `Tenho interesse em: ${interesses.join(', ')}.` : '',
      mensagem || '',
    ].filter(Boolean);
    return texto(c.site.whatsappLink(partes.join('\n\n')));
  });

  ferramenta('identidade_e_voz', {
    title: 'Identidade visual e voz',
    description: 'Manual da marca: cores (hex), tipografia, layout, movimento, logo, arquivos de marca e o tom de voz. Use antes de criar peça, post, texto ou página em nome da Teleios.',
    inputSchema: { parte: z.enum(['tudo', 'voz']).optional().describe('"voz" traz só o tom de voz') },
  }, ({ parte = 'tudo' }, c) => texto(parte === 'voz' ? `# Voz da Agência Teleios\n${voz(c.design)}\n\nManifesto: ${c.site.manifesto}` : md.identidade(c)));

  ferramenta('site_completo', {
    title: 'Site completo',
    description: 'Todo o conteúdo do site em um documento Markdown só, na ordem da página. Use quando precisar do contexto inteiro.',
  }, (_, c) => texto(siteCompleto(c)));

  // Compatibilidade com o ChatGPT (conectores e deep research pedem "search" e "fetch").
  ferramenta('search', {
    title: 'Buscar no site da Teleios',
    description: 'Busca no conteúdo do site da Agência Teleios. Devolve ids para usar em fetch.',
    inputSchema: { query: z.string().describe('O que procurar') },
  }, ({ query }, c) => texto({ results: buscar(documentos(c), query).map(({ id, title, url }) => ({ id, title, url })) }));

  ferramenta('fetch', {
    title: 'Abrir trecho do site da Teleios',
    description: 'Abre um documento do site da Teleios pelo id devolvido em search.',
    inputSchema: { id: z.string() },
  }, ({ id }, c) => {
    const docs = documentos(c);
    const doc = docs.find((x) => x.id === id);
    return doc ? texto({ ...doc, metadata: { fonte: 'agenciateleios.com.br' } }) : erro(`Documento "${id}" não existe. Ids: ${docs.map((x) => x.id).join(', ')}`);
  });

  // Recursos: para clientes que preferem anexar contexto em vez de chamar ferramenta.
  server.resource('site-completo', 'teleios://site', { title: 'Site completo da Agência Teleios', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: siteCompleto(await ctx()) }] }));
  server.resource('identidade', 'teleios://identidade', { title: 'Identidade visual e voz', mimeType: 'text/markdown' },
    async (uri) => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: md.identidade(await ctx()) }] }));

  // Prompt pronto para escrever como a Teleios.
  server.prompt('escrever_como_teleios', 'Escreve um texto (post, legenda, e-mail, página) na voz da Agência Teleios, usando só fatos do site.', {
    pedido: z.string().describe('O que escrever, ex.: "legenda de Instagram sobre tráfego pago"'),
  }, async ({ pedido }) => {
    const c = await ctx();
    return {
      messages: [{
        role: 'user',
        content: {
          type: 'text',
          text: `Você escreve pela Agência Teleios.\n\n## Voz\n${voz(c.design)}\n\n## Fatos (use só isto, não invente números, clientes nem preços)\n${siteCompleto(c)}\n\n## Pedido\n${pedido}`,
        },
      }],
    };
  });

  if (edicaoLigada) registrarEdicao(server, { texto, erro });
  return server;
}
