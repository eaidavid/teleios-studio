// Pix "copia e cola" (BR Code estático com valor), pelo padrão EMV do Banco Central.
// Não passa por plataforma nenhuma: o dinheiro cai direto na chave configurada, sem baixa automática.
const campo = (id, v) => `${id}${String(v.length).padStart(2, '0')}${v}`;
const limpo = (t, n) => String(t || '').normalize('NFD').replace(/[^\x20-\x7e]/g, '').trim().slice(0, n);
export function crc16(s) {
  let c = 0xffff;
  for (const ch of Buffer.from(s, 'utf8')) { c ^= ch << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
/* CPF, CNPJ e telefone precisam ir sem pontuação; telefone com +55 */
export function normalizarChave(chave) {
  const c = String(chave || '').trim();
  if (c.includes('@')) return c.toLowerCase();
  if (/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(c)) return c.toLowerCase();
  if (c.startsWith('+')) return `+${c.replace(/\D/g, '')}`;
  return c.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
}
export function pixCopiaECola({ chave, nome, cidade, valor, id = '***' }) {
  const corpo = [
    campo('00', '01'), campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', normalizarChave(chave))),
    campo('52', '0000'), campo('53', '986'), campo('54', Number(valor).toFixed(2)), campo('58', 'BR'),
    campo('59', limpo(nome, 25) || 'TELEIOS'), campo('60', limpo(cidade, 15) || 'BRASIL'),
    campo('62', campo('05', String(id).replace(/[^A-Za-z0-9*]/g, '').slice(0, 25) || '***')), '6304',
  ].join('');
  return corpo + crc16(corpo);
}
