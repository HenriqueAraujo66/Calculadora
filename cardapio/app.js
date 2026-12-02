'use strict';

/* ===== Dados iniciais =====
   Preços ESTIMADOS de atacarejo (dez/2026). Atualize com os valores reais
   do Max Atacadista na aba "Preços" — os itens mostram a data da última atualização. */
const SEED_PRODUCTS = [
  // [id, nome, categoria, unidade base, tamanho da embalagem, preço]
  ['arroz', 'Arroz tipo 1', 'Mercearia', 'g', 5000, 26.90],
  ['feijao', 'Feijão carioca', 'Mercearia', 'g', 1000, 7.49],
  ['macarrao', 'Macarrão espaguete', 'Mercearia', 'g', 500, 3.99],
  ['oleo', 'Óleo de soja', 'Mercearia', 'ml', 900, 7.29],
  ['sal', 'Sal refinado', 'Mercearia', 'g', 1000, 2.49],
  ['acucar', 'Açúcar cristal', 'Mercearia', 'g', 5000, 21.90],
  ['trigo', 'Farinha de trigo', 'Mercearia', 'g', 5000, 22.90],
  ['fuba', 'Fubá', 'Mercearia', 'g', 1000, 3.99],
  ['cafe', 'Café torrado e moído', 'Mercearia', 'g', 500, 24.90],
  ['molho', 'Molho de tomate (sachê)', 'Mercearia', 'g', 300, 2.29],
  ['extrato', 'Extrato de tomate', 'Mercearia', 'g', 340, 4.49],
  ['milho', 'Milho verde (lata)', 'Mercearia', 'g', 170, 2.99],
  ['creme', 'Creme de leite', 'Mercearia', 'g', 200, 3.29],
  ['peito', 'Peito de frango', 'Carnes', 'g', 1000, 15.90],
  ['sobrecoxa', 'Coxa e sobrecoxa', 'Carnes', 'g', 1000, 10.99],
  ['moida', 'Carne moída (patinho)', 'Carnes', 'g', 1000, 36.90],
  ['acem', 'Acém em cubos', 'Carnes', 'g', 1000, 32.90],
  ['linguica', 'Linguiça toscana', 'Carnes', 'g', 1000, 18.90],
  ['tilapia', 'Filé de tilápia', 'Carnes', 'g', 1000, 44.90],
  ['ovos', 'Ovos (bandeja 30)', 'Laticínios e ovos', 'un', 30, 19.90],
  ['leite', 'Leite integral', 'Laticínios e ovos', 'ml', 1000, 4.99],
  ['mussarela', 'Queijo mussarela', 'Laticínios e ovos', 'g', 1000, 39.90],
  ['presunto', 'Presunto', 'Laticínios e ovos', 'g', 1000, 29.90],
  ['margarina', 'Margarina', 'Laticínios e ovos', 'g', 500, 6.99],
  ['pao', 'Pão francês', 'Padaria', 'g', 1000, 14.90],
  ['batata', 'Batata', 'Hortifrúti', 'g', 1000, 4.99],
  ['cebola', 'Cebola', 'Hortifrúti', 'g', 1000, 4.49],
  ['alho', 'Alho', 'Hortifrúti', 'g', 1000, 24.90],
  ['tomate', 'Tomate', 'Hortifrúti', 'g', 1000, 6.99],
  ['cenoura', 'Cenoura', 'Hortifrúti', 'g', 1000, 4.49],
  ['abobrinha', 'Abobrinha', 'Hortifrúti', 'g', 1000, 5.99],
  ['repolho', 'Repolho', 'Hortifrúti', 'g', 1000, 3.49],
  ['alface', 'Alface (pé)', 'Hortifrúti', 'un', 1, 3.49],
  ['limao', 'Limão', 'Hortifrúti', 'g', 1000, 4.99],
  ['banana', 'Banana', 'Hortifrúti', 'g', 1000, 5.49],
];

