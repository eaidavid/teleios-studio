// Ferramentas para as IAs trabalharem no site: ler o código, editar, ver prévia e publicar.
// Só existem quando GITHUB_TOKEN está definido.
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import * as repo from './repo.js';

export const INSTRUCOES_EDICAO =
  'EDIÇÃO: você também pode mudar o site. Fluxo: (1) entenda o pedido lendo o código (listar_arquivos, buscar_no_codigo, ler_arquivo); ' +
  'textos, serviços, FAQ, contato e cases ficam em frontend/src/content.js; layout e textos fixos nas telas em frontend/src/pages e components (Home.jsx, Home.css...); ' +
  'imagens em frontend/public. Ao mudar texto fixo de tela, atualize também site-mcp/src/pagina.js. (2) Edite com editar_arquivo (trocas exatas), escrever_arquivo ou enviar_imagem: ' +
  'tudo vai para um rascunho, o site no ar não muda. (3) salvar_rascunho e depois ver_previa até ficar "pronta"; mande o link da prévia para o usuário conferir. ' +
  '(4) Só chame publicar depois que o usuário aprovar a prévia explicitamente. Siga o DESIGN.md (identidade_e_voz) e não invente números, clientes ou depoimentos.';

const LINK_PR = (n) => `https://github.com/${repo.REPO}/pull/${n}`;
const TEXTO = /\.(jsx?|tsx?|css|json|md|html|svg|txt|htaccess)$/i;

// Na leitura, sem rascunho aberto, puxa a main no máximo a cada 60 s.
let ultima = 0;
export async function sincronizar() {
  if (!repo.edicaoLigada) return;
  await repo.emOrdem(async () => {
    await repo.preparar();
    if (Date.now() - ultima > 60_000 && !(await repo.emRascunho())) {
      await repo.atualizarPrincipal();
      ultima = Date.now();
    }
  });
}

