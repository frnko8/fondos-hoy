'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase, sha256 } from '@/lib/supabase';
import { FORUM_CATS } from '@/lib/funds';

const COLORS = ['#ff4f8b', '#1fb5cf', '#ff8a3d', '#7b6bf0', '#2e9e6b'];
const color = (n) => COLORS[[...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];
const initials = (n) => String(n).trim().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';
function ago(iso) {
  const ms = new Date(iso).getTime();
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return 'recién';
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  if (s < 604800) return `hace ${Math.floor(s / 86400)} d`;
  return new Date(ms).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Códigos de borrado: se guardan solo en el navegador de quien publicó.
const TOKENS_KEY = 'fh_tokens';
const readTokens = () => { try { return JSON.parse(localStorage.getItem(TOKENS_KEY) || '{}'); } catch { return {}; } };
const saveToken = (key, token) => { const t = readTokens(); t[key] = token; try { localStorage.setItem(TOKENS_KEY, JSON.stringify(t)); } catch {} };

const AVISO_COLS = 'id,created_at,name,cat,title,body,contact,pinned';
const COM_COLS = 'id,created_at,aviso_id,name,body';

export default function Forum({ draft }) {
  const sb = useMemo(() => getSupabase(), []);
  const [state, setState] = useState(sb ? 'loading' : 'off');
  const [posts, setPosts] = useState([]);
  const [comments, setComments] = useState([]);
  const [tokens, setTokens] = useState({});
  const [cat, setCat] = useState('Todos');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('new');
  const [openId, setOpenId] = useState(null);
  const [pendingDel, setPendingDel] = useState(null);
  const [form, setForm] = useState({ name: '', cat: FORUM_CATS[0], title: '', body: '', contact: '' });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [cdrafts, setCdrafts] = useState({});
  const [cname, setCname] = useState('');
  const nameRef = useRef(null);
  const titleRef = useRef(null);

  useEffect(() => {
    setTokens(readTokens());
    try { const n = localStorage.getItem('fh_name') || ''; setCname(n); setForm((f) => ({ ...f, name: n })); } catch {}
  }, []);

  // Borrador recibido desde "Preguntar en el foro"
  useEffect(() => {
    if (!draft) return;
    setForm((f) => ({ ...f, cat: draft.cat, title: draft.title }));
    setTimeout(() => (form.name ? titleRef : nameRef).current?.focus({ preventScroll: true }), 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  async function load() {
    const [a, c] = await Promise.all([
      sb.from('avisos').select(AVISO_COLS).order('created_at', { ascending: false }).limit(500),
      sb.from('comentarios').select(COM_COLS).order('created_at', { ascending: true }).limit(2000),
    ]);
    if (a.error || c.error) { setState('error'); return; }
    setPosts(a.data); setComments(c.data); setState('live');
  }

  // Carga inicial y actualización en vivo
  useEffect(() => {
    if (!sb) return;
    load();
    const ch = sb.channel('foro')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'avisos' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comentarios' }, load)
      .subscribe();
    const slow = setTimeout(() => setState((s) => (s === 'loading' ? 'slow' : s)), 10000);
    return () => { clearTimeout(slow); sb.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sb]);

  const counts = useMemo(() => {
    const m = {}; comments.forEach((c) => { m[c.aviso_id] = (m[c.aviso_id] || 0) + 1; }); return m;
  }, [comments]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return posts
      .filter((p) => (cat === 'Todos' || p.cat === cat) && (!s || `${p.title} ${p.body} ${p.name} ${p.cat}`.toLowerCase().includes(s)))
      .sort((a, b) => (b.pinned - a.pinned) || (sort === 'com' ? (counts[b.id] || 0) - (counts[a.id] || 0) : 0) || (new Date(b.created_at) - new Date(a.created_at)));
  }, [posts, cat, q, sort, counts]);

  const canWrite = state === 'live';
  const rememberName = (n) => { try { localStorage.setItem('fh_name', n); } catch {} };

  async function publish(e) {
    e.preventDefault();
    const d = { name: form.name.trim(), cat: form.cat, title: form.title.trim(), body: form.body.trim(), contact: form.contact.trim() };
    if (!d.name || !d.title || !d.body) { setMsg('Completa tu nombre, el título y el detalle.'); return; }
    if (!canWrite || busy) return;
    setBusy(true); setMsg('Publicando…');
    const token = crypto.randomUUID();
    const { data, error } = await sb.from('avisos').insert({ ...d, delete_hash: await sha256(token) }).select('id').single();
    setBusy(false);
    if (error) { setMsg('No se pudo publicar. Revisa tu conexión y vuelve a intentarlo.'); return; }
    saveToken('a:' + data.id, token); setTokens(readTokens()); rememberName(d.name); setCname(d.name);
    setForm({ ...form, title: '', body: '', contact: '' });
    setCat('Todos'); setOpenId(data.id); setMsg('Aviso publicado. Ya lo puede ver toda la comunidad.');
    load();
  }

  async function comment(e, avisoId) {
    e.preventDefault();
    const body = (cdrafts[avisoId] || '').trim(), name = cname.trim();
    if (!name || !body || !canWrite || busy) return;
    setBusy(true);
    const token = crypto.randomUUID();
    const { data, error } = await sb.from('comentarios').insert({ aviso_id: avisoId, name, body, delete_hash: await sha256(token) }).select('id').single();
    setBusy(false);
    if (error) { setMsg('No se pudo comentar. Vuelve a intentarlo.'); return; }
    saveToken('c:' + data.id, token); setTokens(readTokens()); rememberName(name);
    setCdrafts({ ...cdrafts, [avisoId]: '' });
    load();
  }

  async function remove(kind, id) {
    const token = tokens[(kind === 'aviso' ? 'a:' : 'c:') + id];
    if (!token || busy) return;
    setBusy(true);
    const { data, error } = await sb.rpc(kind === 'aviso' ? 'borrar_aviso' : 'borrar_comentario', { p_id: id, p_token: token });
    setBusy(false); setPendingDel(null);
    if (error || !data) { setMsg('No se pudo eliminar.'); return; }
    if (kind === 'aviso') setOpenId(null);
    load();
  }

  function goPost() {
    document.getElementById('askForm')?.scrollIntoView({ block: 'start' });
    setTimeout(() => (form.name ? titleRef : nameRef).current?.focus({ preventScroll: true }), 300);
  }

  const status = {
    loading: ['Conectando con el foro…', false],
    slow: ['El foro está tardando en responder. Los avisos aparecerán apenas se conecte.', false],
    off: ['El foro no está configurado: faltan las variables de Supabase (revisa el README).', true],
    error: ['No se pudo conectar con el foro. Recarga la página para intentarlo de nuevo.', true],
    live: [`${posts.length} ${posts.length === 1 ? 'aviso publicado' : 'avisos publicados'} · se actualiza en vivo`, false],
  }[state];

  return (
    <section className="band" id="foro">
      <div className="wrap">
        <div className="fhead">
          <div>
            <h2>Foro</h2>
            <p className="lede">Publica avisos para buscar equipo, ofrecer servicios o compartir convocatorias, y pregunta sobre postulaciones. Cualquier persona puede comentar.</p>
          </div>
          <button className="btn" type="button" onClick={goPost}>Publicar un aviso</button>
        </div>
        <p className={`fstatus${status[1] ? ' warn' : ''}`} aria-live="polite">{status[0]}</p>

        <div className="forum">
          <div>
            <div className="ftools">
              <label htmlFor="fSearch" className="sr">Buscar en el foro</label>
              <input id="fSearch" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en el foro" />
              <label htmlFor="fSort" className="sr">Ordenar avisos</label>
              <select id="fSort" value={sort} onChange={(e) => setSort(e.target.value)}><option value="new">Más recientes</option><option value="com">Más comentados</option></select>
            </div>
            <div className="cats" role="group" aria-label="Categorías del foro">
              {['Todos', ...FORUM_CATS].map((c) => (
                <button key={c} className="chip" type="button" aria-pressed={c === cat} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>

            {list.length === 0 && (
              <div className="fempty">{posts.length ? 'No hay avisos con ese filtro. Prueba con otra categoría.' : state === 'live' ? 'Todavía no hay avisos. Publica el primero con el formulario.' : 'Los avisos aparecerán aquí cuando el foro se conecte.'}</div>
            )}
            {list.map((p) => {
              const cs = comments.filter((c) => c.aviso_id === p.id);
              const open = openId === p.id;
              return (
                <article key={p.id} className={`thread${p.pinned ? ' pin' : ''}`}>
                  <button type="button" aria-expanded={open} onClick={() => { setOpenId(open ? null : p.id); setPendingDel(null); }}>
                    <span className="av" style={{ background: color(p.name) }}>{initials(p.name)}</span>
                    <span>
                      <h3>{p.title}</h3>
                      <span className="m" style={{ display: 'block' }}><span className="ctag">{p.pinned ? 'Fijado' : p.cat}</span>{p.name} · {ago(p.created_at)}</span>
                    </span>
                    <span className="rc">{cs.length} {cs.length === 1 ? 'comentario' : 'comentarios'}</span>
                  </button>
                  {open && (
                    <div className="replies">
                      <p className="pbody">{p.body}</p>
                      {p.contact && <p className="pcontact"><b>Contacto:</b> {p.contact}</p>}
                      {tokens['a:' + p.id] && (
                        <div className="pact">
                          {pendingDel === p.id ? (
                            <>
                              <span className="note">¿Eliminar este aviso y sus comentarios?</span>
                              <button className="lnk" type="button" onClick={() => remove('aviso', p.id)}>Sí, eliminar</button>
                              <button className="lnk" type="button" style={{ color: 'var(--mut)' }} onClick={() => setPendingDel(null)}>Cancelar</button>
                            </>
                          ) : (
                            <button className="lnk" type="button" onClick={() => setPendingDel(p.id)}>Eliminar aviso</button>
                          )}
                        </div>
                      )}
                      {cs.length === 0 && <p className="note">Aún no hay comentarios. Sé la primera persona en responder.</p>}
                      {cs.map((c) => (
                        <div className="reply" key={c.id}>
                          <div className="m note">
                            <span>{c.name} · {ago(c.created_at)}</span>
                            {tokens['c:' + c.id] && <button className="lnk" type="button" onClick={() => remove('comentario', c.id)}>Eliminar</button>}
                          </div>
                          <p>{c.body}</p>
                        </div>
                      ))}
                      {canWrite && (
                        <form className="rform" onSubmit={(e) => comment(e, p.id)}>
                          <label className="sr" htmlFor={`cn-${p.id}`}>Tu nombre</label>
                          <input id={`cn-${p.id}`} required maxLength={40} placeholder="Tu nombre" value={cname} onChange={(e) => setCname(e.target.value)} />
                          <label className="sr" htmlFor={`ct-${p.id}`}>Tu comentario</label>
                          <input id={`ct-${p.id}`} required maxLength={600} placeholder="Escribe un comentario" value={cdrafts[p.id] || ''} onChange={(e) => setCdrafts({ ...cdrafts, [p.id]: e.target.value })} />
                          <button className="btn" type="submit" disabled={busy}>Comentar</button>
                        </form>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <form className="ask" id="askForm" onSubmit={publish}>
            <h3>Publicar un aviso</h3>
            <p className="note" style={{ margin: 0 }}>Tu nombre y tu aviso serán visibles para todas las personas que visiten la página.</p>
            <fieldset disabled={!canWrite} style={{ border: 0, padding: 0, margin: 0 }}>
              <label htmlFor="aName">Nombre o proyecto</label>
              <input id="aName" ref={nameRef} required maxLength={40} placeholder="Ej.: Camila R. o Productora Norte" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              <label htmlFor="aCat">Tipo de aviso</label>
              <select id="aCat" value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>{FORUM_CATS.map((c) => <option key={c}>{c}</option>)}</select>
              <label htmlFor="aTitle">Título</label>
              <input id="aTitle" ref={titleRef} required maxLength={120} placeholder="Ej.: Busco sonidista para cortometraje" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <label htmlFor="aBody">Detalle</label>
              <textarea id="aBody" required maxLength={1500} placeholder="Fechas, lugar, tipo de proyecto, condiciones…" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
              <label htmlFor="aContact">Contacto (opcional)</label>
              <input id="aContact" maxLength={80} placeholder="Correo, Instagram o teléfono" value={form.contact} onChange={(e) => setForm({ ...form, contact: e.target.value })} />
              <button className="btn" type="submit" disabled={busy}>Publicar aviso</button>
            </fieldset>
            <p className="ok" aria-live="polite">{msg}</p>
          </form>
        </div>
      </div>
    </section>
  );
}
