import { icon } from './icons.js?v=4';
import { db, login, logout, manager } from './supabase.js?v=5';
import {
  fallback, historyRows as fetchHistory, importEdits, localEdits, localHistory, put, readCatalog, refresh, renameInstitution, save, watch,
} from './storage.js?v=6';

const MAZA = 'Universidad Maza';
const $ = (selector) => document.querySelector(selector);
const header = $('header');
const main = $('main');
const modal = $('dialog');
const views = ['consulta', 'simulador', 'gestion'];
const modes = ['Consulta', 'Simulador', 'Gestión'];
const tabs = ['Inicio', 'Instituciones', 'Carreras y planes', 'Equivalencias', 'Comparador', 'Historial'];
const tabIcons = ['layout-dashboard', 'landmark', 'library', 'network', 'scale', 'history'];
const types = ['Directas', 'Con complementación', 'Extracurriculares'];

const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const unique = (items) => [...new Set(items)];
const normalize = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function button(text, iconName, action, cls = '', title = '') {
  const label = title ? ` aria-label="${esc(title)}" title="${esc(title)}"` : '';
  return `<button type="button" class="${cls}" data-action="${esc(action)}"${label}>${iconName ? icon(iconName) : ''}${esc(text)}</button>`;
}

// ---------- Estado ----------
let plans;
let equivalences;
let o;
let d;
let view = 0;
let area = 0;
let picked = new Set();
let list = false;
let filter = 0;
let query = '';
let user;
let entries = [];
let saving = false;
let outdated = false;
let pendingImport = [];
let entering = false;

function load() {
  ({ plans, equivalences } = readCatalog());
  o = plans.origin.find(({ id }) => id === o?.id) ?? plans.origin[0];
  d = plans.destination.find(({ id }) => id === d?.id) ?? plans.destination[0];
}

function notice(text = '') {
  const box = $('#sync');
  box.hidden = !text;
  box.innerHTML = text ? `${esc(text)} ${button('Recargar', '', 'reload', 'line')}` : '';
}

function access(message = '') {
  panel('Acceso a Gestión', `<div class="login">
    <p class="mut">Iniciá sesión con tu cuenta autorizada para administrar las equivalencias.</p>
    ${message ? `<p class="bad" role="alert">${esc(message)}</p>` : ''}
    <button type="button" class="line" data-action="login">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.92 3.27-4.75 3.27-8.09Z"/>
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.05-3.71 1.05-2.86 0-5.29-1.93-6.16-4.53H2.15v2.84A11 11 0 0 0 12 23Z"/>
        <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.15a11 11 0 0 0 0 9.88Z"/>
        <path fill="#EA4335" d="M12 5.37c1.62 0 3.07.56 4.21 1.65l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.85 6.06L5.84 9.9C6.71 7.3 9.14 5.37 12 5.37Z"/>
      </svg>Continuar con Google
    </button>
    </div>`);
}

function loginProgress(text) {
  return `<span class="login-progress" role="status"><span class="spinner" aria-hidden="true"></span><span>${esc(text)}</span></span>`;
}

async function enter() {
  if (entering) return;
  entering = true;
  panel('Acceso a Gestión', `<div class="login">${loginProgress('Verificando tu sesión…')}</div>`);
  const progress = modal.querySelector('.login-progress');
  const active = () => modal.open && progress.isConnected;
  try {
    const account = await manager();
    if (!active()) return;
    if (!account) return access(account === false ? 'Esta cuenta no tiene permiso para acceder a Gestión.' : '');
    progress.lastElementChild.textContent = 'Cargando Gestión…';
    const history = await fetchHistory();
    if (!active()) return;
    await refresh(active, true);
    if (!active()) return;
    load();
    notice();
    outdated = false;
    entries = history;
    user = account;
    modal.close();
    go(2);
  } catch {
    if (active()) access('No pudimos verificar el acceso. Revisá tu conexión y volvé a intentarlo.');
  } finally {
    entering = false;
  }
}

function leave() {
  user = null;
  entries = [];
  pendingImport = [];
  if (view === 2) {
    modal.close();
    modal.replaceChildren();
    go(0);
  }
}

