import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, animate } from 'framer-motion';
import { Check, CheckCircle2, ChevronDown, Search, X } from 'lucide-react';
import { LOGO } from './logo-path';
import { STAGES } from '../data/seed';

export const ease = [0.2, 0.8, 0.2, 1];

export function Logo() {
  return (
    <svg viewBox={LOGO.viewBox} role="img" aria-label="Teleios">
      <path fill="currentColor" d={LOGO.d} />
      <circle className="dot" cx={LOGO.dot[0]} cy={LOGO.dot[1]} r={LOGO.dot[2]} />
    </svg>
  );
}

const AV = ['#00C48C', '#6F86C8', '#E8B04A', '#C98BE8', '#FF7A59', '#2BA3B8', '#E9EEEC'];
export function Avatar({ name = '?', size = '', foto }) {
  const [falhou, setFalhou] = useState(false);
  const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const ini = name.replace(/^(Clínica|Studio|Academia|Restaurante|Pet Shop|Ótica|Odonto|Barbearia|Escritório|Imobiliária|Advocacia|Fisio|Box|Espaço|Estética|Cantina|Bistrô|Pet|Sorriso|Clínica Vet)\s+/i, '').slice(0, 2);
  if (foto && !falhou) return <span className={`avatar ${size}`} aria-hidden="true"><img src={foto} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFalhou(true)} /></span>;
  return <span className={`avatar ${size}`} style={{ background: AV[h % AV.length] }} aria-hidden="true">{ini}</span>;
}

export function StageChip({ stage }) {
  const s = STAGES.find((x) => x.id === stage) || STAGES[0];
  return <span className="stage-chip"><i style={{ background: s.color }} />{s.short}</span>;
}

export function ScoreRing({ value = 0, size = 38, stroke = 4, lg = false }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 80 ? 'var(--green)' : value >= 60 ? 'var(--warn)' : 'var(--text-3)';
  return (
    <span className={`ring ${lg ? 'lg' : ''}`} style={{ width: size, height: size }} title={`Oportunidade ${value}`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (c * value) / 100 }} transition={{ duration: 1, ease }} />
      </svg>
      <b className="tnum">{value == null ? '—' : value}</b>
    </span>
  );
}

