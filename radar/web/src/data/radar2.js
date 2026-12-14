export async function radar2(path, method = 'GET', body) {
  const response = await fetch(`./api/intelligence${path}`, { method, credentials: 'same-origin', headers: body === undefined ? undefined : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json().catch(() => ({})); if (!response.ok) throw Error(data.error || `HTTP ${response.status}`); return data;
}
export const statusLabel = { verified: 'Verificado', inferred: 'Inferido', not_found: 'Não localizado', outdated: 'Desatualizado', inconclusive: 'Inconclusivo', queued: 'Na fila', running: 'Em andamento', paused: 'Pausado', done: 'Concluído', partial: 'Parcial', error: 'Falhou', cancelled: 'Cancelado' };
export const number = (value) => value == null ? '—' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