const publicDestinationId = (id) => id.replace(/^maza-/, '');
const allPlans = () => [...plans.origin, ...plans.destination];
const institutionOf = (plan) => (plans.destination.includes(plan) ? MAZA : plan.institution);
const institutions = () => unique([...plans.origin.map(({ institution }) => institution), ...plans.institutions]);
const records = () => equivalences.filter((r) => r.originPlanId === o.id && r.destinationPlanId === d.id);
const names = (r, end) => (end ? r.recognized : r.required).map((k) => (end ? d : o).subjects[k] ?? k);
const all = (r) => r.required.every((k) => picked.has(k));
const some = (r) => r.required.some((k) => picked.has(k));
// Con una sola materia de origen, la complementación es obligatoria; con varias, es para quien aprobó solo una parte.
const kind = (r) => (r.extracurricular ? 2 : r.complement && (r.required.length === 1 || !(view === 1 && all(r))) ? 1 : 0);
const valid = () => records().filter((r) => view !== 1 || all(r) || (r.complement && some(r)));

function readUrl() {
  const params = new URLSearchParams(location.search);
  view = params.get('vista') === 'simulador' ? 1 : 0;
  const origin = plans.origin.find(({ id }) => id === params.get('plan'));
  const destino = params.get('destino');
  const destination = plans.destination.find(({ id }) => id === destino || publicDestinationId(id) === destino);
  if (origin) o = origin;
  if (destination) d = destination;
  picked = new Set((params.get('materias') ?? '').split(',').filter((k) => k in o.subjects));
}

function writeUrl() {
  const url = new URL(location.href);
  url.search = '';
  if (view) url.searchParams.set('vista', views[view]);
  url.searchParams.set('plan', o.id);
  url.searchParams.set('destino', publicDestinationId(d.id));
  if (view === 1 && picked.size) url.searchParams.set('materias', [...picked].join(','));
  history.replaceState(null, '', url);
}

