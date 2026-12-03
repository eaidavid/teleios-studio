// Lê o conteúdo direto das fontes do site (uma fonte de verdade só):
//   frontend/src/content.js  → serviços, processo, FAQ, contato, comparação...
//   DESIGN.md                → identidade visual, voz e marca
//   site-mcp/src/pagina.js   → textos que estão escritos direto nas telas (hero, títulos das seções)
// Com a edição ligada, lê da cópia de trabalho (o rascunho aberto ou a main atualizada).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { edicaoLigada, DIR } from './repo.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const raiz = () => path.resolve(edicaoLigada ? DIR : process.env.SITE_ROOT || path.join(HERE, '..', '..'));

const modulos = new Map();
const comoModulo = async (fonte) => {
  const chave = createHash('sha1').update(fonte).digest('hex');
  if (!modulos.has(chave)) {
    if (modulos.size > 20) modulos.clear();
    modulos.set(chave, await import(`data:text/javascript;base64,${Buffer.from(fonte).toString('base64')}`));
  }
  return modulos.get(chave);
};

export async function carregar() {
  const R = raiz();
  const arquivo = path.join(R, 'frontend/src/content.js');
  if (!existsSync(arquivo)) {
    throw new Error(`Não achei ${arquivo}. Rode o MCP de dentro do repositório ou defina SITE_ROOT com a raiz do repositório.`);
  }
  // content.js e pagina.js são ESM sem imports; carregados como módulos independentes (sempre a versão atual).
  const site = await comoModulo(readFileSync(arquivo, 'utf8'));
  const arqPagina = path.join(R, 'site-mcp/src/pagina.js');
  const pagina = await comoModulo(readFileSync(existsSync(arqPagina) ? arqPagina : path.join(HERE, 'pagina.js'), 'utf8'));
  const design = existsSync(path.join(R, 'DESIGN.md')) ? readFileSync(path.join(R, 'DESIGN.md'), 'utf8') : '';
  const marca = existsSync(path.join(R, 'brand')) ? readdirSync(path.join(R, 'brand')).sort() : [];
  return { site, pagina, design, marca };
}
