# MCP do site da Agência Teleios

Servidor [MCP](https://modelcontextprotocol.io) para qualquer IA (Claude, ChatGPT, Cursor, n8n…) **consultar e trabalhar
no site agenciateleios.com.br**: ler, editar textos e código, subir imagens, ver a prévia e publicar.

## Como as IAs mexem no site (sem risco de quebrar o que está no ar)

```
editar  →  rascunho (branch site/...)  →  salvar_rascunho (pull request)  →  prévia da Vercel
                                                                               ↓ você aprova
                                                         publicar  →  main  →  agenciateleios.com.br
```

- Nada vai ao ar sem `publicar`, e a IA é instruída a só publicar depois que você aprovar a prévia.
- `publicar` recusa se a prévia falhou na Vercel (site quebrado) ou ainda está montando.
- Toda publicação fica no histórico do GitHub; `desfazer_publicacao` volta qualquer uma.
- As IAs só alcançam `frontend/src`, `frontend/public`, `DESIGN.md`, `brand/` e `site-mcp/src/pagina.js`.
  O Radar, o backend e os arquivos `.env` ficam fora do alcance.
- Edições em `content.js` que quebrariam o arquivo são recusadas na hora.

## Ferramentas

**Consulta** (sempre disponíveis)

| Ferramenta | O que devolve |
|---|---|
| `sobre_a_agencia` | Visão geral: promessa, manifesto, nome, serviços, público, contato |
| `servicos` | Os serviços (ou um só, por `id`) |
| `como_funciona` | Os passos do processo |
| `por_que_teleios` | Dores do cliente, comparação, para quem é / não é |
| `perguntas_frequentes` | FAQ, com filtro opcional |
| `cases` | Cases publicados (hoje nenhum, e ele avisa para não inventar) |
| `contato` / `link_whatsapp` | Contatos e link de WhatsApp com mensagem pronta |
| `identidade_e_voz` | Cores, tipografia, layout, movimento, logo e tom de voz |
| `site_completo` | O site inteiro em Markdown |
| `search` / `fetch` | Busca no formato exigido pelo ChatGPT |

Também tem os recursos `teleios://site` e `teleios://identidade` e o prompt `escrever_como_teleios`.

**Trabalho no site** (com `GITHUB_TOKEN`)

| Ferramenta | O que faz |
|---|---|
| `situacao_do_site` | Rascunho aberto, arquivos alterados, pull request e prévia |
| `listar_arquivos` / `ler_arquivo` / `buscar_no_codigo` | Navegar no código do site |
| `novo_rascunho` | Abre um rascunho com título (a primeira edição já abre um sozinha) |
| `editar_arquivo` / `escrever_arquivo` / `apagar_arquivo` | Mudar arquivos no rascunho |
| `enviar_imagem` | Sobe imagem por link ou base64 (ex.: `frontend/public/cases/x.webp`) |
| `ver_alteracoes` | Diferença entre o rascunho e o site no ar |
| `salvar_rascunho` | Commit, push e pull request; a Vercel gera a prévia |
| `ver_previa` | Situação e link da prévia (pronta, montando ou falhou) |
| `publicar` | Põe no ar (exige `confirmacao: "publicar"`) |
| `descartar_rascunho` | Joga o rascunho fora |
| `historico` / `desfazer_publicacao` | Ver e desfazer publicações |

Exemplos de pedido para a IA:
- *"Adiciona no FAQ a pergunta 'Vocês atendem fora de Sorocaba?' com a resposta 'Sim, atendemos o Brasil todo, tudo online.' e me manda a prévia."*
- *"Cadastra o case da Clínica Sol (identidade visual + site) com esta foto: <link>."*
- *"Troca o título do topo para 'Marketing que enche a agenda' e deixa o botão principal maior."*

## Configurar o token do GitHub

Crie um token *fine-grained* em GitHub → Settings → Developer settings → Fine-grained tokens:
- **Repositório:** só `eaidavid/teleios-studio`
- **Permissões:** Contents (leitura e escrita), Pull requests (leitura e escrita) e Deployments (leitura)

Sem `GITHUB_TOKEN`, o MCP funciona só para consulta.

## Publicar na VPS (URL para claude.ai e ChatGPT)

1. **DNS:** registro A `mcp` → IP da VPS.
2. **Coolify:** novo recurso Docker Compose a partir deste repositório, arquivo `site-mcp/docker-compose.yml`,
   domínio `https://mcp.agenciateleios.com.br` no serviço `site-mcp`, porta 3100.
3. **Environment Variables:**
   - `GITHUB_TOKEN`: o token acima;
   - `MCP_TOKEN`: gere com `openssl rand -hex 24`. É obrigatório com edição ligada, porque quem tem a URL mexe no site.
4. **Deploy.** Teste em `https://mcp.agenciateleios.com.br/saude`.

URL do conector: `https://mcp.agenciateleios.com.br/mcp/<MCP_TOKEN>`. Guarde como senha.

- **claude.ai:** Configurações → Conectores → Adicionar conector personalizado → cole a URL.
- **ChatGPT:** Configurações → Apps e conectores → Modo desenvolvedor → Criar → cole a URL, autenticação "Nenhuma".
- **Outras IAs / n8n:** qualquer cliente MCP "Streamable HTTP" com a mesma URL.

A prévia da Vercel abre para quem está logado na conta da agência na Vercel.

## Usar no computador (stdio)

```bash
cd site-mcp && npm install
```

**Claude Code:**
```bash
claude mcp add teleios-site -e GITHUB_TOKEN=SEU_TOKEN -- node /CAMINHO/teleios-studio/site-mcp/src/stdio.js
```

**Claude Desktop / Cursor / Windsurf:**
```json
{
  "mcpServers": {
    "teleios-site": {
      "command": "node",
      "args": ["/CAMINHO/teleios-studio/site-mcp/src/stdio.js"],
      "env": { "GITHUB_TOKEN": "SEU_TOKEN" }
    }
  }
}
```

No modo local com token, o MCP trabalha numa cópia própria em `~/.teleios-site-mcp/repo` e nunca mexe na sua pasta do projeto.

## Desenvolvimento

```bash
npm start     # HTTP em http://localhost:3100/mcp
npm test      # consulta + fluxo de edição completo (GitHub falso, nada sai daqui)
npx @modelcontextprotocol/inspector node src/stdio.js
```

Os textos escritos direto nas telas (hero, títulos de seção) ficam espelhados em `src/pagina.js`. A IA é instruída
a atualizá-lo junto quando muda esses textos.