const SEED_RECIPES = [
  ['r_arroz', 'Arroz branco', 8, { arroz: 500, oleo: 20, alho: 10, cebola: 50, sal: 10 }],
  ['r_feijao', 'Feijão', 8, { feijao: 500, oleo: 20, alho: 10, cebola: 50, sal: 10 }],
  ['r_frango', 'Frango grelhado', 4, { peito: 600, alho: 10, limao: 100, oleo: 15, sal: 6 }],
  ['r_moida', 'Carne moída refogada', 4, { moida: 500, cebola: 100, tomate: 200, alho: 10, oleo: 15, sal: 5 }],
  ['r_bolonhesa', 'Macarrão à bolonhesa', 4, { macarrao: 500, moida: 400, molho: 600, cebola: 100, alho: 10, oleo: 15, sal: 5 }],
  ['r_salada', 'Salada verde', 4, { alface: 1, tomate: 300, cenoura: 150, limao: 50, oleo: 10, sal: 2 }],
  ['r_pure', 'Purê de batata', 4, { batata: 1000, leite: 200, margarina: 50, sal: 5 }],
  ['r_tilapia', 'Tilápia assada', 4, { tilapia: 700, limao: 100, alho: 10, oleo: 20, sal: 5 }],
  ['r_omelete', 'Omelete de queijo e presunto', 2, { ovos: 4, mussarela: 60, presunto: 60, oleo: 10, sal: 2 }],
  ['r_strogonoff', 'Strogonoff de frango', 4, { peito: 600, creme: 400, extrato: 170, cebola: 100, alho: 10, oleo: 15, sal: 5 }],
  ['r_sobrecoxa', 'Sobrecoxa assada com batata', 4, { sobrecoxa: 1200, batata: 600, alho: 15, oleo: 20, sal: 8 }],
  ['r_polenta', 'Polenta', 4, { fuba: 250, margarina: 20, sal: 5 }],
  ['r_picadinho', 'Picadinho de acém com legumes', 4, { acem: 600, cenoura: 200, batata: 300, cebola: 100, extrato: 100, alho: 10, oleo: 15, sal: 6 }],
  ['r_cafe', 'Café com pão e manteiga', 4, { cafe: 40, acucar: 40, pao: 300, margarina: 40, leite: 400 }],
];

const DAYS = [['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']];
const MEALS = [['cafe', 'Café da manhã'], ['almoco', 'Almoço'], ['jantar', 'Jantar']];
const CATS = ['Mercearia', 'Carnes', 'Laticínios e ovos', 'Padaria', 'Hortifrúti', 'Limpeza', 'Outros'];

function seedState() {
  const base = ['r_arroz', 'r_feijao', 'r_salada'];
  const mains = { seg: 'r_frango', ter: 'r_moida', qua: 'r_sobrecoxa', qui: 'r_strogonoff', sex: 'r_tilapia', sab: 'r_picadinho', dom: 'r_bolonhesa' };
  const menu = {};
  for (const [d] of DAYS) {
    menu[d + '-cafe'] = ['r_cafe'];
    menu[d + '-almoco'] = d === 'dom' ? ['r_bolonhesa', 'r_salada'] : [...base, mains[d]];
    menu[d + '-jantar'] = d === 'qua' ? ['r_omelete', 'r_salada'] : [];
  }
  return {
    v: 1,
    market: 'Max Atacadista – Maringá',
    people: 4,
    products: SEED_PRODUCTS.map(([id, name, cat, unit, pack, price]) => ({ id, name, cat, unit, pack, price, updated: null })),
    recipes: SEED_RECIPES.map(([id, name, servings, items]) => ({ id, name, servings, items: Object.entries(items).map(([p, q]) => ({ p, q })) })),
    menu,
    checked: {},
  };
}

