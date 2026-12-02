'use strict';
/* global EQUIP, FOOD_GROUPS, DISH_STYLES, SEED_PRODUCTS, SEED_RECIPES */

const MEALS = { cafe: 'Café da manhã', almoco: 'Almoço', jantar: 'Jantar' };
const ROLES = { cafe: 'Café da manhã', base: 'Arroz e feijão', principal: 'Prato principal', guarnicao: 'Acompanhamento', unico: 'Prato completo', leve: 'Jantar leve' };
const CATS = ['Hortifrúti', 'Carnes', 'Laticínios e ovos', 'Padaria', 'Mercearia', 'Limpeza', 'Outros'];
const WEEKDAYS_FULL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/* ===================== Estado ===================== */
const KEY = 'cardapio-mercado-v2';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

function seedState() {
  const st = {
    v: 2,
    market: 'Max Atacadista – Maringá',
    products: SEED_PRODUCTS.map(([id, name, cat, unit, pack, price, tags, uname]) =>
      ({ id, name, cat, unit, pack, price, tags: tags || [], uname: uname || '', updated: null })),
    recipes: SEED_RECIPES.map(r => ({ ...r, kinds: r.kinds || [], items: r.items.map(([p, q, opt]) => ({ p, q, opt: !!opt })) })),
    prefs: null,
    plan: null,
    checked: {},
  };
  // Aproveita os preços que a pessoa já tinha atualizado na versão anterior
  try {
    const old = JSON.parse(localStorage.getItem('cardapio-mercado-v1'));
    if (old && old.products) for (const op of old.products) {
      const p = st.products.find(x => x.id === op.id);
      if (p && op.updated) { p.price = op.price; p.updated = op.updated; }
    }
    if (old && old.market) st.market = old.market;
  } catch {}
  return st;
}