export function CountUp({ to, format = (v) => Math.round(v).toLocaleString('pt-BR') }) {
  const ref = useRef(null);
  useEffect(() => {
    const ctrl = animate(0, to, { duration: 1.1, ease, onUpdate: (v) => { if (ref.current) ref.current.textContent = format(v); } });
    return () => ctrl.stop();
  }, [to]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className="tnum">{format(to)}</span>;
}

export function Sparkline({ data, color = 'var(--green)' }) {
  const w = 160, h = 46, max = Math.max(...data), min = Math.min(...data);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - 6 - ((v - min) / (max - min || 1)) * (h - 14)]);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const id = `g${color.replace(/\W/g, '')}`;
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${id})`} />
      <motion.path d={d} fill="none" stroke={color} strokeWidth="2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease }} />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill={color} />
    </svg>
  );
}

export function Switch({ on, onChange, label }) {
  return <button type="button" className="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function Segmented({ value, onChange, options, id }) {
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={`seg-${id}`} className="seg-pill" transition={{ duration: 0.35, ease }} />}
          {o.icon}<span>{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, action }) {
  return (
    <div className="empty">
      <span className="empty-ic">{icon}</span>
      <b>{title}</b>
      <span>{children}</span>
      {action}
    </div>
  );
}

/* ---------- Toasts com desfazer ---------- */
let toasts = [];
const tsubs = new Set();
const emit = () => tsubs.forEach((f) => f());
export function toast(text, undo) {
  const id = Math.random();
  toasts = [...toasts, { id, text, undo }];
  emit();
  setTimeout(() => { toasts = toasts.filter((t) => t.id !== id); emit(); }, undo ? 5000 : 2600);
}
export function Toasts() {
  const list = useSyncExternalStore((f) => { tsubs.add(f); return () => tsubs.delete(f); }, () => toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence>
        {list.map((t) => (
          <motion.div key={t.id} className="toast" initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10, scale: 0.96 }} transition={{ duration: 0.3, ease }}>
            <CheckCircle2 size={18} />{t.text}
            {t.undo && <button type="button" onClick={() => { t.undo(); toasts = toasts.filter((x) => x.id !== t.id); emit(); }}>Desfazer</button>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------- Modal e gaveta ---------- */
function useEsc(open, onClose) {
  useEffect(() => {
    if (!open) return undefined;
    const f = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [open, onClose]);
}

export function Modal({ open, onClose, title, children, footer }) {
  useEsc(open, onClose);
  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="overlay" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div className="modal" role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, x: '-50%', y: '-46%', scale: 0.97 }} animate={{ opacity: 1, x: '-50%', y: '-50%', scale: 1 }} exit={{ opacity: 0, x: '-50%', y: '-47%', scale: 0.98 }} transition={{ duration: 0.3, ease }}>
            <div className="modal-h"><h2>{title}</h2><button type="button" className="btn-icon sm" onClick={onClose} aria-label="Fechar"><X size={16} /></button></div>
            <div className="modal-b">{children}</div>
            {footer && <div className="modal-f">{footer}</div>}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Drawer({ open, onClose, children }) {
  useEsc(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="overlay" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.aside className="drawer" role="dialog" aria-modal="true" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ duration: 0.45, ease }}>
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

/* Seletor do Radar: substitui a caixa do navegador. Teclado: setas, Enter, Esc e digitar para achar.
   options: [{ value, label, dot?, hint? }] · busca: mostra o campo de procurar dentro da lista */
export function Select({ value, onChange, options, id, label, placeholder = 'Escolher', busca = false, className = '', disabled }) {
  const [open, setOpen] = useState(false), [i, setI] = useState(0), [q, setQ] = useState(''), [pos, setPos] = useState(null);
  const bt = useRef(null), painel = useRef(null), campo = useRef(null);
  const sem = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const lista = useMemo(() => (q ? options.filter((o) => sem(`${o.label} ${o.hint || ''}`).includes(sem(q))) : options), [options, q]);
  const atual = options.find((o) => o.value === value);
  const abrir = () => { if (disabled) return; setQ(''); setI(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };
  const fechar = () => { setOpen(false); bt.current?.focus({ preventScroll: true }); };
  const escolher = (o) => { fechar(); if (o && o.value !== value) onChange(o.value); };
  useLayoutEffect(() => {
    if (!open) return undefined;
    const medir = () => {
      const r = bt.current.getBoundingClientRect(), baixo = innerHeight - r.bottom, sobe = baixo < 260 && r.top > baixo, w = Math.min(Math.max(r.width, 200), innerWidth - 16);
      setPos({ left: Math.max(8, Math.min(r.left, innerWidth - w - 8)), width: w, maxHeight: Math.min(340, (sobe ? r.top : baixo) - 16), ...(sobe ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }) });
    };
    medir();
    const fora = (e) => { if (!painel.current?.contains(e.target) && !bt.current?.contains(e.target)) setOpen(false); };
    addEventListener('resize', medir); addEventListener('scroll', medir, true); document.addEventListener('mousedown', fora);
    return () => { removeEventListener('resize', medir); removeEventListener('scroll', medir, true); document.removeEventListener('mousedown', fora); };
  }, [open]);
  const pronto = open && !!pos;
  useEffect(() => { if (pronto && busca) campo.current?.focus(); }, [pronto, busca]);
  useEffect(() => { if (pronto) painel.current?.querySelector('[data-ativo="true"]')?.scrollIntoView({ block: 'nearest' }); }, [pronto, i]);
  const tecla = (e) => {
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(); } return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(); } else if (e.key === 'Tab') setOpen(false);
    else if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(lista.length - 1, x + 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
    else if (e.key === 'Enter' || (e.key === ' ' && !busca)) { e.preventDefault(); escolher(lista[i]); }
    else if (!busca && e.key.length === 1) { const n = lista.findIndex((o, k) => k > i && sem(o.label).startsWith(sem(e.key))); const m = n >= 0 ? n : lista.findIndex((o) => sem(o.label).startsWith(sem(e.key))); if (m >= 0) setI(m); }
  };
  return (
    <>
      <button ref={bt} type="button" id={id} disabled={disabled} className={`sel ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={label} aria-activedescendant={open && !busca && lista[i] ? `${id || 'sel'}-${i}` : undefined} onClick={() => (open ? fechar() : abrir())} onKeyDown={tecla}>
        {atual?.dot && <i style={{ background: atual.dot }} />}<span className={atual ? '' : 'faint'}>{atual?.label || placeholder}</span><ChevronDown size={15} />
      </button>
      {pronto && createPortal(
        <div ref={painel} className="sel-painel" style={pos} onKeyDown={tecla}>
          {busca && <label className="sel-busca"><Search size={14} /><input ref={campo} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }} placeholder="Digite para achar" aria-label={`Buscar em ${label || 'opções'}`} /></label>}
          <div role="listbox" aria-label={label} className="sel-lista">
            {lista.slice(0, 200).map((o, k) => (
              <button type="button" key={String(o.value)} id={`${id || 'sel'}-${k}`} role="option" tabIndex={-1} data-ativo={k === i} aria-selected={o.value === value} className={`opt ${k === i ? 'foco' : ''}`} onMouseMove={() => k !== i && setI(k)} onClick={() => escolher(o)}>
                {o.dot && <i className="ponto" style={{ background: o.dot }} />}<span>{o.label}{o.hint && <small>{o.hint}</small>}</span>{o.value === value && <Check size={14} />}
              </button>
            ))}
            {!lista.length && <p className="faint" style={{ margin: 0, padding: 10 }}>Nada encontrado.</p>}
            {lista.length > 200 && <p className="faint" style={{ margin: 0, padding: 10 }}>Mais {lista.length - 200}. Digite para achar.</p>}
          </div>
        </div>, document.body)}
    </>
  );
}

