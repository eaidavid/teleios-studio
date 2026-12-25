// Arrumação única dos dados antigos, na primeira vez que a vFINAL sobe.
// Nada é apagado: o nome original fica em nomeOriginal e a nota antiga em notaAnterior.
import { q, tx, kvGet } from './db.js';
import { cleanName, foraDoNicho } from './cacador.js';
import { agoraBR } from '../../web/src/data/comercial.js';
import { capOpportunity, scoreCeiling } from '../../web/src/data/intelligence.js';

const FEITA = 'manutencao_vfinal';
export function arrumar(d, stage = 'found') {
  const p = {}, limpo = cleanName(d.name || '');
  if (limpo && limpo !== d.name) { p.name = limpo; p.nomeOriginal = d.nomeOriginal || d.name; }
  // o nome de marca que você ou o Claude ajustaram fica; só troca o que veio sujo do Google
  if (!d.brandName || d.brandName === d.name || cleanName(d.brandName) !== d.brandName) p.brandName = cleanName(d.brandName || d.name || '');
  const fora = foraDoNicho({ ...d, name: d.nomeOriginal || d.name });
  // quem já ganhou presente ou já conversou com você fica: a escolha foi sua
  if (fora && !d.foraDoNicho && stage === 'found' && !d.presente && d.segmentConfirmed !== true) p.foraDoNicho = fora;
  const teto = (v) => capOpportunity(v, d);
  if (d.analysis?.opportunity != null && teto(d.analysis.opportunity) !== d.analysis.opportunity) p.analysis = { ...d.analysis, notaAnterior: d.analysis.opportunity, opportunity: teto(d.analysis.opportunity) };
  const s = d.intelligence?.score;
  if (s?.overall != null && teto(s.overall) !== s.overall) p.intelligence = { ...d.intelligence, score: { ...s, raw: s.overall, overall: teto(s.overall), ceiling: scoreCeiling(d).reason, priority: teto(s.overall) >= (s.thresholds?.[2] ?? 45) ? 'Moderada' : 'Baixa' } };
  return p;
}
/* O link do presente acompanha o endereço configurado (agenciateleios.com.br/presente/...) */
export async function enderecoDosPresentes() {
  const base = (process.env.PRESENTE_URL || `${process.env.PUBLIC_URL || ''}/presente`).replace(/\/$/, '');
  await q("update leads l set data = l.data || jsonb_build_object('presente', $1::text || '/' || p.slug) from presentes p where p.lead_id = l.id and l.data->>'presente' is distinct from $1::text || '/' || p.slug", [base]);
}
export async function manutencao(log) {
  await enderecoDosPresentes();
  if (await kvGet(FEITA, null)) return null;
  return tx(async (t) => {
    await t('select pg_advisory_xact_lock(728196)');
    if ((await t('select 1 from kv where key = $1', [FEITA])).rows.length) return null;
    const { rows } = await t('select id, stage, data from leads for update');
    const r = { leads: rows.length, nomes: 0, fora: 0, notas: 0, em: Date.now() };
    for (const { id, stage, data } of rows) {
      const p = arrumar(data, stage);
      if (!Object.keys(p).length) continue;
      if (p.name) r.nomes++; if (p.foraDoNicho) r.fora++; if (p.analysis || p.intelligence) r.notas++;
      await t('update leads set data = data || $2 where id = $1', [id, p]);
    }
    const { rows: ja } = await t("select 1 from campaigns where data->>'name' ilike 'planejados%'");
    if (!ja.length) {
      await t('insert into campaigns(data) values ($1)', [{
        name: 'Planejados · Grande Goiânia', category: 'Móveis planejados', termo: 'móveis planejados', query: 'móveis planejados em Goiânia', city: 'Goiânia', cidades: ['Goiânia', 'Aparecida de Goiânia', 'Anápolis', 'Senador Canedo'],
        depth: 10, radiusKm: 20, variants: 5, filters: [], status: 'running', variantA: '', variantB: '', agenda: { on: true, dias: [1, 2, 3, 4, 5], hora: '08:00' }, ultimaAgenda: agoraBR().dia,
      }]);
      r.campanha = true;
    }
    await t('insert into kv(key, value) values ($1, $2)', [FEITA, r]);
    await t("insert into activity(bot, text) values ('radar', $1)", [`arrumou os leads antigos: ${r.nomes} nomes, ${r.notas} notas e ${r.fora} fora do nicho`]);
    log?.info?.(r, 'manutenção vFINAL');
    return r;
  });
}