// ---------- Selector de planes ----------
function select(label, id, items, value, chooser = true) {
  const disabled = items.length === 1 && id === 'dp' ? ' disabled' : '';
  const options = items.map(([key, text]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(text)}</option>`).join('');
  return `<label>${esc(label)}<select id="${id}"${chooser ? ' data-choose' : ''}${disabled}>${options}</select></label>`;
}
const pairs = (items) => unique(items).map((text) => [text, text]);

function selectors() {
  const same = plans.origin.filter((p) => p.institution === o.institution);
  return `<div class="columns"><section><h3 class="flex"><span class="symbol">${icon('landmark')}</span>Plan de origen</h3><div class="fields">
    ${select('Institución educativa', 'inst', pairs(plans.origin.map((p) => p.institution)), o.institution)}
    ${select('Plan de estudios', 'op', same.filter((p) => p.program === o.program).map((p) => [p.id, p.label]), o.id)}
    ${select('Carrera de origen', 'prog', pairs(same.map((p) => p.program)), o.program)}</div></section>
    <section><h3 class="flex"><span class="symbol">${icon('graduation-cap')}</span>Carrera de destino</h3>
    ${select('Carrera universitaria', 'dest', pairs(plans.destination.map((p) => p.program)), d.program)}
    ${select('Plan de destino', 'dp', plans.destination.filter((p) => p.program === d.program).map((p) => [p.id, p.label]), d.id)}</section></div>`;
}

function choose(id, value) {
  if (id === 'inst') o = plans.origin.find((p) => p.institution === value);
  if (id === 'prog') o = plans.origin.find((p) => p.institution === o.institution && p.program === value);
  if (id === 'op') o = plans.origin.find((p) => p.id === value);
  if (id === 'dest') d = plans.destination.find((p) => p.program === value);
  if (id === 'dp') d = plans.destination.find((p) => p.id === value);
  if (!['dp', 'dest'].includes(id)) picked.clear();
  filter = 0;
  query = '';
  render();
}

// ---------- Consulta y Simulador ----------
function go(n) {
  if (n === 2 && !user) return enter();
  if (n !== 2 && user) {
    user = null;
    entries = [];
    pendingImport = [];
  }
  view = n;
  filter = 0;
  query = '';
  area = 0;
  render();
  if (outdated && n !== 2) sync();
  scrollTo(0, 0);
}

function render() {
  writeUrl();
  header.innerHTML = `<div class="wrap bar"><button type="button" class="brand" data-action="go:0"><img src="./img/logo.png" alt="${MAZA}" width="127" height="43"><span>Portal académico</span></button>
    <nav aria-label="Pantallas">${modes.map((m, i) => button(m, ['book-open', 'calculator', 'settings-2'][i], `go:${i}`, i === view ? 'active' : '')).join('')}${button('', 'circle-help', 'help', 'help', 'Ayuda')}</nav></div>`;
  for (const [i, b] of [...header.querySelectorAll('nav button:not(.help)')].entries()) if (i === view) b.setAttribute('aria-current', 'page');
  document.title = `${modes[view]} · Equivalencias académicas · ${MAZA}`;
  if (view === 2) return admin();

  const hero = view === 0
    ? '<h1>Tu trayectoria académica<br><em>continúa acá.</em></h1><p>Descubrí qué materias de tus estudios anteriores pueden ser reconocidas en tu nueva carrera.</p>'
    : '<h1>Simulá tus <em>equivalencias.</em></h1><p>Elegí los planes y marcá las materias que ya aprobaste para ver tu resultado personalizado.</p>';
  main.innerHTML = `<div class="hero"><div class="art"></div><svg class="twinkle" viewBox="0 0 550 120" fill="#fae5ff" aria-hidden="true"><path d="M0 100Q35 12 100 51T220 74 M330 70Q399 12 455 43T550 20" fill="none" stroke="#ecc2f1" stroke-width=".8" stroke-dasharray="3 5"/><circle cx="0" cy="100" r="3"/><circle cx="100" cy="51" r="3"/><circle cx="455" cy="43" r="3"/></svg>
    <div class="wrap"><div class="eyebrow">EQUIVALENCIAS ACADÉMICAS</div>${hero}</div></div>
    <div class="wrap"><form class="box chooser" aria-label="Elegir planes de estudio">${selectors()}<div class="bar actions"><aside class="plan-notice" aria-label="Verificación del plan de estudios">${icon('info')}<p>Antes de constatar las equivalencias, <strong>revisá que el número de tu plan de estudios coincida con el seleccionado.</strong> En caso de duda o consulta podés comunicarte a <a href="mailto:directorcem@umaza.edu.ar">directorcem@umaza.edu.ar</a> o llamar al <a href="tel:4056221">4056221</a>.</p></aside>${button(view ? 'Elegir materias' : 'Consultar equivalencias', view ? 'list-checks' : 'search', 'jump:target', 'primary')}</div></form>
    <div id="target" class="results">${view ? simulation() : ''}<div id="results"></div></div></div>`;
  $('.hero').onpointermove = (event) => {
    const art = $('.art');
    art.style.setProperty('--x', `${(event.clientX / innerWidth - 0.5) * 6}px`);
    art.style.setProperty('--y', `${(event.offsetY / art.offsetHeight - 0.5) * 4}px`);
  };
  results();
}

function jump(id) {
  $(`#${id}`).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

function checks(plan, ids, name = '') {
  return Object.entries(plan.subjects).map(([k, v]) => `<label class="check"><input type="checkbox" value="${esc(k)}"${name ? ` name="${name}"` : ''}${ids.includes(k) ? ' checked' : ''}>${esc(v)}</label>`).join('');
}

function simulation() {
  return `<div class="bar subhead"><h2>Mis materias aprobadas</h2>${button('Limpiar selección', '', 'reset-pick', 'link')}</div>
    <div class="box padded"><input type="search" aria-label="Buscar materia de origen" placeholder="Buscar una materia de origen" data-find="#subjects"><div id="subjects" class="checks">${checks(o, [...picked], 'pick') || 'Este plan no tiene materias cargadas.'}</div></div><div id="metrics" aria-live="polite"></div>`;
}

const metric = (n, text) => `<div class="box"><b>${n}</b>${esc(text)}</div>`;

function results() {
  const rr = valid();
  if (view === 1) {
    const unmatched = [...picked].filter((k) => !rr.some((r) => r.required.includes(k))).map((k) => esc(o.subjects[k]));
    $('#metrics').innerHTML = `<div class="metrics">${metric(picked.size, 'Materias seleccionadas')}${metric(unique(rr.filter((r) => kind(r) === 0).flatMap((r) => r.recognized)).length, 'Posibles directas')}${metric(rr.filter((r) => kind(r) === 1).length, 'Con complementación')}${metric(unique(rr.filter((r) => r.extracurricular).flatMap((r) => r.recognized)).length, 'Extracurriculares posibles')}</div>${picked.size ? `<p class="mut air">Sin coincidencia completa o con complementación en esta selección • ${unmatched.join(', ') || 'Ninguna'}</p>` : ''}`;
  }
  $('#results').innerHTML = `<div class="print"><h3>${MAZA} · Informe orientativo</h3>${esc(`${o.institution} · ${o.program} · ${o.label} / ${d.program} · ${d.label}`)}<p>${view ? `Materias aprobadas declaradas • ${[...picked].map((k) => esc(o.subjects[k])).join(', ')}` : ''}</p></div>
    <div class="bar heading"><h2 id="results-title" tabindex="-1">${view ? 'Tu resultado' : 'Equivalencias registradas'} <span class="count">${rr.length}</span></h2><div class="flex"><div class="switch" role="group" aria-label="Forma de ver las equivalencias">${button('Mapa', 'network', 'list:0', list ? '' : 'active')}${button('Lista', 'list', 'list:1', list ? 'active' : '')}</div>${button('PDF', 'file-down', 'report', 'line', 'Imprimir o guardar como PDF')}</div></div>
    <div class="bar tools"><input aria-label="Filtrar equivalencias" type="search" placeholder="Buscar por materia…" value="${esc(query)}" data-query><div class="flex" role="group" aria-label="Tipo de equivalencia">${['Todas', ...types].map((t, i) => button(t, '', `filter:${i}`, filter === i ? 'active' : '')).join('')}</div></div>
    <div id="map"></div><p class="note">Resultado orientativo sujeto a validación académica de la ${MAZA}. ${view ? '' : button('Simular con mis materias', 'calculator', 'go:1', 'link')}</p>`;
  for (const b of $('#results').querySelectorAll('.switch button, .tools button')) b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  draw();
}

function report() {
  const [f, q] = [filter, query];
  filter = 0;
  query = '';
  draw();
  window.print();
  [filter, query] = [f, q];
  draw();
}

function wires(a, b) {
  let lines = '';
  for (let i = 0; i < a; i++) {
    for (let j = 0; j < b; j++) {
      const y = ((i + 0.5) * 100) / a;
      const z = ((j + 0.5) * 100) / b;
      lines += `<path pathLength="1" d="M0 ${y} C45 ${y} 55 ${z} 100 ${z}" fill="none" stroke="currentColor" stroke-width="1.7" vector-effect="non-scaling-stroke"/><circle cx="0" cy="${y}" r="2.1"/><circle cx="100" cy="${z}" r="2.1"/>`;
    }
  }
  return `<svg class="wires" aria-hidden="true" viewBox="0 0 100 100" fill="currentColor" preserveAspectRatio="none">${lines}</svg>`;
}

function emptyText() {
  if (!records().length) return 'Sin equivalencias registradas para este plan. Consultá a la dirección de carrera.';
  if (view === 1 && !picked.size) return 'Marcá tus materias aprobadas para comenzar.';
  if (view === 1 && !valid().length) return 'Tu selección todavía no reúne los requisitos de una equivalencia.';
  return 'No hay resultados con estos filtros.';
}

function draw() {
  const q = normalize(query.trim());
  const rr = valid().filter((r) => (!filter || kind(r) === filter - 1) && normalize([...names(r), ...names(r, true)].join(' ')).includes(q));
  const map = $('#map');
  map.className = list ? 'rows' : 'map';
  if (!rr.length) {
    map.innerHTML = `<div class="box empty">${esc(emptyText())}</div>`;
    return;
  }
  map.innerHTML = `<div class="bar colheads"><span>${icon('landmark')}${esc(o.institution)} · Origen</span><span>${icon('graduation-cap')}${MAZA} · Destino</span></div>${rr.map((r) => {
    const t = kind(r);
    const origin = names(r).map((n, i) => {
      const done = view === 1 && picked.has(r.required[i]);
      return `<span class="node">${icon(done ? 'circle-check' : 'book-open')}<span>${esc(n)}${view === 1 && !done ? ' <span class="pending">(pendiente)</span>' : ''}</span></span>`;
    }).join('');
    const end = names(r, true).map((n) => `<span class="node end">${icon(t === 1 ? 'clock' : 'circle-check')}<span>${esc(n)}${t ? `<br><span class="status">${t === 1 ? 'Complementación' : 'Extracurricular'}</span>` : ''}${t === 1 && r.required.length === 1 ? '<span class="callout">Requiere examen de complementación. Tocá para ver los temas.</span>' : ''}</span></span>`).join('');
    return `<button type="button" class="relation" data-t="${t}" data-action="detail:${esc(r.id)}" aria-label="${esc(`${names(r).join(' y ')}: ${names(r, true).join(', ')}. Ver detalle`)}"><span class="stack">${origin}</span>${wires(r.required.length, r.recognized.length)}<span class="stack">${end}</span></button>`;
  }).join('')}`;
}

// ---------- Panel lateral ----------
function panel(title, html) {
  modal.setAttribute('aria-label', title);
  modal.innerHTML = `<div class="bar"><h2>${esc(title)}</h2>${button('', 'x', 'close', 'line', 'Cerrar')}</div>${html}`;
  modal.showModal();
  modal.scrollTop = 0;
}

function help() {
  panel('Ayuda', `<h3>¿Qué plan elijo?</h3><p>Buscá el número de resolución en tu plan de estudios o consultá en tu institución de origen.</p>
    <h3>¿Cómo leo el mapa?</h3><p>Cada conexión une materias de origen con sus posibles reconocimientos. Seleccioná una relación para ver sus requisitos.</p><p>En Simulador, marcá solo las materias aprobadas. Con PDF podés imprimir o guardar el informe completo.</p>
    <h3>Contacto académico</h3><p><a href="mailto:directorcem@umaza.edu.ar">directorcem@umaza.edu.ar</a></p><p>Teléfono <a href="tel:4056221">4056221</a></p><p><a href="https://www.umaza.edu.ar/" target="_blank" rel="noopener">Sitio de la ${MAZA}</a></p>
    <p class="note">La consulta y el simulador son públicos. Gestión requiere una cuenta de Google autorizada.</p>`);
}

function detail(id) {
  const r = equivalences.find((x) => x.id === id);
  let rule = r.required.length > 1
    ? 'Se requieren todas las materias de origen para el reconocimiento directo. '
    : 'Equivalencia directa si aprobaste la materia de origen. ';
  if (r.complement && r.required.length === 1) rule = '';
  panel('Detalle de equivalencia', `<h3>${esc(o.institution)} · ${esc(o.label)}</h3>${names(r).map((n, j) => `<p>${icon(view === 1 && picked.has(r.required[j]) ? 'circle-check' : 'book-open')} ${esc(n)}</p>`).join('')}
    <h3>${MAZA} · ${esc(d.label)}</h3>${names(r, true).map((n) => `<p>${icon('graduation-cap')} ${esc(n)}</p>`).join('')}
    <div class="note">${r.extracurricular ? 'Reconocimiento extracurricular. ' : ''}${rule}${esc(r.complement)}</div>${view === 0 ? button('Simular esta equivalencia', 'calculator', `simulate:${r.id}`, 'primary') : ''}`);
}

function simulate(id) {
  modal.close();
  picked = new Set(equivalences.find((x) => x.id === id).required);
  go(1);
  jump('metrics');
}

// ---------- Gestión ----------
function row(html, action = '', iconName = 'pencil') {
  return `<div class="bar item"><div>${html}</div>${action ? button('', iconName, action, 'line', 'Editar') : ''}</div>`;
}

function historyRows(n = Infinity) {
  return `<div class="box">${entries.slice(0, n).map((entry) => row(esc(entry))).join('') || row('Sin modificaciones registradas.')}</div>`;
}

function admin() {
  if (!user) return;
  const inst = institutions();
  let html = '';
  let add = '';
  if (area === 0) {
    html = `<div class="metrics">${metric(inst.length, 'Instituciones de origen')}${metric(allPlans().length, 'Planes de estudio')}${metric(equivalences.length, 'Equivalencias')}</div>
      <h3 class="subhead">Cobertura por institución</h3><div class="box">${inst.map((name, i) => {
    const own = plans.origin.filter((p) => p.institution === name);
    const count = equivalences.filter((r) => own.some((p) => p.id === r.originPlanId)).length;
    return row(`<b>${esc(name)}</b><br><small>${plural(own.length, 'plan de origen', 'planes de origen')} · ${plural(count, 'equivalencia', 'equivalencias')}</small>`, `edit-inst:${i}`);
  }).join('')}</div><h3 class="subhead">Últimos cambios</h3>${historyRows(3)}`;
  }
  if (area === 1) {
    add = button('Nueva institución', 'plus', 'edit-inst:-1', 'primary');
    html = inst.map((name, i) => row(esc(name), `edit-inst:${i}`)).join('');
  }
  if (area === 2) {
    add = button('Nuevo plan', 'plus', 'edit-plan:-1', 'primary');
    html = allPlans().map((p, i) => row(`<b>${esc(p.program)}</b><br><small>${esc(`${institutionOf(p)} · ${p.label}`)} · ${plural(Object.keys(p.subjects).length, 'materia', 'materias')}</small>`, `edit-plan:${i}`)).join('');
  }
  if (area === 3 || area === 4) {
    html = `<form class="box air" aria-label="Elegir planes de estudio">${selectors()}</form>`;
    if (area === 3) {
      html += `<div class="bar subhead"><b>${plural(records().length, 'equivalencia', 'equivalencias')}</b>${button('Nueva equivalencia', 'plus', 'edit-rule:', 'primary')}</div>
        <div class="box">${records().map((r) => row(`<small>${esc(names(r).join(' + '))}</small><br><b>${esc(names(r, true).join(' · '))}</b><br><small>${types[kind(r)]}</small>`, `edit-rule:${r.id}`)).join('') || row('Todavía no hay equivalencias.')}</div>`;
    } else {
      html += `<p class="mut">Compará las materias de ambos planes. Las marcas indican que existe una relación registrada. Elegí materias de cada lado para vincularlas.</p>${editor()}`;
    }
  }
  if (area === 5) {
    html = historyRows();
    const legacy = localHistory();
    if (legacy.length) html += `<h3 class="subhead">Historial anterior · Solo en este navegador</h3>
      <div class="box">${legacy.map((entry) => row(esc(entry))).join('')}</div>`;
  }
  main.innerHTML = `<div class="admin"><aside aria-label="Secciones de gestión">${tabs.map((t, i) => button(t, tabIcons[i], `tab:${i}`, area === i ? 'active' : '')).join('')}${button('Vista alumno', 'book-open', 'go:0')}</aside>
    <article><div class="bar heading"><h2>${tabs[area]}</h2>${add}</div>
    <div class="bar air account"><span>${esc(user.email)}</span>${button('Cerrar sesión', '', 'logout', 'line')}</div>
    ${area === 0 ? button('Revisar cambios de este navegador', 'history', 'import', 'line') : ''}
    ${[1, 2].includes(area) ? `<div class="box">${html}</div>` : html}</article></div>`;
}

function tab(i) {
  area = i;
  admin();
  scrollTo(0, 0);
}

async function reviewImport() {
  try {
    pendingImport = await localEdits();
    if (!user) return;
  } catch {
    return panel('Importación', '<p>No se pudieron leer los datos anteriores de este navegador.</p>');
  }
  if (!pendingImport.length) return panel('Importación', '<p>No hay cambios locales pendientes.</p>');
  panel('Importar cambios locales', `<p>Se publicarán los elementos marcados. Los conflictos quedan sin marcar: seleccionarlos reemplaza la versión compartida.</p>
    <form data-submit="import"><div class="air">${pendingImport.map(({ label, conflict, item, previous }, i) =>
    `<label class="check"><input type="checkbox" name="import" value="${i}" ${conflict ? '' : 'checked'}>${esc(label)}${conflict ? ' · Conflicto' : ''}</label>
    <details><summary>Ver datos</summary>${previous ? `<b>Publicado</b><pre>${esc(JSON.stringify(previous, null, 2))}</pre>` : ''}
    <b>Local</b><pre>${esc(JSON.stringify(item, null, 2))}</pre></details>`).join('')}</div>
    <div id="error" class="bad" role="alert"></div><button class="primary">Publicar selección</button></form>`);
}

async function publishImport() {
  const selected = Array.from(modal.querySelectorAll('input:checked'), (input) => pendingImport[input.value]);
  if (!selected.length) return fail('Seleccioná al menos un cambio.');
  if (await persist((next) => importEdits(next, selected), `Importación local · ${selected.length} cambios`)) afterSave();
}

async function persist(action, message) {
  if (!user || saving) return false;
  saving = true;
  try {
    await save(action, message);
    load();
    try { entries = await fetchHistory(); } catch { notice('Cambios publicados. No se pudo actualizar el historial.'); }
    return !!user;
  } catch (error) {
    if (error.code === '40001') {
      notice('Hay cambios de otra sesión. Recargá antes de editar.');
      fail('El catálogo cambió. Copiá tus cambios y recargá antes de volver a guardar.');
    } else if (error.code === '42501') {
      leave();
      access('Tu cuenta ya no tiene acceso.');
    } else if (error.code?.startsWith('23')) {
      fail('Revisá si hay datos duplicados o materias en uso. No se guardaron los cambios.');
    } else {
      fail(error.cause === 'import' ? error.message : 'No se pudo confirmar el guardado. Revisá tu conexión y el historial.');
    }
    return false;
  } finally {
    saving = false;
  }
}

function afterSave() {
  modal.close();
  picked.clear();
  render();
}

const field = (title, id, value = '') => `<label>${esc(title)}<input required id="${id}" value="${esc(value)}"></label>`;
function form(action, body) {
  return `<form data-submit="${esc(action)}"><div class="air">${body}</div><div role="alert" class="bad" id="error"></div><button class="primary">Guardar cambios</button></form>`;
}
const fail = (message) => { const box = $('#error'); if (box) box.textContent = message; };
const val = (id) => $(`#${id}`).value.trim();

function editInst(i) {
  panel(i < 0 ? 'Nueva institución' : 'Editar institución', form(`save-inst:${i}`, field('Nombre de la institución', 'instName', institutions()[i])));
}

async function saveInst(i) {
  const old = institutions()[i];
  const name = val('instName');
  if (!name || name === MAZA || institutions().some((x) => x !== old && normalize(x) === normalize(name))) return fail('Ingresá un nombre único.');
  if (await persist((next) => renameInstitution(next, old, name), `Institución guardada · ${name}`)) afterSave();
}

function editPlan(i) {
  const p = allPlans()[i];
  const isDestination = p && plans.destination.includes(p);
  const options = p ? (isDestination ? [MAZA] : institutions()) : [...institutions(), MAZA];
  const subjects = Object.entries(p?.subjects ?? {}).map(([k, x], n) => field('Nombre', `s_${n}`, x)).join('');
  panel(i < 0 ? 'Nuevo plan' : 'Editar plan', form(`save-plan:${i}`, `${select('Institución', 'pi', pairs(options), p ? institutionOf(p) : options[0], false)}${field('Carrera', 'pc', p?.program)}${field('Plan de estudios', 'pl', p?.label)}
    <h3>Materias</h3>${subjects}<label>Agregar materias, una por línea<textarea id="newsub" rows="5"></textarea></label>`));
}

async function savePlanForm(i) {
  const p = allPlans()[i];
  const institution = val('pi');
  const program = val('pc');
  const label = val('pl');
  const isDestination = institution === MAZA;
  if (!program || !label || allPlans().some((x) => x !== p && institutionOf(x) === institution && x.program === program && x.label === label)) {
    return fail('Revisá los datos. Cada plan debe ser único.');
  }
  const subjects = {};
  Object.keys(p?.subjects ?? {}).forEach((k, n) => { subjects[k] = val(`s_${n}`); });
  for (const name of val('newsub').split('\n').map((x) => x.trim()).filter(Boolean)) subjects[`s${crypto.randomUUID()}`] = name;
  const subjectNames = Object.values(subjects);
  if (subjectNames.includes('') || unique(subjectNames.map(normalize)).length !== subjectNames.length) {
    return fail('Revisá los nombres de las materias. No se permiten duplicados.');
  }
  const plan = { ...(p ?? { id: crypto.randomUUID() }), institution, program, label, subjects };
  if (await persist((next) => put(isDestination ? next.destination : next.origin, plan), `Plan guardado · ${program} · ${label}`)) afterSave();
}

function editor(id = '') {
  const r = equivalences.find((x) => x.id === id);
  function side(end) {
    const p = end ? d : o;
    const keys = end ? 'recognized' : 'required';
    const linked = new Set(records().flatMap((x) => x[keys]));
    const items = Object.entries(p.subjects).map(([k, n]) => `<label class="check"><input type="checkbox" value="${esc(k)}"${r?.[keys].includes(k) ? ' checked' : ''}>${esc(n)}${area === 4 && linked.has(k) ? `<span title="Tiene una relación registrada">${icon('network')}</span>` : ''}</label>`).join('');
    return `<div class="side"><h3>${end ? 'Destino' : 'Origen'}</h3><input type="search" aria-label="Buscar materia de ${end ? 'destino' : 'origen'}" placeholder="Buscar materia" data-find="#${keys}"><div class="checks" id="${keys}">${items || 'Agregá materias al plan para empezar.'}</div></div>`;
  }
  const sides = side(false) + side(true);
  return `${form(`save-rule:${id}`, `${area === 4 ? `<div class="columns box">${sides}</div>` : sides}<label class="check"><input type="checkbox" id="extra"${r?.extracurricular ? ' checked' : ''}>Extracurricular</label><label>Condición de complementación (opcional)<textarea id="comp" rows="4">${esc(r?.complement)}</textarea></label>`)}<p id="saved" class="ok" role="status"></p>`;
}

function editRule(id) {
  panel(id ? 'Editar equivalencia' : 'Nueva equivalencia', editor(id));
}

async function saveRule(id) {
  const selected = (key) => Array.from(document.querySelectorAll(`#${key} input:checked`), (e) => e.value);
  const required = selected('required');
  const recognized = selected('recognized');
  const complement = val('comp');
  const extracurricular = $('#extra').checked;
  const current = equivalences.find((x) => x.id === id);
  if (!required.length || !recognized.length) return fail('Seleccioná materias de ambos planes.');
  if (complement && extracurricular) return fail('La complementación corresponde a una relación curricular, no extracurricular.');
  if (records().some((x) => x !== current && x.required.length === required.length && x.required.every((k) => required.includes(k)) && x.recognized.some((k) => recognized.includes(k)))) {
    return fail('Esta relación ya existe.');
  }
  const record = {
    id: current?.id ?? crypto.randomUUID(), originPlanId: o.id, destinationPlanId: d.id, required, recognized, complement, extracurricular,
  };
  const ok = await persist((next) => put(next.rules, record), `Equivalencia guardada · ${names(record).join(' + ')} / ${names(record, true).join(', ')}`);
  if (!ok) return;
  afterSave();
  if (area === 4) $('#saved').textContent = 'Equivalencia guardada.';
}

// ---------- Eventos ----------
const actions = {
  reload: () => location.reload(),
  login: async () => {
    const google = modal.querySelector('[data-action="login"]');
    google.disabled = true;
    google.innerHTML = loginProgress('Conectando con Google…');
    try { await login(); } catch {
      if (modal.open && google.isConnected) access('No pudimos conectar con Google. Volvé a intentarlo.');
    }
  },
  logout: async () => {
    try { await logout(); leave(); } catch { notice('No se pudo cerrar la sesión. Volvé a intentarlo.'); }
  },
  import: reviewImport,
  go: (n) => go(Number(n)),
  help,
  jump,
  'reset-pick': () => { picked.clear(); for (const input of document.querySelectorAll('#subjects input')) input.checked = false; writeUrl(); results(); },
  list: (n) => { list = n === '1'; results(); },
  filter: (n) => { filter = Number(n); results(); },
  report,
  detail,
  simulate,
  close: () => modal.close(),
  tab: (n) => tab(Number(n)),
  'edit-inst': (n) => editInst(Number(n)),
  'edit-plan': (n) => editPlan(Number(n)),
  'edit-rule': editRule,
};
const submits = {
  import: publishImport,
  'save-inst': (n) => saveInst(Number(n)),
  'save-plan': (n) => savePlanForm(Number(n)),
  'save-rule': saveRule,
};

function split(value) {
  const at = value.indexOf(':');
  return at === -1 ? [value, ''] : [value.slice(0, at), value.slice(at + 1)];
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target || saving) return;
  const [name, arg] = split(target.dataset.action);
  if (!user && ['tab', 'import', 'edit-inst', 'edit-plan', 'edit-rule'].includes(name)) return;
  actions[name]?.(arg);
});

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target.matches('[data-choose]')) choose(target.id, target.value);
  if (target.name === 'pick') {
    if (target.checked) picked.add(target.value);
    else picked.delete(target.value);
    filter = 0;
    query = '';
    writeUrl();
    results();
  }
});