/* Confirmação do Radar no lugar da caixa do navegador: await confirmar('...') */
let pedido = null; const csubs = new Set(); const avisa = () => csubs.forEach((f) => f());
export const confirmar = (texto, { sim = 'Confirmar', perigo = false } = {}) => new Promise((ok) => { pedido?.ok(false); pedido = { texto, sim, perigo, ok }; avisa(); });
export function Confirmacao() {
  const p = useSyncExternalStore((f) => { csubs.add(f); return () => csubs.delete(f); }, () => pedido, () => null);
  const fim = (r) => { pedido?.ok(r); pedido = null; avisa(); };
  return <Modal open={!!p} onClose={() => fim(false)} title="Confirmar" footer={<><button type="button" className="btn btn-ghost" onClick={() => fim(false)}>Cancelar</button><button type="button" autoFocus className={`btn ${p?.perigo ? 'btn-danger' : 'btn-primary'}`} onClick={() => fim(true)}>{p?.sim}</button></>}><p style={{ margin: 0 }}>{p?.texto}</p></Modal>;
}

/* Popover simples que fecha ao clicar fora */
export function Popover({ trigger, children, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const f = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', f);
    return () => document.removeEventListener('mousedown', f);
  }, [open]);
  return (
    <div className="pop" ref={ref}>
      {trigger(() => setOpen((o) => !o), open)}
      <AnimatePresence>
        {open && (
          <motion.div className={`pop-panel ${align}`} initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
            {children(() => setOpen(false))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export const listAnim = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};
export const itemAnim = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease } },
};

export function ago(ts) {
  if (!ts) return '—';
  const m = Math.round((Date.now() - ts) / 6e4);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}
/* Data de um próximo passo: "hoje", "amanhã", "atrasado 2 dias" */
export function quando(ts) {
  const dia = (x) => Math.floor((x - 3 * 36e5) / 864e5), n = dia(ts) - dia(Date.now());
  const h = new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
  if (n < 0) return n === -1 ? 'venceu ontem' : `atrasado ${-n} dias`;
  if (n === 0) return ts < Date.now() ? 'agora' : `hoje, ${h}`;
  if (n === 1) return `amanhã, ${h}`;
  return `${new Date(ts).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })}, ${h}`;
}
export const money = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
