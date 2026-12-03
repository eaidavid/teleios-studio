# MCP do site da Agência Teleios

Servidor [MCP](https://modelcontextprotocol.io) com **tudo que está no site agenciateleios.com.br**, para qualquer IA
(Claude, ChatGPT, Cursor, Windsurf, n8n…) consultar a agência como fonte oficial.

O conteúdo é lido direto do código do site, sem cópia:
- `frontend/src/content.js`: serviços, processo, comparação, público, FAQ, contato, redes, cases;
- `DESIGN.md` e `brand/`: identidade visual, voz e arquivos de marca;
- `src/pagina.js`: textos escritos direto nas telas (hero, títulos das seções, formulário). **Se mudar esses textos no site, atualize aqui.**

## Ferramentas

| Ferramenta | O que devolve |
|---|---|
| `sobre_a_agencia` | Visão geral: promessa, manifesto, nome, serviços, público, contato |
| `servicos` | Os 5 serviços + tecnologia (ou um só, por `id`: marca, conteudo, trafego, video, site) |
| `como_funciona` | Os 4 passos do processo |
| `por_que_teleios` | Dores do cliente, comparação, para quem é / não é |
| `perguntas_frequentes` | FAQ, com filtro opcional |
| `cases` | Cases publicados (hoje nenhum, e ele avisa para não inventar) |
| `contato` | WhatsApp, e-mail, redes, formulário |
| `link_whatsapp` | Link de WhatsApp com mensagem pronta (igual ao formulário do site) |
| `identidade_e_voz` | Cores, tipografia, layout, movimento, logo e tom de voz |
| `site_completo` | O site inteiro em Markdown |
| `search` / `fetch` | Busca e leitura por trechos (formato exigido pelo ChatGPT) |

Também tem 2 **recursos** (`teleios://site`, `teleios://identidade`) e o **prompt** `escrever_como_teleios`.

## Usar no computador (stdio)

```bash
cd site-mcp && npm install
```

**Claude Code:**
```bash
claude mcp add teleios-site -- node /CAMINHO/teleios-studio/site-mcp/src/stdio.js
```

**Claude Desktop / Cursor / Windsurf** (arquivo de configuração de MCP):
```json
{
  "mcpServers": {
    "teleios-site": { "command": "node", "args": ["/CAMINHO/teleios-studio/site-mcp/src/stdio.js"] }
  }
}
```

## Publicar na VPS (URL para claude.ai e ChatGPT)

1. **DNS:** registro A `mcp` → IP da VPS.
2. **Coolify:** novo recurso Docker Compose a partir deste repositório, arquivo `site-mcp/docker-compose.yml`,
   domínio `https://mcp.agenciateleios.com.br` no serviço `site-mcp`, porta 3100.
3. **Opcional:** `MCP_TOKEN` (gere com `openssl rand -hex 24`). Sem token a URL fica aberta, o que é aceitável porque
   o conteúdo já é público no site.
4. **Deploy.** Teste em `https://mcp.agenciateleios.com.br/saude`.

URL do conector: `https://mcp.agenciateleios.com.br/mcp` (ou `/mcp/<MCP_TOKEN>`).

- **claude.ai:** Configurações → Conectores → Adicionar conector personalizado → cole a URL.
- **ChatGPT:** Configurações → Apps e conectores → Modo desenvolvedor → Criar → cole a URL, autenticação "Nenhuma".
- **Outras IAs / n8n / API da Anthropic:** qualquer cliente MCP "Streamable HTTP" com a mesma URL.

## Rodar localmente

```bash
npm start                 # HTTP em http://localhost:3100/mcp
npm test                  # chama todas as ferramentas
npx @modelcontextprotocol/inspector node src/stdio.js   # inspecionar no navegador
```