// Confere se arquivos que o MCP carrega como módulo continuam válidos.
async function validar(rel, conteudo) {
  if (/\.json$/i.test(rel)) JSON.parse(conteudo);
  if (rel === 'frontend/src/content.js' || rel === 'site-mcp/src/pagina.js') {
    await import(`data:text/javascript;base64,${Buffer.from(`${conteudo}\n//${Date.now()}`).toString('base64')}`);
  }
}

async function gravarComValidacao(rel, conteudo) {
  try {
    await validar(rel, conteudo);
  } catch (e) {
    throw new Error(`A alteração deixaria ${rel} quebrado (${e.message}). Nada foi gravado; corrija e tente de novo.`);
  }
  repo.escrever(rel, conteudo);
}

async function resumoRascunho() {
  const estado = repo.lerEstado();
  if (!(await repo.emRascunho()) || !estado) return { rascunho: null, observacao: 'Nenhum rascunho aberto: o que você lê é o site no ar (main).' };
  const { arquivos } = await repo.alteracoes();
  return {
    rascunho: estado.titulo,
    branch: estado.branch,
    pull_request: estado.pr ? LINK_PR(estado.pr) : 'ainda não salvo',
    arquivos_alterados: arquivos || '(nenhum)',
    previa: estado.pr ? await repo.previa().catch((e) => ({ situacao: e.message })) : 'salve o rascunho para gerar a prévia',
  };
}

export function registrarEdicao(server, { texto, erro }) {
  const leitura = { readOnlyHint: true, openWorldHint: false };
  const escrita = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };
  const ferramenta = (nome, config, fn) => server.registerTool(nome, { inputSchema: {}, ...config }, async (args) => {
    try {
      await repo.preparar();
      return await repo.emOrdem(() => fn(args));
    } catch (e) {
      return erro(e.message);
    }
  });

  ferramenta('situacao_do_site', {
    title: 'Situação do site',
    description: 'Mostra se há rascunho aberto, os arquivos alterados, o pull request e a prévia. Use para retomar um trabalho.',
    annotations: leitura,
  }, async () => texto(await resumoRascunho()));

  ferramenta('listar_arquivos', {
    title: 'Listar arquivos do site',
    description: 'Lista os arquivos do site que podem ser lidos e editados (frontend/src, frontend/public, DESIGN.md, brand/).',
    inputSchema: { pasta: z.string().optional().describe('Ex.: frontend/src/pages') },
    annotations: leitura,
  }, async ({ pasta = '' }) => texto(repo.listar(pasta).map((a) => `${a.caminho} (${a.bytes} bytes)`).join('\n') || 'Nada encontrado.'));

  ferramenta('ler_arquivo', {
    title: 'Ler arquivo do site',
    description: 'Lê um arquivo do site (versão do rascunho aberto ou, sem rascunho, a que está no ar). Use desde/ate para ler um trecho por número de linha.',
    inputSchema: {
      caminho: z.string().describe('Ex.: frontend/src/content.js'),
      desde: z.number().int().min(1).optional(),
      ate: z.number().int().min(1).optional(),
    },
    annotations: leitura,
  }, async ({ caminho, desde, ate }) => {
    if (!TEXTO.test(caminho)) return erro('Esse arquivo não é de texto (imagem/fonte). Use listar_arquivos para ver o tamanho.');
    const linhas = repo.ler(caminho).split('\n');
    const i = (desde || 1) - 1; const f = Math.min(ate || linhas.length, i + 800);
    const corpo = linhas.slice(i, f).map((l, k) => `${String(i + k + 1).padStart(4)}| ${l}`).join('\n');
    return texto(`${caminho} (linhas ${i + 1}–${f} de ${linhas.length})\n${corpo}`);
  });

  ferramenta('buscar_no_codigo', {
    title: 'Buscar no código do site',
    description: 'Procura um texto em todos os arquivos do site e devolve arquivo, linha e trecho. Ótimo para achar onde está uma frase antes de editar.',
    inputSchema: { texto: z.string().min(2), pasta: z.string().optional() },
    annotations: leitura,
  }, async ({ texto: alvo, pasta = '' }) => {
    const procura = alvo.toLowerCase();
    const achados = [];
    for (const { caminho, bytes } of repo.listar(pasta)) {
      if (!TEXTO.test(caminho) || bytes > 500_000) continue;
      readFileSync(repo.arquivoAbs(caminho), 'utf8').split('\n').forEach((l, n) => {
        if (achados.length < 60 && l.toLowerCase().includes(procura)) achados.push(`${caminho}:${n + 1}: ${l.trim().slice(0, 220)}`);
      });
    }
    return texto(achados.join('\n') || `Nada com "${alvo}".`);
  });

  ferramenta('novo_rascunho', {
    title: 'Abrir rascunho',
    description: 'Abre um rascunho novo a partir do site no ar, com um título que descreve o trabalho (ex.: "Novo case Clínica Sol"). Opcional: a primeira edição abre um sozinho.',
    inputSchema: { titulo: z.string().min(3) },
    annotations: escrita,
  }, async ({ titulo }) => texto({ ok: true, branch: await repo.novoRascunho(titulo), proximo: 'Edite os arquivos e chame salvar_rascunho.' }));

  ferramenta('editar_arquivo', {
    title: 'Editar arquivo',
    description: 'Troca um trecho exato por outro num arquivo do site (no rascunho). "trocar" precisa aparecer uma vez só no arquivo (inclua linhas vizinhas para ficar único) ou use todas=true.',
    inputSchema: {
      caminho: z.string(),
      trocar: z.string().min(1).describe('Texto exato que existe hoje no arquivo'),
      por: z.string().describe('Texto novo (vazio apaga o trecho)'),
      todas: z.boolean().optional().describe('Trocar todas as ocorrências'),
    },
    annotations: escrita,
  }, async ({ caminho, trocar, por, todas }) => {
    await repo.garantirRascunho();
    const atual = repo.ler(caminho);
    const vezes = atual.split(trocar).length - 1;
    if (!vezes) return erro(`Não achei o trecho em ${caminho}. Leia o arquivo de novo (ler_arquivo) e copie o texto exato.`);
    if (vezes > 1 && !todas) return erro(`O trecho aparece ${vezes} vezes em ${caminho}. Inclua mais contexto para ficar único ou use todas=true.`);
    await gravarComValidacao(caminho, todas ? atual.split(trocar).join(por) : atual.replace(trocar, () => por));
    return texto(`Editado ${caminho} (${todas ? vezes : 1} troca${vezes > 1 && todas ? 's' : ''}). Continue editando ou chame salvar_rascunho.`);
  });

  ferramenta('escrever_arquivo', {
    title: 'Escrever arquivo',
    description: 'Cria um arquivo de texto ou substitui o conteúdo inteiro (no rascunho). Para mudanças pequenas prefira editar_arquivo.',
    inputSchema: { caminho: z.string(), conteudo: z.string() },
    annotations: escrita,
  }, async ({ caminho, conteudo }) => {
    if (!TEXTO.test(caminho)) return erro('Use enviar_imagem para imagens e outros arquivos binários.');
    await repo.garantirRascunho();
    await gravarComValidacao(caminho, conteudo);
    return texto(`Gravado ${caminho} (${conteudo.length} caracteres).`);
  });

  ferramenta('enviar_imagem', {
    title: 'Enviar imagem',
    description: 'Coloca uma imagem (ou outro arquivo) no site a partir de um link público ou de base64. Use frontend/public/... (vira https://agenciateleios.com.br/...) ou brand/... . Máximo 8 MB.',
    inputSchema: {
      caminho: z.string().describe('Ex.: frontend/public/cases/clinica-sol.webp'),
      url: z.string().url().optional(),
      base64: z.string().optional(),
    },
    annotations: { ...escrita, openWorldHint: true },
  }, async ({ caminho, url, base64 }) => {
    if (!url === !base64) return erro('Informe url OU base64.');
    let dados;
    if (url) {
      const r = await fetch(url);
      if (!r.ok) return erro(`Não consegui baixar a imagem (${r.status}).`);
      dados = Buffer.from(await r.arrayBuffer());
    } else {
      dados = Buffer.from(base64.replace(/^data:[^,]+,/, ''), 'base64');
    }
    if (dados.length > 8 * 1024 * 1024) return erro('Arquivo maior que 8 MB. Comprima antes (ideal: WebP até 300 KB).');
    await repo.garantirRascunho();
    repo.escrever(caminho, dados);
    const publico = caminho.startsWith('frontend/public/') ? ` Endereço no site: /${caminho.slice('frontend/public/'.length)}` : '';
    return texto(`Imagem gravada em ${caminho} (${Math.round(dados.length / 1024)} KB).${publico}`);
  });

  ferramenta('apagar_arquivo', {
    title: 'Apagar arquivo',
    description: 'Apaga um arquivo do site (no rascunho).',
    inputSchema: { caminho: z.string() },
    annotations: { ...escrita, destructiveHint: true },
  }, async ({ caminho }) => {
    await repo.garantirRascunho();
    repo.apagar(caminho);
    return texto(`Apagado ${caminho} no rascunho.`);
  });

  ferramenta('ver_alteracoes', {
    title: 'Ver alterações',
    description: 'Mostra tudo que o rascunho muda em relação ao site no ar (diff).',
    annotations: leitura,
  }, async () => {
    if (!(await repo.emRascunho())) return texto('Nenhum rascunho aberto.');
    const { arquivos, diff } = await repo.alteracoes();
    if (!arquivos) return texto('O rascunho ainda não muda nada.');
    return texto(`Arquivos:\n${arquivos}\n\n${diff.length > 60_000 ? `${diff.slice(0, 60_000)}\n… (cortado)` : diff}`);
  });

  ferramenta('salvar_rascunho', {
    title: 'Salvar rascunho e gerar prévia',
    description: 'Salva as alterações (commit), envia ao GitHub e abre/atualiza o pull request. A Vercel monta a prévia em 1–2 minutos: depois chame ver_previa. NÃO publica.',
    inputSchema: { descricao: z.string().min(3).describe('O que mudou, em uma frase (ex.: "Novo case da Clínica Sol")') },
    annotations: { ...escrita, openWorldHint: true },
  }, async ({ descricao }) => {
    const r = await repo.salvar(descricao);
    return texto({ ok: true, pull_request: LINK_PR(r.pr), proximo: 'Chame ver_previa em ~1 minuto e mande o link para o usuário aprovar.' });
  });

  ferramenta('ver_previa', {
    title: 'Ver prévia',
    description: 'Situação e link da prévia da Vercel do rascunho salvo (pronta, montando ou falhou). A prévia só abre para quem está logado na Vercel da agência.',
    annotations: { ...leitura, openWorldHint: true },
  }, async () => {
    const p = await repo.previa();
    const e = repo.lerEstado();
    return texto({ ...p, pull_request: e?.pr ? LINK_PR(e.pr) : null });
  });

  ferramenta('publicar', {
    title: 'Publicar no site',
    description: 'Coloca o rascunho NO AR em agenciateleios.com.br (mescla o pull request na main; a Vercel publica em ~1–2 min). Só use depois que o usuário viu a prévia e aprovou. Exige confirmacao="publicar".',
    inputSchema: { confirmacao: z.literal('publicar').describe('Escreva exatamente "publicar"') },
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  }, async () => {
    const r = await repo.publicar();
    return texto({ ok: true, publicado: r.titulo, commit: r.commit, site: 'https://agenciateleios.com.br', observacao: 'A Vercel leva 1–2 minutos para colocar no ar. Se der problema, use historico e desfazer_publicacao.' });
  });

  ferramenta('descartar_rascunho', {
    title: 'Descartar rascunho',
    description: 'Joga fora o rascunho aberto (fecha o pull request). O site no ar não muda.',
    annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
  }, async () => {
    const e = await repo.descartar();
    return texto(`Rascunho "${e?.titulo || 'sem título'}" descartado.`);
  });

  ferramenta('historico', {
    title: 'Histórico de publicações',
    description: 'Últimas mudanças que foram ao ar no site (código, data e descrição).',
    inputSchema: { quantidade: z.number().int().min(1).max(50).optional() },
    annotations: { ...leitura, openWorldHint: true },
  }, async ({ quantidade = 10 }) => texto((await repo.historico(quantidade)) || 'Sem histórico.'));

  ferramenta('desfazer_publicacao', {
    title: 'Desfazer publicação',
    description: 'Abre um rascunho que desfaz uma mudança já publicada (pelo código do historico). Depois é o fluxo normal: salvar_rascunho, ver_previa, publicar.',
    inputSchema: { commit: z.string().describe('Código do commit, ex.: a1b2c3d') },
    annotations: escrita,
  }, async ({ commit }) => {
    const e = await repo.reverter(commit);
    return texto({ ok: true, rascunho: e.titulo, proximo: 'Chame salvar_rascunho, confira a prévia e publique.' });
  });

}
