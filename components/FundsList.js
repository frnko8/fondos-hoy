'use client';
import { useEffect, useMemo, useState } from 'react';
import { FUNDS, STAGES } from '@/lib/funds';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtDate = (d) => d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
const CHILE = FUNDS.filter((f) => f.type !== 'Internacional');
const TYPES = [...new Set(CHILE.map((f) => f.type))];
const REGS = [...new Set(CHILE.map((f) => f.reg))].sort();
const ALL = CHILE.map((f) => ({ ...f, date: f.d ? new Date(f.d[0], f.d[1] - 1, f.d[2]) : null }));

function readSaved() {
  try { return new Set(JSON.parse(localStorage.getItem('fh_saved') || '[]')); } catch { return new Set(); }
}

export default function FundsList({ onAsk }) {
  const [today, setToday] = useState(null);
  const [saved, setSaved] = useState(new Set());
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [reg, setReg] = useState('');
  const [stage, setStage] = useState('');
  const [order, setOrder] = useState('next');
  const [onlySaved, setOnlySaved] = useState(false);
  const [openId, setOpenId] = useState(null);

  // La fecha de hoy y los guardados se leen en el navegador
  useEffect(() => {
    const t = new Date(); t.setHours(0, 0, 0, 0);
    setToday(t);
    setSaved(readSaved());
  }, []);

  const daysTo = (f) => (today && f.date ? Math.round((f.date - today) / 864e5) : null);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ALL.filter((f) =>
      (!type || f.type === type) && (!reg || f.reg === reg) && (!stage || f.st.includes(stage)) &&
      (!onlySaved || saved.has(f.id)) &&
      (!s || `${f.t} ${f.org} ${f.desc} ${f.st.join(' ')} ${f.who}`.toLowerCase().includes(s))
    ).sort(order === 'az'
      ? (a, b) => a.t.localeCompare(b.t)
      : (a, b) => (a.date ?? Infinity) - (b.date ?? Infinity) || a.t.localeCompare(b.t));
  }, [q, type, reg, stage, order, onlySaved, saved]);

  function toggleSave(id) {
    const next = new Set(saved);
    next.has(id) ? next.delete(id) : next.add(id);
    setSaved(next);
    try { localStorage.setItem('fh_saved', JSON.stringify([...next])); } catch {}
  }

  function ask(f) {
    onAsk(f);
    document.getElementById('askForm')?.scrollIntoView({ block: 'start' });
  }

  const whenTxt = (f) => f.date
    ? `${f.k === 'abre' ? 'Abre' : 'Cierra'} ${f.est ? 'aproximadamente ' : ''}el ${fmtDate(f.date)}`
    : f.when;

  return (
    <section className="band" id="fondos">
      <div className="wrap">
        <h1>Fondos y becas para proyectos audiovisuales</h1>
        <p className="lede">Fondos y becas chilenos para creadores audiovisuales, ordenados por su próxima fecha. Cada uno enlaza a sus bases oficiales.</p>
        <p className="note" style={{ margin: '8px 0 0' }}>Información revisada el 10 de diciembre de 2026. Las fechas marcadas como aproximadas se estiman a partir de convocatorias anteriores; confírmalas siempre en el sitio oficial.</p>

        <div className="filters">
          <div className="q"><label htmlFor="fq">Buscar</label>
            <input id="fq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, institución o palabra clave" /></div>
          <div><label htmlFor="ft">Tipo</label>
            <select id="ft" value={type} onChange={(e) => setType(e.target.value)}><option value="">Todos</option>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label htmlFor="fr">Alcance</label>
            <select id="fr" value={reg} onChange={(e) => setReg(e.target.value)}><option value="">Todos</option>{REGS.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label htmlFor="fe">Etapa</label>
            <select id="fe" value={stage} onChange={(e) => setStage(e.target.value)}><option value="">Todas</option>{STAGES.map((t) => <option key={t}>{t}</option>)}</select></div>
          <div><label htmlFor="fo">Ordenar por</label>
            <select id="fo" value={order} onChange={(e) => setOrder(e.target.value)}><option value="next">Próxima fecha</option><option value="az">Nombre</option></select></div>
        </div>

        <div className="bar">
          <p className="note" aria-live="polite" style={{ margin: 0 }}>{list.length} {list.length === 1 ? 'fondo' : 'fondos'}{onlySaved ? ' guardados' : ''}</p>
          <button className="btn g" id="onlySaved" type="button" aria-pressed={onlySaved} onClick={() => setOnlySaved(!onlySaved)}>Ver guardados ({saved.size})</button>
        </div>

        <div className="list">
          {list.length === 0 && (
            <div className="empty">{onlySaved ? 'Aún no guardas fondos. Usa “Guardar” en los que te interesen.' : 'No hay fondos con esos filtros.'}</div>
          )}
          {list.map((f) => {
            const n = daysTo(f);
            const soon = n !== null && n >= 0 && n <= 60;
            const open = openId === f.id;
            return (
              <article className="fund" key={f.id}>
                {!f.date ? (
                  <div className="dt"><span className="k">Próxima ventana</span><b style={{ fontSize: 17 }}>Variable</b></div>
                ) : n !== null && n < 0 ? (
                  <div className="dt"><span className="k">Fecha pasada</span><b style={{ fontSize: 17 }}>Revisar sitio</b></div>
                ) : (
                  <div className={`dt${soon ? ' soon' : ''}`}>
                    <span className="k">{f.k === 'abre' ? 'Abre' : 'Cierra'}{f.est ? ' aprox.' : ''}</span>
                    <b>{f.date.getDate()} {MES[f.date.getMonth()]}</b>
                    <span className="y">{f.date.getFullYear()}</span>
                  </div>
                )}
                <div>
                  <h3>{f.t}</h3>
                  <p className="org">{f.org}</p>
                  <p className="meta" style={{ margin: 0 }}>
                    {soon && <span className="pill">Próximamente</span>}
                    {[f.type, ...f.st, f.reg !== f.type ? f.reg : ''].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="acts">
                  <button className="btn g" type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : f.id)}>{open ? 'Ocultar' : 'Ver detalle'}</button>
                  <button className="btn g save" type="button" aria-pressed={saved.has(f.id)} onClick={() => toggleSave(f.id)}>{saved.has(f.id) ? 'Guardado' : 'Guardar'}</button>
                </div>
                {open && (
                  <div className="more">
                    <p style={{ margin: '0 0 12px' }}>{f.desc}</p>
                    <dl>
                      <dt>Próxima ventana</dt><dd>{whenTxt(f)}{f.date && f.est ? ' (estimada según convocatorias anteriores)' : ''}</dd>
                      {f.last && <><dt>Última ventana</dt><dd>{f.last}</dd></>}
                      <dt>Quién postula</dt><dd>{f.who}</dd>
                      <dt>Monto</dt><dd>{f.amt}</dd>
                      <dt>Cofinanciamiento</dt><dd>{f.co}</dd>
                    </dl>
                    <div className="links">
                      {f.url
                        ? <a className="btn" href={f.url} target="_blank" rel="noopener noreferrer">Ver bases o sitio oficial</a>
                        : <span className="note" style={{ alignSelf: 'center' }}>Busca este fondo en el sitio de tu Gobierno Regional.</span>}
                      <button className="btn g" type="button" onClick={() => ask(f)}>Preguntar en el foro</button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
