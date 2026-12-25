import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useStore } from '../data/store';
import { Select } from './ui';
import { useApp } from '../App';
import { radar2 } from '../data/radar2';
import { STAGES } from '../data/seed';

export default function TerritoryMap() {
  const app = useApp(), leads = useStore((s) => s.leads), root = useRef(), map = useRef(), group = useRef();
  const [regions, setRegions] = useState([]), [city, setCity] = useState(''), [category, setCategory] = useState(''), [stage, setStage] = useState(''), [minScore, setMinScore] = useState(0), [layerMode, setLayerMode] = useState('markers'), [error, setError] = useState('');
  const visible = useMemo(() => leads.filter((l) => Number.isFinite(l.lat) && Number.isFinite(l.lng) && Math.abs(l.lat) <= 90 && Math.abs(l.lng) <= 180 && !(l.lat === 0 && l.lng === 0) && (!city || l.city === city) && (!category || l.category === category) && (!stage || l.stage === stage) && (!+minScore || (l.intelligence?.score?.overall != null && !l.intelligence.score.provisional && l.intelligence.score.overall >= +minScore))), [leads, city, category, stage, minScore]);
  useEffect(() => { radar2('/territory').then((r) => setRegions(r.regions), (e) => setError(e.message)); }, []);
  useEffect(() => {
    const m = L.map(root.current, { scrollWheelZoom: false }).setView([-16.68, -49.25], 11); map.current = m;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(m);
    group.current = L.layerGroup().addTo(m); const observer = new ResizeObserver(() => m.invalidateSize()); observer.observe(root.current);
    return () => { observer.disconnect(); m.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    const m = map.current, layer = group.current; if (!m) return undefined;
    const render = () => {
      layer.clearLayers();
      for (const r of regions.filter((r) => (!city || r.city === city) && (!category || r.category === category))) {
        const options = { color: r.status === 'searched' ? '#00a479' : '#bb871a', fillOpacity: .04, weight: 1, dashArray: r.status === 'searched' ? undefined : '4 4' };
        const shape = r.bounds ? L.rectangle(r.bounds, options) : L.circle([r.lat, r.lng], { ...options, radius: r.radiusKm * 1000 });
        const label = document.createElement('span'); label.textContent = `${r.name}: ${r.completed}/${r.expected} coletores concluídos`;
        shape.bindTooltip(label).on('click', () => m.fitBounds(shape.getBounds(), { maxZoom: 14 })).addTo(layer);
      }
      const buckets = new Map();
      for (const lead of visible) { const point = m.project([lead.lat, lead.lng]), key = `${Math.floor(point.x / 48)}:${Math.floor(point.y / 48)}`; const bucket = buckets.get(key) || []; bucket.push(lead); buckets.set(key, bucket); }
      for (const bucket of buckets.values()) {
        if (layerMode === 'density') {
          const lat = bucket.reduce((s, l) => s + l.lat, 0) / bucket.length, lng = bucket.reduce((s, l) => s + l.lng, 0) / bucket.length;
          const label = document.createElement('span'); label.textContent = `${bucket.length} empresa(s) nesta amostra geográfica. Não representa todo o mercado.`;
          L.circleMarker([lat, lng], { radius: Math.min(58, 17 + Math.sqrt(bucket.length) * 8), color: '#008660', fillColor: '#00c48c', fillOpacity: .18 + Math.min(.32, bucket.length * .025), weight: 1 }).bindTooltip(label).addTo(layer);
          continue;
        }
        if (bucket.length > 1 && m.getZoom() < 16) {
          const lat = bucket.reduce((s, l) => s + l.lat, 0) / bucket.length, lng = bucket.reduce((s, l) => s + l.lng, 0) / bucket.length;
          const label = document.createElement('span'); label.textContent = `${bucket.length} empresas`;
          L.circleMarker([lat, lng], { radius: Math.min(23, 11 + Math.log2(bucket.length) * 2), color: '#006e50', fillColor: '#d8f1e5', fillOpacity: .95, weight: 2 }).bindTooltip(label, { permanent: true, direction: 'center', className: 'intel-cluster' }).on('click', () => m.fitBounds(bucket.map((l) => [l.lat, l.lng]), { maxZoom: m.getZoom() + 3 })).addTo(layer);
        } else for (const lead of bucket) {
          const el = document.createElement('div'), name = document.createElement('strong'), detail = document.createElement('p'), button = document.createElement('button');
          name.textContent = lead.brandName || lead.name; detail.textContent = `${lead.category} · ${lead.intelligence?.score?.overall ?? 'não pontuado'}`; button.textContent = 'Abrir ficha'; button.type = 'button'; button.className = 'intel-map-button'; button.addEventListener('click', () => app.openLead(lead.id)); el.append(name, detail, button);
          const score = lead.intelligence?.score?.overall;
          L.circleMarker([lead.lat, lead.lng], { radius: 7, color: '#fff', weight: 1, fillColor: score >= 65 ? '#008660' : score >= 45 ? '#ad7b13' : '#677a71', fillOpacity: .95 }).bindPopup(el).addTo(layer);
        }
      }
    };
    render(); m.on('zoomend', render); if (visible.length && !m._teleiosFitted) { m.fitBounds(visible.map((l) => [l.lat, l.lng]), { maxZoom: 13 }); m._teleiosFitted = true; }
    return () => m.off('zoomend', render);
  }, [visible, regions, city, category, layerMode, app]);
  const cities = [...new Set(leads.map((l) => l.city).filter(Boolean))].sort(), categories = [...new Set(leads.map((l) => l.category).filter(Boolean))].sort();
  return <div className="page"><div className="page-h"><div><h1>Território de <strong>oportunidades</strong></h1><p>{visible.length} empresas com coordenadas reais · áreas pesquisadas e pendentes</p></div><div className="lead-layout" aria-label="Camada do mapa"><button type="button" className={layerMode === 'markers' ? 'on' : ''} aria-pressed={layerMode === 'markers'} onClick={() => setLayerMode('markers')}>Empresas</button><button type="button" className={layerMode === 'density' ? 'on' : ''} aria-pressed={layerMode === 'density'} onClick={() => setLayerMode('density')}>Concentração</button></div></div><div className="intel-map-filters"><div className="field"><span>Cidade</span><Select id="mapa-cidade" label="Cidade" busca={cities.length > 8} value={city} onChange={setCity} options={[{ value: '', label: 'Todas' }, ...cities.map((c) => ({ value: c, label: c }))]} /></div><div className="field"><span>Segmento</span><Select id="mapa-seg" label="Segmento" value={category} onChange={setCategory} options={[{ value: '', label: 'Todos' }, ...categories.map((c) => ({ value: c, label: c }))]} /></div><div className="field"><span>Etapa</span><Select id="mapa-etapa" label="Etapa" value={stage} onChange={setStage} options={[{ value: '', label: 'Todas' }, ...STAGES.map((s) => ({ value: s.id, label: s.name, dot: s.color }))]} /></div><label className="field"><span>Oportunidade mínima</span><input className="input" type="number" min="0" max="100" value={minScore} onChange={(e) => setMinScore(e.target.value)} /></label></div>{error && <p className="intel-error">{error}</p>}<div ref={root} className="intel-map" aria-label="Mapa de empresas e cobertura territorial" /><p className="faint">Verde: tarefas pesquisadas · tracejado: tarefas pendentes. A concentração usa apenas leads com coordenadas conhecidas nesta amostra; não representa todo o mercado. O mapa usa dados e blocos do OpenStreetMap.</p><details className="intel-section"><summary>Regiões pesquisadas e pendentes</summary>{regions.map((r) => <div className="intel-row" key={`${r.jobId}-${r.id}`}><b>{r.name} · {r.city}</b><span>{r.category} · {r.completed}/{r.expected} coletores</span><button type="button" className="link" onClick={() => map.current?.setView([r.lat, r.lng], 14)}>Ver região</button></div>)}</details></div>;
}
