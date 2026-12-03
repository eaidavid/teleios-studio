#!/usr/bin/env node
// Modo local (Claude Desktop, Claude Code, Cursor, Windsurf...): o app abre este processo.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { criarServidor } from './servidor.js';

const server = await criarServidor();
await server.connect(new StdioServerTransport());
