// Lê o conteúdo direto das fontes do site (uma fonte de verdade só):
//   frontend/src/content.js  → serviços, processo, FAQ, contato, comparação...
//   DESIGN.md                → identidade visual, voz e marca
//   src/pagina.js            → textos que estão escritos direto nas telas (hero, títulos das seções)
// Atualizou o site? O MCP já responde com o texto novo (no Docker, basta refazer a imagem).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RAIZ = path.resolve(process.env.SITE_ROOT || path.join(HERE, '..', '..'));

const ler = (rel) => readFileSync(path.join(RAIZ, rel), 'utf8');

let cache = null;

export async function carregar() {
  if (cache) return cache;
  const arquivo = path.join(RAIZ, 'frontend/src/content.js');
  if (!existsSync(arquivo)) {
    throw new Error(`Não achei ${arquivo}. Rode o MCP de dentro do repositório ou defina SITE_ROOT com a raiz do repositório.`);
  }
  // content.js é ESM sem imports; carregamos como módulo independente.
  const fonte = readFileSync(arquivo, 'utf8');
  const site = await import(`data:text/javascript;base64,${Buffer.from(fonte).toString('base64')}`);
  const design = existsSync(path.join(RAIZ, 'DESIGN.md')) ? ler('DESIGN.md') : '';
  const marca = existsSync(path.join(RAIZ, 'brand')) ? readdirSync(path.join(RAIZ, 'brand')).sort() : [];
  cache = { site, design, marca };
  return cache;
}
