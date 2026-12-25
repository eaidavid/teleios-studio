// Configurações salvas + valores novos do sistema (uma seção nova nunca vem vazia)
import { kvGet, kvSet } from './db.js';
import { seedBots, seedSettings } from '../../web/src/data/seed.js';

export async function getSettings() {
  const saved = await kvGet('settings', null) || {};
  const base = { ...seedSettings, whatsapp: { connected: false, number: '' }, ai: { ...seedSettings.ai, keyConfigured: false } };
  return Object.fromEntries([...new Set([...Object.keys(base), ...Object.keys(saved)])].map((k) => [k, { ...base[k], ...saved[k] }]));
}
export async function patchSettings(section, patch) {
  const s = await kvGet('settings', null) || {};
  await kvSet('settings', { ...s, [section]: { ...s[section], ...patch } });
}

// Regras antigas que vinham prontas: prometiam o que o servidor não fazia, então não contam como regra do David
const REGRAS_ANTIGAS = new Set(['Roda às 8h, de segunda a sexta', 'Ignora quem já está no funil', 'Aponta o ponto fraco que a agência resolve', 'Gera o briefing do site-prévia', 'Respeita a marca do cliente; sem marca, cria uma identidade autêntica', 'Passa pela rubrica de qualidade antes de entregar', 'Nada inventado: só números e depoimentos reais', 'Testa duas abordagens e fica com a melhor', 'Pede aprovação quando tem dúvida', '2 dias, depois 4 dias', 'Para no primeiro "não"', 'Interessado, dúvida, pediu ligação ou sem interesse', 'Tira o robô da conversa na hora']);
/* Texto e regras vêm do código; do banco, só o que é seu: ligado, instruções e regras que você escreveu */
export function mergeBots(saved = []) {
  return seedBots.map((d) => {
    const cur = saved.find((x) => x.id === d.id);
    if (!cur) return d;
    const suas = [...(cur.suasRegras || []), ...(cur.rules || []).filter((r) => !REGRAS_ANTIGAS.has(r) && !d.rules.includes(r))];
    return { ...d, on: cur.on !== false, instructions: cur.instructions || '', suasRegras: [...new Set(suas)] };
  });
}
export const getBots = async () => mergeBots(await kvGet('bots', []));
export const botOn = async (id) => (await getBots()).find((b) => b.id === id)?.on !== false;