let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seedState(); } catch { S = seedState(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

function defaultPrefs() {
  return { people: 4, period: 'semana', start: nextMonday(), meals: ['almoco', 'jantar'], dinner: 'leve', base: 'sempre',
    equip: ['fogao', 'pressao', 'micro', 'liquidificador'], likes: [], dislikes: [] };
}
function nextMonday() {
  const d = new Date(today() + 'T12:00'); const add = (8 - d.getDay()) % 7; d.setDate(d.getDate() + add);
  return d.toISOString().slice(0, 10);
}

const ui = {
  tab: 'menu', week: 0, shopWeek: 0,
  wizard: S.prefs ? null : { step: 0, d: defaultPrefs() },
  sheet: null,          // { id, slot?, idx?, people }
  edit: null,           // rascunho da receita em edição
  dialog: null,         // aviso/confirmação na tela
  recipeFilter: 'todas', onlyCompatible: true, recipeSearch: '', priceSearch: '', ingSearch: '',
};

/* ===================== Utilidades ===================== */
const brl = n => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n, d = 2) => (+n).toLocaleString('pt-BR', { maximumFractionDigits: d });
const raw = n => (+n).toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => JSON.parse(JSON.stringify(o));
function parseNum(v) {
  let s = String(v).trim().replace(/\s|R\$/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
const fmtDate = s => s ? s.split('-').reverse().join('/') : '';
const dayDate = (start, i) => { const d = new Date(start + 'T12:00'); d.setDate(d.getDate() + i); return d; };
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const ddmm = d => String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0');
const prod = id => S.products.find(p => p.id === id);
const rec = id => S.recipes.find(r => r.id === id);
const sortName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const roundNice = q => q > 50 ? Math.round(q / 5) * 5 : Math.round(q);
function qtyLabel(q, unit, uname) {
  if (unit === 'g') return q >= 1000 ? num(q / 1000) + ' kg' : num(roundNice(q), 0) + ' g';
  if (unit === 'ml') return q >= 1000 ? num(q / 1000) + ' L' : num(roundNice(q), 0) + ' ml';
  const n = Math.round(q * 2) / 2 || 0.5;
  const name = uname || 'un';
  return num(n, 1) + ' ' + (n > 1 && uname ? name + 's' : name);
}
function perBase(p) {
  if (!p.pack) return '';
  if (p.unit === 'g') return brl(p.price / p.pack * 1000) + '/kg';
  if (p.unit === 'ml') return brl(p.price / p.pack * 1000) + '/L';
  return brl(p.price / p.pack) + '/' + (p.uname || 'un');
}
const byWeight = p => p.unit === 'g' && p.pack === 1000 && ['Carnes', 'Hortifrúti', 'Padaria'].includes(p.cat);

/* ===================== Regras de preferência ===================== */
const prefs = () => S.prefs || defaultPrefs();
const isDisliked = (p, pr = prefs()) => !!p && (pr.dislikes.includes(p.id) || p.tags.some(t => pr.dislikes.includes(t)));

/* Motivo para a receita NÃO servir para a família ('' = serve) */
function blockReason(r, pr = prefs()) {
  for (const g of r.equip || []) if (!g.some(e => pr.equip.includes(e)))
    return 'Precisa de ' + g.map(e => EQUIP[e].name.toLowerCase()).join(' ou ');
  for (const it of r.items) {
    const p = prod(it.p);
    if (!it.opt && isDisliked(p, pr)) return 'Leva ' + p.name.toLowerCase() + ' (vocês não comem)';
  }
  return '';
}
/* Ingredientes que realmente entram (tira os opcionais que a família não come) */
const effItems = (r, pr = prefs()) => r.items.filter(it => prod(it.p) && !(it.opt && isDisliked(prod(it.p), pr)));
const itemCost = it => { const p = prod(it.p); return p && p.pack ? it.q / p.pack * p.price : 0; };
const recipeCost = r => effItems(r).reduce((s, it) => s + itemCost(it), 0);
const servingCost = r => recipeCost(r) / (r.serv || 1);
function recipeTags(r, pr) {
  const t = new Set(r.kinds || []);
  for (const it of effItems(r, pr)) prod(it.p).tags.forEach(x => t.add(x));
  return t;
}

/* ===================== Gerador de cardápio ===================== */
function generatePlan(pr) {
  const days = pr.period === 'mes' ? 28 : 7;
  const pools = {};
  for (const role of Object.keys(ROLES)) pools[role] = S.recipes.filter(r => r.roles.includes(role) && !blockReason(r, pr));
  const recent = { cafe: [], main: [], guarnicao: [], leve: [] };
  const warnings = new Set();

  function pick(role, bucket, gap) {
    const pool = pools[role];
    if (!pool.length) { warnings.add(role); return null; }
    const rc = recent[bucket];
    const avoid = new Set(rc.slice(-Math.min(gap, pool.length - 1)));
    const cand = pool.filter(r => !avoid.has(r.id));
    const list = cand.length ? cand : pool;
    // receitas com o que a família gosta pesam mais no sorteio
    const w = list.map(r => { let s = 0; recipeTags(r, pr).forEach(t => { if (pr.likes.includes(t)) s++; }); return 1 + 3 * Math.min(s, 2); });
    let x = Math.random() * w.reduce((a, b) => a + b, 0);
    let chosen = list[list.length - 1];
    for (let i = 0; i < list.length; i++) { x -= w[i]; if (x <= 0) { chosen = list[i]; break; } }
    rc.push(chosen.id);
    return chosen.id;
  }
  const add = (arr, r, role) => { if (r) arr.push({ r, role }); };

  function fullMeal(dow, allowUnico) {
    const out = [];
    const unicoDay = allowUnico && pools.unico.length && (dow === 0 || dow === 3 || !pools.principal.length);
    if (unicoDay) { add(out, pick('unico', 'main', 6), 'unico'); return out; }
    if (pr.base !== 'nao') { const a = pools.base.find(r => r.id === 'r_arroz'); if (a) add(out, a.id, 'base'); }
    if (pr.base === 'sempre') { const f = pools.base.find(r => r.id === 'r_feijao'); if (f) add(out, f.id, 'base'); }
    add(out, pick('principal', 'main', 5), 'principal');
    add(out, pick('guarnicao', 'guarnicao', 2), 'guarnicao');
    if (pr.base === 'nao') add(out, pick('guarnicao', 'guarnicao', 2), 'guarnicao');
    return out;
  }

  const slots = {};
  for (let i = 0; i < days; i++) {
    const dow = dayDate(pr.start, i).getDay();
    if (pr.meals.includes('cafe')) { const c = []; add(c, pick('cafe', 'cafe', 2), 'cafe'); slots[i + '-cafe'] = c; }
    let lunch = [];
    if (pr.meals.includes('almoco')) { lunch = fullMeal(dow, true); slots[i + '-almoco'] = lunch; }
    if (pr.meals.includes('jantar')) {
      let j;
      if (pr.dinner === 'sobras' && lunch.length) j = lunch.map(x => ({ ...x, left: true }));
      else if (pr.dinner === 'leve' && pools.leve.length) { j = []; add(j, pick('leve', 'leve', 4), 'leve'); }
      else j = fullMeal(dow, !pr.meals.includes('almoco'));
      slots[i + '-jantar'] = j;
    }
  }
  return { start: pr.start, days, slots, warnings: [...warnings], created: today() };
}

function swapDish(slotKey, idx) {
  const item = S.plan.slots[slotKey][idx];
  const used = new Set(Object.values(S.plan.slots).flat().filter(x => x.role === item.role).map(x => x.r));
  const inSlot = new Set(S.plan.slots[slotKey].map(x => x.r));
  const pool = S.recipes.filter(r => r.roles.includes(item.role) && !blockReason(r) && !inSlot.has(r.id));
  if (!pool.length) { say('Não tem outra receita desse tipo que combine com vocês. Cadastre mais na aba Receitas!'); return false; }
  const fresh = pool.filter(r => !used.has(r.id));
  const list = fresh.length ? fresh : pool;
  item.r = list[Math.floor(Math.random() * list.length)].id;
  syncLeftovers(slotKey);
  return true;
}
/* Se o jantar é "sobras do almoço", ele acompanha o almoço */
function syncLeftovers(slotKey) {
  const [d, m] = slotKey.split('-');
  if (m === 'almoco' && S.prefs.dinner === 'sobras' && S.plan.slots[d + '-jantar'])
    S.plan.slots[d + '-jantar'] = S.plan.slots[slotKey].map(x => ({ ...x, left: true }));
}

/* ===================== Custos e lista de compras ===================== */
function rangeDays(week) {
  const days = S.plan ? S.plan.days : 0;
  return week === 'all' ? [0, days] : [week * 7, Math.min(days, week * 7 + 7)];
}
const slotCost = list => list.reduce((s, x) => { const r = rec(x.r); return s + (r ? servingCost(r) * S.prefs.people : 0); }, 0);
function periodCost(week) {
  if (!S.plan) return { cost: 0, meals: 0 };
  const [a, b] = rangeDays(week); let cost = 0, meals = 0;
  for (const k in S.plan.slots) { const d = +k.split('-')[0]; if (d >= a && d < b && S.plan.slots[k].length) { cost += slotCost(S.plan.slots[k]); meals++; } }
  return { cost, meals };
}
function shoppingList(week) {
  const need = {};
  if (S.plan) {
    const [a, b] = rangeDays(week);
    for (const k in S.plan.slots) {
      const d = +k.split('-')[0]; if (d < a || d >= b) continue;
      for (const x of S.plan.slots[k]) {
        const r = rec(x.r); if (!r) continue;
        const f = S.prefs.people / (r.serv || 1);
        for (const it of effItems(r)) need[it.p] = (need[it.p] || 0) + it.q * f;
      }
    }
  }
  const rows = Object.entries(need).map(([id, q]) => {
    const p = prod(id);
    if (byWeight(p)) { // vendido a granel: compra o peso necessário (arredondado a 100 g)
      const buy = Math.ceil(q / 100 - 1e-9) * 100;
      return { p, q, label: qtyLabel(buy, 'g') + ' de ' + p.name.toLowerCase(), unitPrice: brl(p.price) + '/kg', cost: buy / p.pack * p.price };
    }
    const packs = Math.max(1, Math.ceil(q / p.pack - 1e-9));
    const pk = p.unit === 'un' && p.pack === 1 ? '' : ` (${qtyLabel(p.pack, p.unit, p.uname)})`;
    return { p, q, label: `${packs}× ${p.name}${pk}`, unitPrice: brl(p.price) + ' cada', cost: packs * p.price };
  }).sort((a, b) => CATS.indexOf(a.p.cat) - CATS.indexOf(b.p.cat) || sortName(a.p, b.p));
  return { rows, total: rows.reduce((s, r) => s + r.cost, 0) };
}

/* ===================== Assistente (perguntas) ===================== */
const STEPS = [
  { id: 'welcome' },
  { id: 'people' },
  { id: 'period' },
  { id: 'meals', valid: d => d.meals.length > 0, msg: 'Escolha pelo menos uma refeição.' },
  { id: 'base', show: d => d.meals.includes('almoco') || (d.meals.includes('jantar') && d.dinner === 'completo') },
  { id: 'equip', valid: d => d.equip.length > 0, msg: 'Marque pelo menos um equipamento.' },
  { id: 'likes' },
  { id: 'dislikes' },
  { id: 'summary' },
];
const visibleSteps = d => STEPS.filter(s => !s.show || s.show(d));
const groupNames = list => list.length ? list.map(x => (FOOD_GROUPS[x] || DISH_STYLES[x] || {}).name || (prod(x) || {}).name).filter(Boolean).join(', ') : 'nada em especial';

function opt(act, val, on, icon, title, sub, extra = '') {
  return `<button class="opt ${on ? 'on' : ''} ${extra}" data-act="${act}" data-v="${val}" aria-pressed="${on}"><span class="opt-ico">${icon}</span>
    <span class="opt-txt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="opt-check">${on ? '✓' : ''}</span></button>`;
}
function chipToggle(act, val, on, icon, name, cls = '') {
  return `<button class="tchip ${on ? 'on ' + cls : ''}" data-act="${act}" data-v="${val}" aria-pressed="${on}">${icon} ${esc(name)}</button>`;
}

function viewWizard() {
  const w = ui.wizard, d = w.d, steps = visibleSteps(d);
  const step = steps[w.step];
  const n = steps.length - 1;
  let body = '';
  switch (step.id) {
    case 'welcome':
      body = `<div class="hero">🍽️</div><h2 class="q">Vamos montar o cardápio da sua casa</h2>
        <p class="lead">Vou fazer algumas perguntas rápidas: quantas pessoas, o que vocês gostam, o que não comem e o que tem na cozinha.</p>
        <p class="lead">Depois eu monto o cardápio, mostro as receitas com o passo a passo e faço a lista de compras com os preços do <b>${esc(S.market)}</b>.</p>`;
      break;
    case 'people':
      body = `<h2 class="q">Quantas pessoas vão comer?</h2><p class="lead">Contando todo mundo da casa. As receitas e a lista de compras são calculadas para essa quantidade.</p>
        <div class="stepper"><button data-act="w-people" data-v="-1" aria-label="Menos">−</button><output>${d.people}</output><button data-act="w-people" data-v="1" aria-label="Mais">+</button></div>
        <p class="center muted">${d.people === 1 ? 'pessoa' : 'pessoas'}</p>`;
      break;
    case 'period':
      body = `<h2 class="q">Para quanto tempo é o cardápio?</h2>
        ${opt('w-period', 'semana', d.period === 'semana', '📅', 'Uma semana', '7 dias de cardápio')}
        ${opt('w-period', 'mes', d.period === 'mes', '🗓️', 'Um mês', '4 semanas — com lista de compras separada por semana')}
        <label class="field">Começa em <input type="date" value="${d.start}" data-act="w-start"></label>`;
      break;
    case 'meals':
      body = `<h2 class="q">Quais refeições você quer planejar?</h2><p class="lead">Pode marcar mais de uma.</p>
        ${opt('w-meal', 'cafe', d.meals.includes('cafe'), '☕', 'Café da manhã')}
        ${opt('w-meal', 'almoco', d.meals.includes('almoco'), '🍛', 'Almoço')}
        ${opt('w-meal', 'jantar', d.meals.includes('jantar'), '🌙', 'Jantar')}
        ${d.meals.includes('jantar') ? `<h3 class="q2">E o jantar, como costuma ser?</h3>
          ${opt('w-dinner', 'leve', d.dinner === 'leve', '🥪', 'Mais leve', 'Lanches, sopas, omelete, tapioca')}
          ${opt('w-dinner', 'completo', d.dinner === 'completo', '🍽️', 'Comida completa', 'Igual ao almoço, com outro prato')}
          ${d.meals.includes('almoco') ? opt('w-dinner', 'sobras', d.dinner === 'sobras', '♻️', 'Sobras do almoço', 'Faz comida a mais no almoço e janta o mesmo') : ''}` : ''}`;
      break;
    case 'base':
      body = `<h2 class="q">E o arroz com feijão?</h2>
        ${opt('w-base', 'sempre', d.base === 'sempre', '🍚', 'Arroz e feijão todo dia', 'Mais o prato principal e um acompanhamento')}
        ${opt('w-base', 'arroz', d.base === 'arroz', '🍙', 'Só arroz', 'Sem feijão no dia a dia')}
        ${opt('w-base', 'nao', d.base === 'nao', '🥗', 'Não precisa', 'Prato principal com dois acompanhamentos')}
        <p class="muted">Quarta e domingo entra um prato completo, tipo macarrão, feijoada ou galinhada.</p>`;
      break;
    case 'equip':
      body = `<h2 class="q">O que vocês têm na cozinha?</h2><p class="lead">Não vou sugerir receita que precisa de algo que você não tem.</p>
        <div class="grid2">${Object.entries(EQUIP).map(([k, e]) => opt('w-equip', k, d.equip.includes(k), e.icon, e.name, '', 'compact')).join('')}</div>`;
      break;
    case 'likes':
      body = `<h2 class="q">O que vocês mais gostam de comer?</h2><p class="lead">Esses pratos vão aparecer com mais frequência. Pode pular se quiser.</p>
        <h3 class="q2">Carnes e ingredientes</h3>
        <div class="chips">${Object.entries(FOOD_GROUPS).filter(([k]) => !d.dislikes.includes(k)).map(([k, g]) => chipToggle('w-like', k, d.likes.includes(k), g.icon, g.name, 'like')).join('')}</div>
        <h3 class="q2">Tipos de prato</h3>
        <div class="chips">${Object.entries(DISH_STYLES).map(([k, g]) => chipToggle('w-like', k, d.likes.includes(k), g.icon, g.name, 'like')).join('')}</div>`;
      break;
    case 'dislikes': {
      const q = norm(ui.ingSearch.trim());
      const found = q ? S.products.filter(p => norm(p.name).includes(q) && !d.dislikes.includes(p.id)).slice(0, 8) : [];
      const picked = d.dislikes.filter(x => prod(x));
      body = `<h2 class="q">Tem alguma coisa que vocês <u>não</u> comem?</h2><p class="lead">Por alergia, restrição ou porque não gostam mesmo.</p>
        <div class="chips">${Object.entries(FOOD_GROUPS).map(([k, g]) => chipToggle('w-dislike', k, d.dislikes.includes(k), g.icon, g.name, 'no')).join('')}</div>
        <h3 class="q2">Algum ingrediente específico?</h3>
        <input type="search" class="search" placeholder="Ex.: cebola, chuchu, camarão…" value="${esc(ui.ingSearch)}" data-act="w-ingsearch" data-f="ingsearch">
        <div class="chips">${found.map(p => `<button class="tchip" data-act="w-dislike" data-v="${p.id}">＋ ${esc(p.name)}</button>`).join('')}
          ${q && !found.length ? '<span class="muted">Nenhum ingrediente com esse nome.</span>' : ''}</div>
        ${picked.length ? `<div class="chips">${picked.map(id => chipToggle('w-dislike', id, true, '🚫', prod(id).name, 'no')).join('')}</div>` : ''}
        <p class="muted">Se for só um tempero ou detalhe (cebola, cheiro-verde, bacon na farofa…), eu tiro da receita em vez de cortar o prato inteiro.</p>`;
      break;
    }
    case 'summary': {
      const ok = S.recipes.filter(r => !blockReason(r, d));
      const roleCount = role => ok.filter(r => r.roles.includes(role)).length;
      const need = [];
      if (d.meals.includes('cafe')) need.push('cafe');
      if (d.meals.includes('almoco') || d.dinner === 'completo') need.push('principal', 'guarnicao');
      if (d.meals.includes('jantar') && d.dinner === 'leve') need.push('leve');
      const few = need.filter(r => roleCount(r) < 3);
      const line = (label, val, stepId) => `<li><div><small class="muted">${label}</small><div>${val}</div></div><button class="link" data-act="w-goto" data-v="${stepId}">alterar</button></li>`;
      body = `<h2 class="q">Tudo certo?</h2>
        <ul class="sum">
          ${line('Pessoas', d.people, 'people')}
          ${line('Período', (d.period === 'mes' ? '1 mês (4 semanas)' : '1 semana') + ', começando ' + fmtDate(d.start), 'period')}
          ${line('Refeições', d.meals.map(m => MEALS[m]).join(', ') + (d.meals.includes('jantar') ? ` · jantar ${{ leve: 'leve', completo: 'completo', sobras: 'com sobras do almoço' }[d.dinner]}` : ''), 'meals')}
          ${steps.some(s => s.id === 'base') ? line('Arroz e feijão', { sempre: 'Todo dia', arroz: 'Só arroz', nao: 'Não precisa' }[d.base], 'base') : ''}
          ${line('Equipamentos', d.equip.map(e => EQUIP[e].icon + ' ' + EQUIP[e].name).join(', '), 'equip')}
          ${line('Gostam de', groupNames(d.likes), 'likes')}
          ${line('Não comem', groupNames(d.dislikes), 'dislikes')}
        </ul>
        <div class="okbox">✅ <b>${ok.length}</b> de ${S.recipes.length} receitas combinam com vocês.</div>
        ${few.length ? `<div class="notice">⚠️ Poucas opções de ${few.map(r => ROLES[r].toLowerCase()).join(' e ')} com essas respostas — alguns pratos vão repetir. Dá pra cadastrar receitas suas depois.</div>` : ''}`;
      break;
    }
  }
  const pct = Math.round(w.step / n * 100);
  const nextLabel = step.id === 'welcome' ? 'Começar' : step.id === 'summary' ? '✨ Montar meu cardápio' : 'Continuar';
  return `<div class="wiz">
    ${w.step > 0 ? `<div class="progress"><div style="width:${pct}%"></div></div><div class="muted small">Passo ${w.step} de ${n}</div>` : ''}
    <div class="wiz-body">${body}</div>
    <div class="wiz-nav">
      ${w.step > 0 ? '<button class="btn ghost" data-act="w-back">Voltar</button>' : (S.prefs ? '<button class="btn ghost" data-act="w-cancel">Cancelar</button>' : '<span></span>')}
      <button class="btn big" data-act="w-next">${nextLabel}</button>
    </div></div>`;
}

function wizardAct(a, v, el) {
  const w = ui.wizard, d = w.d;
  const toggle = (arr, x) => { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); else arr.push(x); };
  switch (a) {
    case 'w-people': d.people = Math.min(30, Math.max(1, d.people + +v)); break;
    case 'w-period': d.period = v; break;
    case 'w-start': d.start = el.value || d.start; break;
    case 'w-meal': toggle(d.meals, v); if (d.dinner === 'sobras' && !d.meals.includes('almoco')) d.dinner = 'leve'; break;
    case 'w-dinner': d.dinner = v; break;
    case 'w-base': d.base = v; break;
    case 'w-equip': toggle(d.equip, v); break;
    case 'w-like': toggle(d.likes, v); break;
    case 'w-dislike': toggle(d.dislikes, v); d.likes = d.likes.filter(x => !d.dislikes.includes(x)); if (prod(v)) ui.ingSearch = ''; break;
    case 'w-ingsearch': ui.ingSearch = el.value; break;
    case 'w-goto': w.step = Math.max(0, visibleSteps(d).findIndex(s => s.id === v)); window.scrollTo(0, 0); break;
    case 'w-back': w.step = Math.max(0, w.step - 1); window.scrollTo(0, 0); break;
    case 'w-cancel': ui.wizard = null; break;
    case 'w-next': {
      const steps = visibleSteps(d), step = steps[w.step];
      if (step.valid && !step.valid(d)) { say(step.msg); return; }
      if (step.id === 'summary') {
        S.prefs = clone(d); S.plan = generatePlan(S.prefs); S.checked = {};
        ui.wizard = null; ui.tab = 'menu'; ui.week = 0; ui.shopWeek = 0; save();
      } else w.step++;
      window.scrollTo(0, 0);
      break;
    }
  }
  render();
}

/* ===================== Tela: Cardápio ===================== */
const ROLE_ICON = { base: '🍚', principal: '🍗', guarnicao: '🥗', unico: '🍲', leve: '🥪', cafe: '☕' };
function dishChip(x, slotKey, idx) {
  const r = rec(x.r); if (!r) return '';
  return `<button class="dish ${x.left ? 'left' : ''}" data-act="open" data-id="${r.id}" data-slot="${slotKey}" data-i="${idx}">
    <span>${ROLE_ICON[x.role] || '🍽️'}</span><span class="dish-name">${esc(r.name)}</span>${x.left ? '<small>sobra</small>' : ''}<span class="chev">›</span></button>`;
}
function viewMenu() {
  if (!S.plan) return `<div class="card center"><p>Nenhum cardápio ainda.</p><button class="btn" data-act="wizard">Montar cardápio</button></div>`;
  const P = S.plan, pr = S.prefs;
  const weeks = Math.ceil(P.days / 7);
  if (ui.week >= weeks) ui.week = 0;
  const { cost, meals } = periodCost('all');
  const wk = periodCost(ui.week);
  const recOpts = [...S.recipes].filter(r => !blockReason(r)).sort(sortName)
    .map(r => `<option value="${r.id}">${esc(r.name)} — ${brl(servingCost(r))}/porção</option>`).join('');
  let h = `<div class="card hero-card">
    <div class="muted small">${weeks > 1 ? 'Cardápio do mês' : 'Cardápio da semana'} · ${pr.people} ${pr.people > 1 ? 'pessoas' : 'pessoa'}</div>
    <div class="big-price">${brl(cost)}</div>
    <div class="muted small">≈ ${brl(meals ? cost / meals / pr.people : 0)} por pessoa, por refeição (custo dos ingredientes usados)</div>
    <div class="row" style="margin-top:12px">
      <button class="btn small" data-act="regen">🔄 Gerar outro</button>
      <button class="btn ghost small" data-act="wizard">✏️ Mudar respostas</button>
    </div></div>`;
  if (P.warnings && P.warnings.length) h += `<div class="notice">⚠️ Não achei receitas de ${P.warnings.map(r => ROLES[r].toLowerCase()).join(', ')} que combinem com as respostas. Cadastre uma na aba Receitas ou ajuste as respostas.</div>`;
  if (weeks > 1) h += `<div class="seg">${Array.from({ length: weeks }, (_, i) => `<button class="${i === ui.week ? 'on' : ''}" data-act="week" data-v="${i}">Sem. ${i + 1}</button>`).join('')}</div>
    <div class="muted small" style="margin:-4px 0 10px">Semana ${ui.week + 1}: ${brl(wk.cost)}</div>`;
  const [a, b] = rangeDays(ui.week);
  const t = today();
  for (let i = a; i < b; i++) {
    const date = dayDate(P.start, i), iso = isoOf(date);
    let dayCost = 0, inner = '';
    for (const m of Object.keys(MEALS)) {
      const key = i + '-' + m; if (!P.slots[key]) continue;
      const list = P.slots[key]; const c = slotCost(list); dayCost += c;
      inner += `<div class="meal"><div class="row between"><h3>${MEALS[m]}</h3><span class="muted small">${c ? brl(c) : ''}</span></div>
        <div class="dishes">${list.map((x, idx) => dishChip(x, key, idx)).join('') || '<span class="muted small">Nada planejado</span>'}</div>
        <select class="add" data-act="addDish" data-k="${key}" aria-label="Adicionar prato"><option value="">＋ adicionar prato</option>${recOpts}</select></div>`;
    }
    h += `<section class="card day ${iso === t ? 'today' : ''}">
      <div class="row between day-h"><h2>${WEEKDAYS_FULL[date.getDay()]} <span class="muted">${ddmm(date)}</span>${iso === t ? ' <span class="badge">hoje</span>' : ''}</h2><span class="price">${brl(dayCost)}</span></div>
      ${inner}</section>`;
  }
  h += `<p class="muted small center">Toque num prato para ver a receita, trocar ou tirar do cardápio.</p>`;
  return h;
}

/* ===================== Tela: Receitas ===================== */
function equipText(r) {
  if (!r.equip || !r.equip.length) return 'Não precisa de equipamento';
  return r.equip.map(g => g.map(e => EQUIP[e].icon + ' ' + EQUIP[e].name).join(' ou ')).join(' + ');
}
function viewRecipes() {
  const f = ui.recipeFilter, q = norm(ui.recipeSearch.trim());
  const filters = { todas: 'Todas', cafe: '☕ Café', principal: '🍗 Principais', guarnicao: '🥗 Acompanhamentos', unico: '🍲 Completos', leve: '🥪 Jantar leve' };
  let list = S.recipes.filter(r => (f === 'todas' || r.roles.includes(f)) && (!q || norm(r.name).includes(q)));
  if (ui.onlyCompatible) list = list.filter(r => !blockReason(r));
  list.sort(sortName);
  let h = `<div class="row between" style="margin-bottom:10px"><h2 style="margin:0">Receitas</h2><button class="btn small" data-act="newRecipe">＋ Nova receita</button></div>
    <input type="search" class="search" placeholder="Buscar receita…" value="${esc(ui.recipeSearch)}" data-act="rsearch" data-f="rsearch">
    <div class="chips scroll">${Object.entries(filters).map(([k, v]) => `<button class="tchip ${k === f ? 'on like' : ''}" data-act="rfilter" data-v="${k}">${v}</button>`).join('')}</div>
    <label class="row small muted" style="margin:6px 0 12px"><input type="checkbox" data-act="onlyCompat" ${ui.onlyCompatible ? 'checked' : ''}> Mostrar só as que combinam com vocês</label>`;
  if (!list.length) h += '<div class="card muted center">Nenhuma receita encontrada.</div>';
  for (const r of list) {
    const why = blockReason(r);
    h += `<button class="card rcard ${why ? 'blocked' : ''}" data-act="open" data-id="${r.id}">
      <div class="row between nowrap"><b>${esc(r.name)}</b><span class="price">${brl(servingCost(r))}<small class="muted">/porção</small></span></div>
      <div class="muted small">⏱ ${r.time} min · ${r.roles.map(x => ROLES[x]).join(', ')}</div>
      <div class="muted small">${equipText(r)}</div>
      ${why ? `<div class="warn small">🚫 ${esc(why)}</div>` : ''}</button>`;
  }
  return h;
}

/* ===================== Folha da receita (detalhe / edição) ===================== */
function viewSheet() {
  if (ui.edit) return viewEditor();
  const s = ui.sheet; const r = rec(s.id); if (!r) return '';
  const why = blockReason(r);
  const f = s.people / (r.serv || 1);
  const ingr = r.items.map(it => {
    const p = prod(it.p); if (!p) return '';
    const out = it.opt && isDisliked(p);
    return `<li class="${out ? 'out' : ''}"><span>${esc(p.name)}${it.opt && !out ? ' <small class="muted">(opcional)</small>' : ''}${out ? ' <small class="warn">— vocês não comem, fica de fora</small>' : ''}</span>
      <b>${qtyLabel(it.q * f, p.unit, p.uname)}</b></li>`;
  }).join('');
  const fromSlot = s.slot != null && S.plan && S.plan.slots[s.slot];
  const isLeft = fromSlot && S.plan.slots[s.slot][s.idx] && S.plan.slots[s.slot][s.idx].left;
  return `<div class="sheet-head"><h2>${esc(r.name)}</h2><button class="x" data-act="close" aria-label="Fechar">✕</button></div>
    <div class="meta"><span>⏱ ${r.time} min</span><span>🍽 rende ${r.serv} porções</span><span>💰 ${brl(servingCost(r))}/porção</span></div>
    <div class="muted small" style="margin:8px 0 12px">${equipText(r)}</div>
    ${why ? `<div class="notice">🚫 ${esc(why)}</div>` : ''}
    ${isLeft ? '<div class="okbox">♻️ Este é o jantar com a sobra do almoço — a receita já conta a quantidade dobrada na lista de compras.</div>' : ''}
    <div class="row between"><h3>Ingredientes</h3>
      <div class="mini-stepper"><button data-act="sPeople" data-v="-1" aria-label="Menos">−</button><span>${s.people} ${s.people > 1 ? 'pessoas' : 'pessoa'}</span><button data-act="sPeople" data-v="1" aria-label="Mais">+</button></div></div>
    <ul class="ingr">${ingr}</ul>
    <div class="muted small right">Custo para ${s.people} ${s.people > 1 ? 'pessoas' : 'pessoa'}: <b>${brl(recipeCost(r) * f)}</b></div>
    <h3 style="margin-top:18px">Modo de preparo</h3>
    <ol class="steps">${(r.steps || []).map(t => `<li>${esc(t)}</li>`).join('') || '<li class="muted">Sem passo a passo cadastrado. Toque em Editar para adicionar.</li>'}</ol>
    <div class="sheet-actions">
      ${fromSlot && !isLeft ? `<button class="btn" data-act="swap">🔄 Trocar este prato</button><button class="btn danger" data-act="rmDish">Tirar do cardápio</button>` : ''}
      <button class="btn ghost" data-act="editRecipe">✏️ Editar receita</button>
    </div>`;
}

function viewEditor() {
  const e = ui.edit;
  const prodOpts = sel => [...S.products].sort(sortName).map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} (${p.unit})</option>`).join('');
  return `<div class="sheet-head"><h2>${e._new ? 'Nova receita' : 'Editar receita'}</h2><button class="x" data-act="cancelEdit" aria-label="Fechar">✕</button></div>
    <label class="field">Nome <input value="${esc(e.name)}" data-act="eName" data-f="eName" placeholder="Ex.: Frango xadrez"></label>
    <div class="row">
      <label class="field grow">Rende (porções) <input inputmode="numeric" value="${e.serv}" data-act="eServ"></label>
      <label class="field grow">Tempo (min) <input inputmode="numeric" value="${e.time}" data-act="eTime"></label>
    </div>
    <h3>Serve como</h3>
    <div class="chips">${Object.entries(ROLES).map(([k, v]) => `<button class="tchip ${e.roles.includes(k) ? 'on like' : ''}" data-act="eRole" data-v="${k}">${v}</button>`).join('')}</div>
    <h3>Ingredientes <small class="muted">(para ${e.serv} porções, em g, ml ou un)</small></h3>
    ${e.items.map((it, i) => `<div class="ing">
      <select data-act="eProd" data-i="${i}" aria-label="Ingrediente">${prodOpts(it.p)}</select>
      <input inputmode="decimal" value="${raw(it.q)}" data-act="eQty" data-i="${i}" aria-label="Quantidade">
      <label class="small nowrap"><input type="checkbox" ${it.opt ? 'checked' : ''} data-act="eOpt" data-i="${i}"> opc.</label>
      <button class="btn danger small" data-act="eDelItem" data-i="${i}" aria-label="Remover">✕</button></div>`).join('')}
    <button class="btn ghost small" data-act="eAddItem">＋ Ingrediente</button>
    <p class="muted small">"opc." = opcional: sai da receita se a família não come (ex.: cebola, cheiro-verde). Ingrediente que não está na lista? Cadastre na aba Preços.</p>
    <h3>Precisa de</h3>
    <div class="chips">${(e.equip || []).map((g, i) => `<span class="tchip on like">${g.map(x => EQUIP[x].icon + ' ' + EQUIP[x].name).join(' ou ')} <button class="xs" data-act="eDelEquip" data-i="${i}" aria-label="Remover">✕</button></span>`).join('') || '<span class="muted small">Nenhum equipamento</span>'}</div>
    <select data-act="eAddEquip" style="margin-top:6px" aria-label="Adicionar equipamento"><option value="">＋ adicionar equipamento</option>${Object.entries(EQUIP).map(([k, x]) => `<option value="${k}">${x.icon} ${x.name}</option>`).join('')}</select>
    <h3>Modo de preparo <small class="muted">(um passo por linha)</small></h3>
    <textarea rows="8" data-act="eSteps" data-f="eSteps">${esc((e.steps || []).join('\n'))}</textarea>
    <div class="sheet-actions">
      <button class="btn" data-act="saveEdit">Salvar</button>
      <button class="btn ghost" data-act="cancelEdit">Cancelar</button>
      ${e._new ? '' : '<button class="btn danger" data-act="delRecipe">Excluir receita</button>'}
    </div>`;
}

/* ===================== Tela: Compras ===================== */
const shopWeekNow = () => (S.plan && Math.ceil(S.plan.days / 7) > 1 ? ui.shopWeek : 0);
function viewShop() {
  if (!S.plan) return `<div class="card muted">Monte o cardápio primeiro.</div>`;
  const weeks = Math.ceil(S.plan.days / 7);
  const w = shopWeekNow();
  const { rows, total } = shoppingList(w);
  const used = periodCost(w).cost;
  const ck = id => S.checked[w + ':' + id];
  const done = rows.filter(r => ck(r.p.id)).length;
  let h = weeks > 1 ? `<div class="seg">${Array.from({ length: weeks }, (_, i) => `<button class="${i === w ? 'on' : ''}" data-act="shopWeek" data-v="${i}">Sem. ${i + 1}</button>`).join('')}
    <button class="${w === 'all' ? 'on' : ''}" data-act="shopWeek" data-v="all">Mês</button></div>` : '';
  h += `<div class="card hero-card"><div class="muted small">Gasto previsto no ${esc(S.market)}</div>
    <div class="big-price">${brl(total)}</div>
    <div class="muted small">Vocês vão consumir ${brl(used)} — o resto fica na despensa (embalagens fechadas). Carnes, hortifrúti e pão estão calculados por peso.</div>
    <div class="row" style="margin-top:12px"><button class="btn small" data-act="share">📲 Mandar no WhatsApp</button>
      ${done ? `<button class="btn ghost small" data-act="uncheck">Desmarcar (${done}/${rows.length})</button>` : ''}</div></div>`;
  let cat = null;
  h += '<div class="card"><ul class="list">';
  for (const r of rows) {
    if (r.p.cat !== cat) { cat = r.p.cat; h += `<li class="cat">${esc(cat)}</li>`; }
    h += `<li class="${ck(r.p.id) ? 'done' : ''}"><label class="row grow nowrap">
      <input type="checkbox" ${ck(r.p.id) ? 'checked' : ''} data-act="check" data-id="${r.p.id}">
      <div><div>${esc(r.label)}</div><div class="muted small">usa ${qtyLabel(r.q, r.p.unit, r.p.uname)} · ${r.unitPrice}${r.p.updated ? '' : ' (estimado)'}</div></div></label>
      <span class="price">${brl(r.cost)}</span></li>`;
  }
  return h + '</ul></div>';
}
function shareText() {
  const weeks = Math.ceil(S.plan.days / 7), w = shopWeekNow();
  const { rows, total } = shoppingList(w);
  let cat = null; const lines = [];
  for (const r of rows) { if (r.p.cat !== cat) { cat = r.p.cat; lines.push('\n*' + cat + '*'); } lines.push(`☐ ${r.label} — ${brl(r.cost)}`); }
  return `🛒 *Lista de compras — ${S.market}*${weeks > 1 ? (w === 'all' ? ' (mês)' : ` (semana ${w + 1})`) : ''}\n` + lines.join('\n') + `\n\n*Total previsto: ${brl(total)}*`;
}

/* ===================== Tela: Preços ===================== */
function viewPrices() {
  const q = norm(ui.priceSearch.trim());
  const list = S.products.filter(p => !q || norm(p.name).includes(q)).sort((a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || sortName(a, b));
  const stale = S.products.filter(p => !p.updated).length;
  let h = `<h2>Preços — ${esc(S.market)}</h2><p class="muted small">Toque no preço e digite o valor da gôndola ou do encarte. Toque no nome para editar o produto.</p>`;
  if (stale) h += `<div class="notice">⚠️ ${stale} produto(s) ainda estão com preço <b>estimado</b>. Atualize para o custo ficar certinho.</div>`;
  h += `<input class="search" type="search" placeholder="Buscar produto…" value="${esc(ui.priceSearch)}" data-act="psearch" data-f="psearch"><div class="card"><ul class="list">`;
  let cat = null;
  for (const p of list) {
    if (p.cat !== cat) { cat = p.cat; h += `<li class="cat">${esc(cat)}</li>`; }
    h += `<li><details class="grow"><summary><div>${esc(p.name)}</div>
        <div class="muted small">${qtyLabel(p.pack, p.unit, p.uname)} · ${perBase(p)} · ${p.updated ? 'atualizado ' + fmtDate(p.updated) : '<span class="warn">estimado</span>'}</div></summary>
        <div class="row" style="margin-top:8px">
          <input class="grow" value="${esc(p.name)}" data-act="pName" data-id="${p.id}" aria-label="Nome">
          <select data-act="pCat" data-id="${p.id}" aria-label="Seção">${CATS.map(c => `<option ${c === p.cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <label class="row small">Embalagem <input inputmode="decimal" style="width:80px" value="${raw(p.pack)}" data-act="pPack" data-id="${p.id}"></label>
          <select data-act="pUnit" data-id="${p.id}" aria-label="Unidade">${['g', 'ml', 'un'].map(u => `<option ${u === p.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>
          <button class="btn danger small" data-act="pDel" data-id="${p.id}">Excluir</button>
        </div></details>
      <label class="row nowrap price-in">R$ <input inputmode="decimal" value="${p.price.toFixed(2).replace('.', ',')}" data-act="pPrice" data-id="${p.id}" aria-label="Preço de ${esc(p.name)}"></label></li>`;
  }
  h += `</ul></div><div class="card"><h3>Novo produto</h3>
    <div class="row">
      <input class="grow" id="npName" placeholder="Nome (ex.: Requeijão light)">
      <select id="npCat" aria-label="Seção">${CATS.map(c => `<option>${c}</option>`).join('')}</select>
      <input id="npPack" inputmode="decimal" placeholder="Embalagem" style="width:100px">
      <select id="npUnit" aria-label="Unidade"><option>g</option><option>ml</option><option>un</option></select>
      <input id="npPrice" inputmode="decimal" placeholder="Preço R$" style="width:100px">
      <button class="btn" data-act="pAdd">Adicionar</button>
    </div>
    <p class="muted small">Embalagem na unidade base: 5 kg = 5000 g · 900 ml · bandeja de 30 ovos = 30 un.</p></div>`;
  return h;
}

/* ===================== Tela: Perfil ===================== */
function viewProfile() {
  const d = S.prefs;
  return `<h2>Sua casa</h2>
    <div class="card"><ul class="sum">
      <li><div><small class="muted">Pessoas</small><div>${d.people}</div></div></li>
      <li><div><small class="muted">Período</small><div>${d.period === 'mes' ? '1 mês' : '1 semana'}</div></div></li>
      <li><div><small class="muted">Refeições</small><div>${d.meals.map(m => MEALS[m]).join(', ')}</div></div></li>
      <li><div><small class="muted">Equipamentos</small><div>${d.equip.map(e => EQUIP[e].icon + ' ' + EQUIP[e].name).join(', ')}</div></div></li>
      <li><div><small class="muted">Gostam de</small><div>${groupNames(d.likes)}</div></div></li>
      <li><div><small class="muted">Não comem</small><div>${groupNames(d.dislikes)}</div></div></li>
    </ul><button class="btn" data-act="wizard" style="margin-top:10px">✏️ Mudar respostas</button></div>
    <div class="card"><h3>Mercado</h3><input class="search" value="${esc(S.market)}" data-act="market" aria-label="Nome do mercado"></div>
    <div class="card"><h3>Backup</h3><p class="muted small">Os dados ficam salvos só neste celular. Exporte um backup para não perder ou para passar a outro aparelho.</p>
      <div class="row">
        <button class="btn ghost small" data-act="export">Exportar backup</button>
        <label class="btn ghost small">Importar backup<input type="file" accept="application/json" data-act="import" class="hidden"></label>
        <button class="btn danger small" data-act="reset">Apagar tudo</button>
      </div></div>`;
}

/* ===================== Avisos e confirmações (dentro do app) ===================== */
function say(msg) { ui.dialog = { msg }; render(); }
function ask(msg, okLabel, fn, danger) { ui.dialog = { msg, okLabel, fn, danger }; render(); }
function viewDialog() {
  const d = ui.dialog;
  return `<div class="dlg-bg" data-act="dlgClose"></div><div class="dlg" role="alertdialog" aria-modal="true">
    ${d.title ? `<h2>${esc(d.title)}</h2>` : ''}<p>${esc(d.msg).replace(/\n/g, '<br>')}</p>
    ${d.text != null ? `<textarea id="dlgText" rows="8" readonly>${esc(d.text)}</textarea>` : ''}
    <div class="dlg-actions">
      ${d.text != null ? '<button class="btn" data-act="dlgCopy">📋 Copiar</button>' : ''}
      ${d.link ? `<a class="btn" href="${esc(d.link[0])}" target="_blank" rel="noopener">${d.link[1]}</a>` : ''}
      ${d.download ? `<a class="btn ghost" href="${d.download[0]}" download="${esc(d.download[1])}">Baixar arquivo</a>` : ''}
      ${d.fn ? `<button class="btn ghost" data-act="dlgClose">Cancelar</button><button class="btn ${d.danger ? 'danger' : ''}" data-act="dlgOk">${esc(d.okLabel)}</button>`
        : `<button class="btn ${d.text != null || d.link ? 'ghost' : ''}" data-act="dlgClose">${d.text != null || d.link ? 'Fechar' : 'Entendi'}</button>`}
    </div></div>`;
}

/* ===================== Render ===================== */
const $ = s => document.querySelector(s);
function render() {
  const a = document.activeElement, fk = a && a.dataset && a.dataset.f;
  let sel = null; try { sel = fk ? [a.selectionStart, a.selectionEnd] : null; } catch {}

  const inWiz = !!ui.wizard;
  document.body.classList.toggle('wizard-mode', inWiz);
  if (inWiz) { $('#view').innerHTML = viewWizard(); $('#hdrSub').textContent = ''; }
  else {
    if (!S.prefs) { ui.wizard = { step: 0, d: defaultPrefs() }; return render(); }
    document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
    $('#view').innerHTML = ({ menu: viewMenu, recipes: viewRecipes, shop: viewShop, prices: viewPrices, profile: viewProfile })[ui.tab]();
    $('#hdrSub').textContent = `${S.prefs.people} ${S.prefs.people > 1 ? 'pessoas' : 'pessoa'} · ${S.market}`;
  }
  const sh = $('#sheet');
  const open = !!(ui.sheet || ui.edit);
  if (open) {
    const wasOpen = sh.classList.contains('open');
    const scroll = wasOpen && sh.querySelector('.sheet') ? sh.querySelector('.sheet').scrollTop : 0;
    sh.innerHTML = `<div class="sheet-bg" data-act="${ui.edit ? 'cancelEdit' : 'close'}"></div><div class="sheet" role="dialog" aria-modal="true">${viewSheet()}</div>`;
    sh.querySelector('.sheet').scrollTop = scroll;
  } else sh.innerHTML = '';
  sh.classList.toggle('open', open);
  document.body.classList.toggle('noscroll', open);

  const dl = $('#dialog');
  dl.innerHTML = ui.dialog ? viewDialog() : '';
  dl.classList.toggle('open', !!ui.dialog);

  if (fk) { const el = document.querySelector(`[data-f="${fk}"]`); if (el) { el.focus(); try { if (sel) el.setSelectionRange(sel[0], sel[1]); } catch {} } }
}
function commit() { save(); render(); }

/* ===================== Eventos ===================== */
$('#nav').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  ui.tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});

document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t || ['SELECT', 'INPUT', 'TEXTAREA'].includes(t.tagName)) return;
  const a = t.dataset.act, v = t.dataset.v, id = t.dataset.id, i = +t.dataset.i;
  if (a === 'dlgClose') { ui.dialog = null; return render(); }
  if (a === 'dlgOk') { const fn = ui.dialog.fn; ui.dialog = null; fn(); return commit(); }
  if (a === 'dlgCopy') {
    const ta = $('#dlgText'), txt = ta.value;
    const done = () => { t.textContent = '✅ Copiado'; };
    const pick = () => { ta.focus(); ta.select(); t.textContent = 'Texto selecionado — copie'; };
    try { navigator.clipboard.writeText(txt).then(done, pick); } catch { pick(); }
    return;
  }
  if (ui.dialog) return;
  if (a.startsWith('w-')) return wizardAct(a, v, t);
  const E = ui.edit;
  switch (a) {
    case 'wizard': {
      const d = clone(S.prefs || defaultPrefs());
      if (d.start < today()) d.start = nextMonday();
      ui.wizard = { step: 1, d }; ui.sheet = null; window.scrollTo(0, 0); return render();
    }
    case 'regen':
      return ask('Gerar um cardápio novo? O atual será substituído.', '🔄 Gerar outro', () => { S.plan = generatePlan(S.prefs); S.checked = {}; });
    case 'week': ui.week = +v; return render();
    case 'shopWeek': ui.shopWeek = v === 'all' ? 'all' : +v; return render();
    case 'open': ui.sheet = { id, slot: t.dataset.slot ?? null, idx: t.dataset.slot != null ? i : null, people: S.prefs ? S.prefs.people : 4 }; return render();
    case 'close': ui.sheet = null; return render();
    case 'sPeople': ui.sheet.people = Math.max(1, ui.sheet.people + +v); return render();
    case 'swap': if (swapDish(ui.sheet.slot, ui.sheet.idx)) ui.sheet.id = S.plan.slots[ui.sheet.slot][ui.sheet.idx].r; break;
    case 'rmDish': S.plan.slots[ui.sheet.slot].splice(ui.sheet.idx, 1); syncLeftovers(ui.sheet.slot); ui.sheet = null; break;
    case 'editRecipe': ui.edit = clone(rec(ui.sheet.id)); return render();
    case 'newRecipe': ui.edit = { _new: true, id: uid('r_'), name: '', roles: ['principal'], kinds: [], serv: 4, time: 30, equip: [['fogao']], items: [{ p: 'sal', q: 5, opt: false }], steps: [] }; return render();
    case 'cancelEdit': ui.edit = null; return render();
    case 'eRole': { const k = E.roles.indexOf(v); if (k >= 0) E.roles.splice(k, 1); else E.roles.push(v); return render(); }
    case 'eAddItem': E.items.push({ p: S.products[0].id, q: 100, opt: false }); return render();
    case 'eDelItem': E.items.splice(i, 1); return render();
    case 'eDelEquip': E.equip.splice(i, 1); return render();
    case 'saveEdit': {
      if (!E.name.trim()) { say('Dê um nome para a receita.'); return; }
      if (!E.roles.length) { say('Marque para que a receita serve (ex.: prato principal).'); return; }
      if (!E.items.length) { say('Adicione pelo menos um ingrediente.'); return; }
      const isNew = E._new; delete E._new;
      E.name = E.name.trim();
      if (isNew) S.recipes.push(E); else S.recipes[S.recipes.findIndex(r => r.id === E.id)] = E;
      ui.sheet = { ...(ui.sheet || {}), id: E.id, people: ui.sheet ? ui.sheet.people : (S.prefs ? S.prefs.people : 4) };
      ui.edit = null;
      break;
    }
    case 'delRecipe':
      return ask(`Excluir a receita "${E.name}"?`, 'Excluir', () => {
        S.recipes = S.recipes.filter(r => r.id !== E.id);
        if (S.plan) for (const k in S.plan.slots) S.plan.slots[k] = S.plan.slots[k].filter(x => x.r !== E.id);
        ui.edit = null; ui.sheet = null;
      }, true);
    case 'rfilter': ui.recipeFilter = v; return render();
    case 'pDel': {
      const used = S.recipes.filter(r => r.items.some(it => it.p === id)).map(r => r.name);
      if (used.length) { say('Esse produto é usado em: ' + used.join(', ') + '.\nTire das receitas primeiro.'); return; }
      return ask('Excluir este produto da lista de preços?', 'Excluir', () => { S.products = S.products.filter(p => p.id !== id); }, true);
    }
    case 'pAdd': {
      const name = $('#npName').value.trim(), pack = parseNum($('#npPack').value);
      if (!name || !pack) { say('Informe o nome e o tamanho da embalagem.'); return; }
      S.products.push({ id: uid('p_'), name, cat: $('#npCat').value, unit: $('#npUnit').value, pack, price: parseNum($('#npPrice').value), tags: [], uname: '', updated: today() });
      break;
    }
    case 'share': {
      const text = shareText();
      const fallback = () => { ui.dialog = { title: 'Lista de compras', msg: 'Copie a lista ou abra direto no WhatsApp.', text, link: ['https://wa.me/?text=' + encodeURIComponent(text), '📲 Abrir no WhatsApp'] }; render(); };
      if (navigator.share) navigator.share({ text }).catch(err => { if (!err || err.name !== 'AbortError') fallback(); });
      else fallback();
      return;
    }
    case 'uncheck': { const w = shopWeekNow(); for (const k in S.checked) if (k.startsWith(w + ':')) delete S.checked[k]; break; }
    case 'export': {
      const text = JSON.stringify(S);
      ui.dialog = { title: 'Backup', msg: 'Copie este texto e guarde (por exemplo, mande para você mesmo no WhatsApp). Para restaurar, use "Importar backup" e cole o texto.', text,
        download: [URL.createObjectURL(new Blob([text], { type: 'application/json' })), `cardapio-backup-${today()}.json`] };
      return render();
    }
    case 'reset':
      return ask('Apagar tudo (respostas, cardápio, preços e receitas) e começar do zero?', 'Apagar tudo', () => {
        try { localStorage.removeItem('cardapio-mercado-v1'); } catch {}
        S = seedState(); ui.wizard = { step: 0, d: defaultPrefs() }; ui.tab = 'menu';
      }, true);
    default: return;
  }
  commit();
});

document.addEventListener('change', e => {
  const t = e.target, a = t.dataset.act; if (!a) return;
  const id = t.dataset.id, i = +t.dataset.i, p = id && prod(id), E = ui.edit;
  if (a === 'w-start') return wizardAct(a, null, t);
  switch (a) {
    case 'addDish': if (t.value) { const r = rec(t.value); S.plan.slots[t.dataset.k].push({ r: r.id, role: r.roles[0] }); syncLeftovers(t.dataset.k); } break;
    case 'onlyCompat': ui.onlyCompatible = t.checked; return render();
    case 'check': { const w = shopWeekNow(); if (t.checked) S.checked[w + ':' + id] = true; else delete S.checked[w + ':' + id]; break; }
    case 'pPrice': p.price = Math.max(0, parseNum(t.value)); p.updated = today(); break;
    case 'pName': p.name = t.value.trim() || p.name; break;
    case 'pCat': p.cat = t.value; break;
    case 'pPack': p.pack = Math.max(0.001, parseNum(t.value)); break;
    case 'pUnit': p.unit = t.value; break;
    case 'market': S.market = t.value.trim() || S.market; break;
    case 'import': {
      const file = t.files[0]; if (!file) return;
      file.text().then(txt => {
        const data = JSON.parse(txt);
        if (data.v !== 2 || !Array.isArray(data.products) || !Array.isArray(data.recipes)) throw new Error();
        S = data; ui.wizard = S.prefs ? null : { step: 0, d: defaultPrefs() }; commit(); say('Backup importado! ✅');
      }).catch(() => say('Arquivo de backup inválido.'));
      return;
    }
    // editor de receita
    case 'eServ': E.serv = Math.max(1, Math.round(parseNum(t.value)) || 1); return render();
    case 'eTime': E.time = Math.max(1, Math.round(parseNum(t.value)) || 1); return;
    case 'eProd': E.items[i].p = t.value; return render();
    case 'eQty': E.items[i].q = Math.max(0, parseNum(t.value)); return;
    case 'eOpt': E.items[i].opt = t.checked; return;
    case 'eAddEquip': if (t.value && !E.equip.some(g => g.length === 1 && g[0] === t.value)) E.equip.push([t.value]); return render();
    default: return;
  }
  commit();
});

document.addEventListener('input', e => {
  const t = e.target, a = t.dataset.act;
  if (a === 'w-ingsearch') return wizardAct(a, null, t);
  if (a === 'rsearch') { ui.recipeSearch = t.value; return render(); }
  if (a === 'psearch') { ui.priceSearch = t.value; return render(); }
  if (a === 'eName') { ui.edit.name = t.value; return; }
  if (a === 'eSteps') { ui.edit.steps = t.value.split('\n').map(s => s.trim()).filter(Boolean); }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.dialog) { ui.dialog = null; return render(); }
  if (e.key === 'Escape' && (ui.sheet || ui.edit)) { if (ui.edit) ui.edit = null; else ui.sheet = null; render(); }
});

render();
