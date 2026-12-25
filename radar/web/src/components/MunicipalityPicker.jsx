import React, { useState } from 'react';
import { radar2 } from '../data/radar2';
import { Select } from './ui';

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const normalize = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function MunicipalityPicker({ uf, onUf, onChoose }) {
  const [items, setItems] = useState([]), [loaded, setLoaded] = useState(''), [query, setQuery] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const load = async () => { setBusy(true); setError(''); try { const data = await radar2(`/municipalities?uf=${uf}`); setItems(data); setLoaded(uf); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const matches = loaded === uf && query.trim().length >= 2 ? items.filter((item) => normalize(item.name).includes(normalize(query.trim()))).slice(0, 12) : [];
  return <div className="municipality-picker">
    <div className="intel-form-row"><div className="field"><span>Estado</span><Select id="uf" label="Estado da pesquisa" busca value={uf} onChange={(v) => { onUf(v); setQuery(''); }} options={[{ value: '', label: 'Selecione se quiser validar' }, ...UFS.map((code) => ({ value: code, label: code }))]} /></div><label className="field"><span>Municípios IBGE</span><div className="intel-actions"><button type="button" className="btn btn-ghost btn-sm" disabled={busy || !uf} onClick={load}>{busy ? 'Carregando…' : loaded === uf ? 'Atualizar municípios' : 'Carregar municípios'}</button></div></label></div>
    {error && <p className="intel-error" role="alert">IBGE indisponível: {error}. A entrada manual continua disponível.</p>}
    {!!uf && loaded === uf && <label className="field"><span>Buscar município no estado</span><input className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Digite pelo menos 2 letras" />{matches.length > 0 && <span className="municipality-results">{matches.map((item) => <button key={item.id} type="button" onClick={() => { onChoose(item); setQuery(''); }}>{item.name}<small>IBGE {item.id}</small></button>)}</span>}</label>}
  </div>;
}