document.addEventListener('input', (event) => {
  const target = event.target;
  if (target.matches('[data-query]')) { query = target.value; draw(); }
  if (target.matches('[data-find]')) {
    const text = normalize(target.value);
    for (const label of document.querySelectorAll(`${target.dataset.find} label`)) label.hidden = !normalize(label.textContent).includes(text);
  }
});

document.addEventListener('submit', async (event) => {
  const target = event.target;
  event.preventDefault();
  if (!target.dataset.submit || !user || saving) return;
  const [name, arg] = split(target.dataset.submit);
  const submit = target.querySelector('button.primary');
  submit.disabled = true;
  try { await submits[name]?.(arg); } finally { submit.disabled = false; }
});

modal.addEventListener('click', (event) => {
  if (!saving && event.target === modal && event.clientX < modal.getBoundingClientRect().left) modal.close();
});

modal.addEventListener('cancel', (event) => { if (saving) event.preventDefault(); });
modal.addEventListener('close', () => {
  modal.replaceChildren();
  if (outdated && view !== 2) sync();
});

async function sync() {
  if (saving) return;
  if (view === 2 || modal.open) {
    outdated = true;
    notice('Hay cambios nuevos. Recargá para verlos.');
    return;
  }
  try {
    if (await refresh(() => view !== 2 && !entering && !modal.open)) {
      load();
      render();
    }
    outdated = false;
    notice();
  } catch {
    notice('No se pudo actualizar el catálogo.');
  }
}

window.addEventListener('pageshow', (event) => {
  if (event.persisted && modal.open && modal.querySelector('[data-action="login"]:disabled')) access();
});

async function start() {
  const params = new URLSearchParams(location.search);
  const callback = params.has('code') || params.has('error') || location.hash.includes('error=');
  if (callback) main.innerHTML = loginProgress('Verificando tu sesión…');
  if (db) {
    db.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (user && user.id !== session?.user.id)) leave();
    });
  }
  try {
    await refresh();
    watch(sync);
  } catch {
    await fallback();
    notice('Sin conexión al catálogo compartido. Se muestran los datos iniciales, que pueden estar desactualizados.');
  }
  load();
  readUrl();
  if (callback) history.replaceState(null, '', location.pathname);
  render();
  if (params.get('vista') === 'gestion' || callback) await enter();
}

start();