/* ===== Persistência ===== */
const KEY = 'cardapio-mercado-v1';
let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || seedState(); } catch { S = seedState(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

/* ===== Utilidades ===== */
const brl = n => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n, d = 2) => (+n).toLocaleString('pt-BR', { maximumFractionDigits: d });
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function parseNum(v) {
  let s = String(v).trim().replace(/\s|R\$/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
const raw = n => (+n).toLocaleString('pt-BR', { maximumFractionDigits: 3, useGrouping: false });
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = s => s ? s.split('-').reverse().join('/') : null;
const prod = id => S.products.find(p => p.id === id);
const rec = id => S.recipes.find(r => r.id === id);

function qtyLabel(q, unit) {
  if (unit === 'g') return q >= 1000 ? num(q / 1000) + ' kg' : num(q, 0) + ' g';
  if (unit === 'ml') return q >= 1000 ? num(q / 1000) + ' L' : num(q, 0) + ' ml';
  return num(q) + ' un';
}
function perBase(p) {
  if (!p.pack) return '';
  if (p.unit === 'g') return brl(p.price / p.pack * 1000) + '/kg';
  if (p.unit === 'ml') return brl(p.price / p.pack * 1000) + '/L';
  return brl(p.price / p.pack) + '/un';
}
const itemCost = it => { const p = prod(it.p); return p && p.pack ? it.q / p.pack * p.price : 0; };
const recipeCost = r => r.items.reduce((s, it) => s + itemCost(it), 0);
const servingCost = r => recipeCost(r) / (r.servings || 1);

/* Soma o que o cardápio da semana precisa, por produto */
function weekNeeds() {
  const need = {};
  let mealCost = 0;
  for (const key in S.menu) for (const rid of S.menu[key]) {
    const r = rec(rid); if (!r) continue;
    const f = S.people / (r.servings || 1);
    for (const it of r.items) need[it.p] = (need[it.p] || 0) + it.q * f;
    mealCost += recipeCost(r) * f;
  }
  return { need, mealCost };
}
const byWeight = p => p.unit === 'g' && p.pack === 1000 && ['Carnes', 'Hortifrúti', 'Padaria'].includes(p.cat);
function shoppingList() {
  const { need, mealCost } = weekNeeds();
  const rows = Object.entries(need).map(([id, q]) => {
    const p = prod(id); if (!p) return null;
    if (byWeight(p)) { // vendido a granel: compra o peso necessário (arredondado a 100 g)
      const buy = Math.ceil(q / 100 - 1e-9) * 100;
      return { p, q, label: qtyLabel(buy, 'g') + ' ' + p.name, unitPrice: brl(p.price) + '/kg', cost: buy / p.pack * p.price };
    }
    const packs = Math.max(1, Math.ceil(q / p.pack - 1e-9));
    return { p, q, label: `${packs}× ${p.name} (${qtyLabel(p.pack, p.unit)})`, unitPrice: brl(p.price) + ' cada', cost: packs * p.price };
  }).filter(Boolean).sort((a, b) => CATS.indexOf(a.p.cat) - CATS.indexOf(b.p.cat) || a.p.name.localeCompare(b.p.name));
  return { rows, mealCost, total: rows.reduce((s, r) => s + r.cost, 0) };
}

/* ===== Telas ===== */
let tab = 'menu';
let filter = '';
const view = document.getElementById('view');

function render() {
  const { mealCost, total } = shoppingList();
  const meals = Object.values(S.menu).filter(a => a.length).length;
  document.getElementById('hdrTotal').textContent =
    `Semana: ${brl(mealCost)} em refeições · ${S.people} pessoa(s)` + (meals ? ` · ${brl(mealCost / meals / S.people)}/pessoa por refeição` : '');
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  view.innerHTML = ({ menu: viewMenu, recipes: viewRecipes, products: viewProducts, shop: viewShop })[tab]();
}

function recipeOptions() {
  return '<option value="">+ adicionar prato…</option>' +
    [...S.recipes].sort((a, b) => a.name.localeCompare(b.name))
      .map(r => `<option value="${r.id}">${esc(r.name)} — ${brl(servingCost(r))}/porção</option>`).join('');
}

function viewMenu() {
  const opts = recipeOptions();
  let h = `<div class="card row between">
    <div><h2 style="margin:0">Cardápio da semana</h2><div class="muted">Custo calculado para o nº de pessoas</div></div>
    <label class="row">Pessoas <input type="number" min="1" step="1" value="${S.people}" data-act="people"></label>
  </div>`;
  for (const [d, dn] of DAYS) {
    let dayCost = 0;
    let slots = '';
    for (const [m, mn] of MEALS) {
      const key = d + '-' + m;
      const list = S.menu[key] || [];
      const c = list.reduce((s, rid) => { const r = rec(rid); return s + (r ? servingCost(r) * S.people : 0); }, 0);
      dayCost += c;
      slots += `<div class="slot">
        <div class="row between"><h3>${mn}</h3><span class="muted price">${c ? brl(c) : ''}</span></div>
        <div>${list.map((rid, i) => { const r = rec(rid); return r ? `<span class="chip">${esc(r.name)}<button data-act="rmDish" data-k="${key}" data-i="${i}" aria-label="Remover">×</button></span>` : ''; }).join('')}</div>
        <select data-act="addDish" data-k="${key}" style="margin-top:6px;width:100%">${opts}</select>
      </div>`;
    }
    h += `<details class="card" ${d === DAYS[0][0] ? 'open' : ''}>
      <summary class="row between"><h2 style="margin:0">${dn}</h2><span class="price">${brl(dayCost)}</span></summary>
      ${slots}
    </details>`;
  }
  h += `<div class="row"><button class="btn danger small" data-act="clearMenu">Limpar cardápio</button></div>`;
  return h;
}

function viewRecipes() {
  const prodOpts = sel => [...S.products].sort((a, b) => a.name.localeCompare(b.name))
    .map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
  let h = `<div class="card row between"><div><h2 style="margin:0">Receitas</h2><div class="muted">Quantidades em g, ml ou unidades</div></div>
    <button class="btn" data-act="newRecipe">+ Nova</button></div>`;
  for (const r of [...S.recipes].sort((a, b) => a.name.localeCompare(b.name))) {
    h += `<details class="card" ${r._open ? 'open' : ''} data-rid="${r.id}">
      <summary class="row between"><div><h2 style="margin:0">${esc(r.name)}</h2>
        <div class="muted">${r.servings} porções · total ${brl(recipeCost(r))}</div></div>
        <span class="price">${brl(servingCost(r))}<span class="muted">/porção</span></span></summary>
      <div class="row" style="margin:10px 0">
        <input class="grow" value="${esc(r.name)}" data-act="rName" data-id="${r.id}" aria-label="Nome">
        <label class="row">Porções <input type="number" min="1" value="${r.servings}" data-act="rServ" data-id="${r.id}"></label>
      </div>
      ${r.items.map((it, i) => { const p = prod(it.p); return `<div class="ing">
        <select data-act="iProd" data-id="${r.id}" data-i="${i}">${prodOpts(it.p)}</select>
        <input inputmode="decimal" value="${raw(it.q)}" data-act="iQty" data-id="${r.id}" data-i="${i}" aria-label="Quantidade">
        <span class="muted">${p ? p.unit : ''}</span>
        <button class="btn danger small" data-act="iDel" data-id="${r.id}" data-i="${i}" aria-label="Remover">×</button>
      </div>`; }).join('')}
      <div class="row between" style="margin-top:10px">
        <button class="btn ghost small" data-act="iAdd" data-id="${r.id}">+ Ingrediente</button>
        <button class="btn danger small" data-act="rDel" data-id="${r.id}">Excluir receita</button>
      </div>
    </details>`;
  }
  return h;
}

function viewProducts() {
  const f = filter.toLowerCase();
  const list = S.products.filter(p => !f || p.name.toLowerCase().includes(f))
    .sort((a, b) => CATS.indexOf(a.cat) - CATS.indexOf(b.cat) || a.name.localeCompare(b.name));
  const stale = S.products.filter(p => !p.updated).length;
  let h = `<div class="card"><h2>Preços — ${esc(S.market)}</h2>
    <div class="muted">Toque no preço para atualizar com o valor da gôndola/encarte.</div></div>`;
  if (stale) h += `<div class="notice">⚠️ ${stale} produto(s) ainda com preço <b>estimado</b>. Confira no mercado e atualize — o preço passa a mostrar a data.</div>`;
  h += `<input class="search" type="search" placeholder="Buscar produto…" value="${esc(filter)}" data-act="filter">`;
  let cat = null;
  h += '<div class="card"><ul class="list">';
  for (const p of list) {
    if (p.cat !== cat) { cat = p.cat; h += `<li style="border:0;padding-bottom:0"><b class="muted">${esc(cat)}</b></li>`; }
    h += `<li><div class="grow"><details><summary><div>${esc(p.name)}</div>
        <div class="muted">${qtyLabel(p.pack, p.unit)} · ${perBase(p)} · ${p.updated ? 'atualizado ' + fmtDate(p.updated) : 'estimado'}</div></summary>
        <div class="row" style="margin-top:8px">
          <input class="grow" value="${esc(p.name)}" data-act="pName" data-id="${p.id}" aria-label="Nome">
          <select data-act="pCat" data-id="${p.id}">${CATS.map(c => `<option ${c === p.cat ? 'selected' : ''}>${c}</option>`).join('')}</select>
          <label class="row">Emb. <input inputmode="decimal" style="width:80px" value="${raw(p.pack)}" data-act="pPack" data-id="${p.id}"></label>
          <select data-act="pUnit" data-id="${p.id}">${['g', 'ml', 'un'].map(u => `<option ${u === p.unit ? 'selected' : ''}>${u}</option>`).join('')}</select>
          <button class="btn danger small" data-act="pDel" data-id="${p.id}">Excluir</button>
        </div></details></div>
      <label class="row" style="align-self:flex-start">R$ <input inputmode="decimal" style="width:84px" value="${p.price.toFixed(2).replace('.', ',')}" data-act="pPrice" data-id="${p.id}" aria-label="Preço de ${esc(p.name)}"></label>
    </li>`;
  }
  h += '</ul></div>';
  h += `<div class="card"><h3>Novo produto</h3>
    <div class="row">
      <input class="grow" id="npName" placeholder="Nome (ex.: Farinha de mandioca)">
      <select id="npCat">${CATS.map(c => `<option>${c}</option>`).join('')}</select>
      <input id="npPack" inputmode="decimal" placeholder="Embalagem" style="width:100px">
      <select id="npUnit"><option>g</option><option>ml</option><option>un</option></select>
      <input id="npPrice" inputmode="decimal" placeholder="Preço R$" style="width:100px">
      <button class="btn" data-act="pAdd">Adicionar</button>
    </div>
    <div class="muted" style="margin-top:6px">Embalagem na unidade base: 5 kg = 5000 g · 900 ml · bandeja de 30 = 30 un.</div></div>
  <div class="card"><h3>Dados</h3>
    <div class="row"><label class="row grow">Mercado <input class="grow" value="${esc(S.market)}" data-act="market"></label></div>
    <div class="row" style="margin-top:8px">
      <button class="btn ghost small" data-act="export">Exportar backup</button>
      <label class="btn ghost small">Importar backup<input type="file" accept="application/json" data-act="import" class="hidden"></label>
      <button class="btn danger small" data-act="reset">Restaurar padrão</button>
    </div></div>`;
  return h;
}

function viewShop() {
  const { rows, total, mealCost } = shoppingList();
  if (!rows.length) return `<div class="card"><h2>Lista de compras</h2><p class="muted">Monte o cardápio primeiro.</p></div>`;
  let h = `<div class="card"><h2>Lista de compras</h2>
    <div class="row between"><span>Gasto previsto no mercado</span><span class="price">${brl(total)}</span></div>
    <div class="row between muted"><span>Consumido na semana</span><span>${brl(mealCost)}</span></div>
    <div class="muted" style="margin-top:6px">A diferença é o que sobra na despensa (embalagens fechadas). Carnes, hortifrúti e pão são calculados por peso.</div>
    <div class="row" style="margin-top:10px"><button class="btn" data-act="share">Compartilhar lista</button>
      <button class="btn ghost small" data-act="uncheck">Desmarcar tudo</button></div></div>`;
  let cat = null;
  h += '<div class="card"><ul class="list">';
  for (const r of rows) {
    if (r.p.cat !== cat) { cat = r.p.cat; h += `<li style="border:0;padding-bottom:0"><b class="muted">${esc(cat)}</b></li>`; }
    const done = S.checked[r.p.id];
    h += `<li class="${done ? 'done' : ''}"><label class="row grow" style="flex-wrap:nowrap">
      <input type="checkbox" ${done ? 'checked' : ''} data-act="check" data-id="${r.p.id}">
      <div><div>${esc(r.label)}</div>
      <div class="muted">usa ${qtyLabel(r.q, r.p.unit)} · ${r.unitPrice}</div></div></label>
      <span class="price">${brl(r.cost)}</span></li>`;
  }
  return h + '</ul></div>';
}

function shareText() {
  const { rows, total } = shoppingList();
  return `🛒 Lista de compras — ${S.market}\n\n` +
    rows.map(r => `☐ ${r.label} — ${brl(r.cost)}`).join('\n') +
    `\n\nTotal previsto: ${brl(total)}`;
}

/* ===== Eventos ===== */
document.getElementById('nav').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  tab = b.dataset.tab; render(); window.scrollTo(0, 0);
});

function commit() { save(); render(); }

view.addEventListener('change', e => {
  const t = e.target, a = t.dataset.act, id = t.dataset.id, i = +t.dataset.i;
  const r = id && rec(id), p = id && prod(id);
  switch (a) {
    case 'people': S.people = Math.max(1, Math.round(parseNum(t.value)) || 1); break;
    case 'addDish': if (t.value) (S.menu[t.dataset.k] ||= []).push(t.value); break;
    case 'rName': r.name = t.value.trim() || r.name; r._open = true; break;
    case 'rServ': r.servings = Math.max(1, parseNum(t.value)); r._open = true; break;
    case 'iProd': r.items[i].p = t.value; r._open = true; break;
    case 'iQty': r.items[i].q = Math.max(0, parseNum(t.value)); r._open = true; break;
    case 'pPrice': p.price = Math.max(0, parseNum(t.value)); p.updated = today(); break;
    case 'pName': p.name = t.value.trim() || p.name; break;
    case 'pCat': p.cat = t.value; break;
    case 'pPack': p.pack = Math.max(0.001, parseNum(t.value)); break;
    case 'pUnit': p.unit = t.value; break;
    case 'market': S.market = t.value.trim() || S.market; break;
    case 'check': if (t.checked) S.checked[id] = true; else delete S.checked[id]; break;
    case 'import': return importFile(t.files[0]);
    default: return;
  }
  commit();
});

view.addEventListener('input', e => {
  if (e.target.dataset.act !== 'filter') return;
  filter = e.target.value;
  const pos = e.target.selectionStart;
  render();
  const s = view.querySelector('[data-act=filter]'); s.focus(); s.setSelectionRange(pos, pos);
});

view.addEventListener('click', e => {
  const t = e.target.closest('button[data-act]'); if (!t) return;
  const a = t.dataset.act, id = t.dataset.id, i = +t.dataset.i;
  const r = id && rec(id);
  switch (a) {
    case 'rmDish': S.menu[t.dataset.k].splice(i, 1); break;
    case 'clearMenu': if (!confirm('Limpar todos os pratos da semana?')) return; S.menu = {}; break;
    case 'newRecipe': {
      const name = prompt('Nome da receita:'); if (!name) return;
      S.recipes.push({ id: uid('r_'), name: name.trim(), servings: 4, items: [{ p: S.products[0].id, q: 100 }], _open: true });
      break;
    }
    case 'iAdd': r.items.push({ p: S.products[0].id, q: 100 }); r._open = true; break;
    case 'iDel': r.items.splice(i, 1); r._open = true; break;
    case 'rDel':
      if (!confirm(`Excluir "${r.name}"?`)) return;
      S.recipes = S.recipes.filter(x => x.id !== id);
      for (const k in S.menu) S.menu[k] = S.menu[k].filter(x => x !== id);
      break;
    case 'pDel': {
      const used = S.recipes.filter(x => x.items.some(it => it.p === id)).map(x => x.name);
      if (used.length) { alert('Usado em: ' + used.join(', ') + '. Remova das receitas primeiro.'); return; }
      if (!confirm('Excluir produto?')) return;
      S.products = S.products.filter(x => x.id !== id);
      break;
    }
    case 'pAdd': {
      const name = document.getElementById('npName').value.trim();
      const pack = parseNum(document.getElementById('npPack').value);
      if (!name || !pack) { alert('Informe nome e tamanho da embalagem.'); return; }
      S.products.push({ id: uid('p_'), name, cat: document.getElementById('npCat').value,
        unit: document.getElementById('npUnit').value, pack,
        price: parseNum(document.getElementById('npPrice').value), updated: today() });
      break;
    }
    case 'share': {
      const text = shareText();
      if (navigator.share) navigator.share({ text }).catch(() => {});
      else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      return;
    }
    case 'uncheck': S.checked = {}; break;
    case 'export': {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      const aEl = document.createElement('a');
      aEl.href = URL.createObjectURL(blob); aEl.download = `cardapio-backup-${today()}.json`; aEl.click();
      return;
    }
    case 'reset': if (!confirm('Apagar tudo e voltar aos dados de exemplo?')) return; S = seedState(); break;
    default: return;
  }
  commit();
});

// Mantém aberta a receita que está sendo editada; fecha o resto ao trocar de aba
view.addEventListener('toggle', e => {
  const d = e.target; if (d.dataset && d.dataset.rid) { const r = rec(d.dataset.rid); if (r) r._open = d.open; }
}, true);

function importFile(file) {
  if (!file) return;
  file.text().then(txt => {
    const data = JSON.parse(txt);
    if (!Array.isArray(data.products) || !Array.isArray(data.recipes)) throw new Error();
    S = data; commit(); alert('Backup importado!');
  }).catch(() => alert('Arquivo inválido.'));
}

render();
