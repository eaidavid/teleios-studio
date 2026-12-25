import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

// Renderiza a tela real com estados da API, sem conexão com o banco nem ações de envio.
test('Hoje renderiza presentes e atividades sem robô, preservando as atividades conhecidas', async () => {
  const server = await createServer({
    root: fileURLToPath(new URL('..', import.meta.url)),
    server: { middlewareMode: true, hmr: false },
    plugins: [{
      name: 'hoje-test-state',
      enforce: 'pre',
      resolveId(source) {
        if (/\/data\/store(?:\.js)?$/.test(source)) return '\0test-store';
        if (/\/App(?:\.jsx)?$/.test(source)) return '\0test-app';
      },
      load(id) {
        if (id === '\0test-store') return `
          let state;
          export const setState = (next) => { state = next; };
          export const useStore = (select) => select(state);
          export const actions = {};
        `;
        if (id === '\0test-app') return 'export const useApp = () => ({ openLead() {} });';
      },
    }],
  });
  try {
    const { default: Hoje } = await server.ssrLoadModule('/src/pages/Hoje.jsx');
    const store = await server.ssrLoadModule('\0test-store');
    const { seedBots, seedSettings } = await server.ssrLoadModule('/src/data/seed.js');
    const fixture = {
      leads: [], conversations: {}, control: {}, activity: [], bots: seedBots,
      approvals: [], cobrancas: [], propostas: [], clientes: [], retornos: [], rodadas: [], errors: 0, sentToday: 0, settings: seedSettings, requests: [],
    };
    const render = (patch) => {
      store.setState({ ...fixture, ...patch });
      return renderToStaticMarkup(React.createElement(Hoje));
    };
    const activities = [
      { bot: 'analista', text: 'analisou uma empresa', at: Date.now() },
      { bot: 'presente', text: 'presente da Rota do Sofá pronto', at: Date.now() },
      { bot: 'robo-removido', text: 'atividade histórica preservada', at: Date.now() },
      { text: 'atividade sem identificador', at: Date.now() },
    ];
    const html = render({ activity: activities });
    for (const activity of activities) assert.ok(html.includes(activity.text));
    assert.ok(html.includes('<b>Analista</b>'));
    assert.ok(html.includes('<b>Presente</b>'));
    assert.ok(html.includes('<b>Radar</b>'));
    assert.ok(render({ bots: [], activity: activities }).includes('presente da Rota do Sofá pronto'));
    assert.ok(!render({}).includes('NaN%'), 'funil vazio não pode produzir largura inválida');

    const proposalHtml = render({
      leads: [{ id: 1, name: 'Loja A', stage: 'prop' }, { id: 2, name: 'Loja B', stage: 'opened' }],
      propostas: [{ id: 1, lead: 1, status: 'enviada', valores: { implantacao: 1497 } }, { id: 2, lead: 2, status: 'aceita', valores: { implantacao: 1497 } }],
    });
    assert.match(proposalHtml, /1 empresa,/, 'contador de propostas usa as propostas abertas');
  } finally {
    await server.close();
  }
});
