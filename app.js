{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const UNIT = {KGM:'за кг', GRM:'за 100 г', NMP:'за шт', PCE:'за шт'};
const TABS = ['Новинки','Акции','Раки','Крабы','Икра','Креветки','Хвосты креветок','Охлажденная рыба','Слабосолёная рыба','Стейки рыбы','Филе рыбы','Копченая продукция','Вяленая продукция','Полуфабрикаты'];
const BIG = ['Раки','Икра'];
const PAGE = 8;
const WA_PHONE = '79372253578'; // номер WhatsApp магазина, на который уходят заказы

/* Варка раков: стоимость ведёрка (из описания товара в Тильде).
   «Крупные» — раки 60/100 и 100+. Больше 7 кг — по 200 ₽ за каждые начатые 7 кг. */
const BUCKET = (kg, big) => kg <= 1 ? (big ? 100 : 50) : kg <= 2 ? (big ? 150 : 100) : kg <= 3 ? 150 : kg <= 7 ? 200 : Math.ceil(kg / 7) * 200;
const isBig = t => /60\/100|100\+/.test(t);
const STEP = u => u === 'KGM' ? 0.5 : 1;
const fmtQ = (q, u) => u === 'KGM' ? `${String(q).replace('.', ',')} кг` : u === 'GRM' ? `${q * 100} г` : `${q} шт`;
const modLabel = n => n.replace(/\s*\d+\s*руб\.?$/i, '');
const lineSum = x => x.p * x.q + (x.md || 0) + (x.bk || 0);
const bucketOf = x => x.boil ? BUCKET(x.q, x.big) : 0;
// безопасный вывод описания из Тильды: разрешены только простые теги
const rich = s => esc(s).replace(/&lt;br\s*\/?&gt;/gi, '<br>').replace(/&lt;(\/?)(strong|b|em|i|p|ul|ol|li)&gt;/gi, '<$1$2>').replace(/&lt;\/?[a-z][^&]*?&gt;/gi, '');

/* ---------- прелоадер ---------- */
const pre = $('#pre'), bar = $('#preBar'), pct = $('#prePct');
document.body.classList.add('is-loading');
let shown = 0, target = 10;
const t0 = performance.now();
const tick = () => {
  shown += (target - shown) * 0.18;
  const v = Math.min(100, Math.round(shown));
  bar.style.width = v + '%'; pct.textContent = v + '%';
  if (v >= 100) return finish();
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
function finish(){
  const wait = Math.max(0, 900 - (performance.now() - t0));
  setTimeout(() => { pre.classList.add('done'); document.body.classList.remove('is-loading'); }, wait);
}
const heroImgs = [...document.querySelectorAll('.slide:first-child img, .logo img')];
let loaded = 0;
const bump = () => { loaded++; target = Math.max(target, 15 + 75 * loaded / heroImgs.length); };
heroImgs.forEach(i => i.complete ? bump() : (i.addEventListener('load', bump, {once:true}), i.addEventListener('error', bump, {once:true})));
window.addEventListener('load', () => target = 100);
setTimeout(() => target = 100, 4000); // страховка: не держим посетителя дольше 4 секунд

/* ---------- шапка ---------- */
const hdr = $('#hdr');
const toTop = $('#toTop'), toTopBar = $('#toTopBar');
const onScroll = () => {
  hdr.classList.toggle('scrolled', scrollY > 40);
  // кнопка «наверх»: появляется после первого экрана, кольцо показывает, сколько страницы пройдено
  const max = document.documentElement.scrollHeight - innerHeight;
  const pr = max > 0 ? Math.min(1, scrollY / max) : 0;
  toTopBar.style.strokeDashoffset = 100 - pr * 100;
  toTop.classList.toggle('show', scrollY > innerHeight * .6);
};
toTop.addEventListener('click', () => scrollTo({top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}));
addEventListener('resize', onScroll, {passive:true});
addEventListener('scroll', onScroll, {passive:true}); onScroll();
const mega = $('#megamenu'), catBtn = $('#catBtn');
catBtn.addEventListener('click', () => { mega.hidden = !mega.hidden; catBtn.setAttribute('aria-expanded', !mega.hidden); });
document.addEventListener('click', e => { if (!mega.hidden && !e.target.closest('#megamenu,#catBtn')) { mega.hidden = true; catBtn.setAttribute('aria-expanded', false); } });

/* ---------- данные ---------- */
let P = [], C = [], EXTRA = [], filter = 'Новинки', query = '', limit = PAGE;
const findP = id => P.find(x => x.id === id) || EXTRA.find(x => x.id === id);
const count = c => P.filter(p => p.c.includes(c)).length;

Promise.all([fetch('data/categories.json').then(r => r.json()), fetch('data/products.json').then(r => r.json())])
  .then(([cats, prods]) => {
    C = cats; P = prods.filter(p => p.p > 0);
    renderCats(); renderTabs(); renderGrid(); renderNY(); routeProduct();
  })
  .catch(() => { $('#grid').innerHTML = '<div class="grid-empty">Не удалось загрузить товары. Обновите страницу.</div>'; });

function renderCats(){
  const sorted = [...C].sort((a, b) => BIG.includes(b.n) - BIG.includes(a.n));
  $('#cats').innerHTML = sorted.map(c => `
    <button class="cat${BIG.includes(c.n) ? ' big' : ''}" data-goto="${esc(c.n)}">
      <img src="${esc(c.img)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${esc(c.src)}'">
      <span>${esc(c.n)}${count(c.n) ? `<small>${count(c.n)}</small>` : ''}</span>
    </button>`).join('');
  $('#megaList').innerHTML = ['Новинки','Акции', ...C.map(c => c.n)].map(n =>
    `<button data-goto="${esc(n)}">${esc(n)}<small>${count(n) || ''}</small></button>`).join('');
}

function renderTabs(){
  const list = TABS.filter(t => count(t));
  if (!list.includes(filter) && !query) list.unshift(filter);
  $('#tabs').innerHTML = list.map(t =>
    `<button class="tab" role="tab" aria-selected="${!query && t === filter}" data-tab="${esc(t)}">${esc(t)}<small>${count(t) || ''}</small></button>`).join('');
}

function items(){
  if (query) { const q = query.toLowerCase(); return P.filter(p => p.t.toLowerCase().includes(q) || p.c.some(c => c.toLowerCase().includes(q))); }
  return P.filter(p => p.c.includes(filter));
}

function card(p){
  const v = p.v && p.v.length ? p.v : null;
  const price = v ? v[0].p : p.p;
  const isNew = p.c.includes('Новинки'), isSale = p.c.includes('Акции') || p.old;
  const img = p.thumb || p.img;
  return `<article class="p" data-id="${esc(p.id)}">
    <div class="p-img" data-open>
      ${img ? `<img src="${esc(img)}" alt="${esc(p.t)}" loading="lazy" onerror="this.onerror=null;this.src='${esc(p.img || 'img/logo.webp')}'">` : '<img class="noimg" src="img/logo.webp" alt="">'}
      ${isSale ? '<span class="badge">Акция</span>' : isNew ? '<span class="badge new">Новинка</span>' : ''}
      <button class="fav${isFav(p.id) ? ' on' : ''}" data-fav aria-label="В избранное" aria-pressed="${isFav(p.id)}"><svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z"/></svg></button>
    </div>
    <div class="p-body">
      <h3><a href="#product-${esc(p.id)}" data-open>${esc(p.t)}</a></h3>
      ${p.d ? `<p class="p-desc">${esc(p.d)}</p>` : ''}
      ${v ? `<div class="vars">${v.map((x, i) => `<button aria-pressed="${i === 0}" data-vi="${i}">${esc(x.n)}</button>`).join('')}</div>` : ''}
      <div class="p-foot">
        <div class="price">${p.old ? `<s>${rub(p.old)}</s>` : ''}<b data-price>${rub(price)}</b><small>${UNIT[p.u] || 'за шт'}</small></div>
        <button class="add" aria-label="${p.m ? 'Выбрать варку' : 'В корзину'}: ${esc(p.t)}">+</button>
      </div>
    </div>
  </article>`;
}

function renderGrid(){
  const list = items();
  $('#showTitle').textContent = query ? `Поиск: «${query}»` : filter;
  $('#showCount').textContent = list.length ? `${list.length} ${plural(list.length, 'товар', 'товара', 'товаров')}` : '';
  $('#grid').innerHTML = list.slice(0, limit).map(card).join('');
  $('#empty').hidden = list.length > 0;
  $('#moreBtn').hidden = list.length <= limit;
}
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };

function go(cat){
  filter = cat; query = ''; limit = PAGE; $('#q').value = '';
  mega.hidden = true; catBtn.setAttribute('aria-expanded', false);
  renderTabs(); renderGrid();
  $('#showcase').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
}

document.addEventListener('click', e => {
  const g = e.target.closest('[data-goto]'); if (g) return go(g.dataset.goto);
  const t = e.target.closest('[data-tab]');
  if (t) { if (t.tagName === 'A') e.preventDefault(); return go(t.dataset.tab); }
});
$('#moreBtn').addEventListener('click', () => { limit += PAGE * 2; renderGrid(); });

let qt;
$('#q').addEventListener('input', e => {
  clearTimeout(qt);
  qt = setTimeout(() => {
    query = e.target.value.trim(); limit = PAGE;
    renderTabs(); renderGrid();
    if (query && $('#showcase').getBoundingClientRect().top > innerHeight) $('#showcase').scrollIntoView();
  }, 220);
});

/* карточка: выбор фасовки и добавление */
function cardClick(e){
  const el = e.target.closest('.p'); if (!el) return;
  const p = findP(el.dataset.id);
  if (e.target.closest('[data-open]') && !e.target.closest('[data-fav]')) { e.preventDefault(); return openProduct(p); }
  if (e.target.closest('.add') && p.m) return openProduct(p);
  if (e.target.closest('[data-fav]')) return toggleFav(p, e.target.closest('[data-fav]'));
  const vb = e.target.closest('[data-vi]');
  if (vb) {
    el.querySelectorAll('[data-vi]').forEach(b => b.setAttribute('aria-pressed', b === vb));
    el.querySelector('[data-price]').textContent = rub(p.v[vb.dataset.vi].p);
    return;
  }
  const add = e.target.closest('.add');
  if (add) {
    const sel = el.querySelector('[data-vi][aria-pressed=true]');
    const v = sel ? p.v[sel.dataset.vi] : null;
    addToCart(p, v);
    add.classList.add('ok'); add.textContent = '✓';
    setTimeout(() => { add.classList.remove('ok'); add.textContent = '+'; }, 1100);
  }
}
$('#grid').addEventListener('click', cardClick);

/* ---------- корзина ---------- */
let cart = [];
try { cart = JSON.parse(localStorage.getItem('rakovar-cart') || '[]'); } catch (_) {}
const save = () => { try { localStorage.setItem('rakovar-cart', JSON.stringify(cart)); } catch (_) {} };
function addToCart(p, v, o = {}){
  const mod = o.mod || null, q = o.q || 1;
  const key = p.id + (v ? '|' + v.n : '') + (mod ? '|' + mod.n : '');
  const row = cart.find(x => x.key === key);
  const boil = !!(mod && /варк/i.test(o.group || '') && !/жив/i.test(mod.n));
  if (row) row.q += q;
  else cart.push({key, id: p.id, t: p.t, v: v ? v.n : '', p: v ? v.p : p.p, u: UNIT[p.u] || 'за шт', uc: p.u, step: STEP(p.u), img: p.thumb || p.img, q,
    m: mod ? (o.group ? o.group + ': ' : '') + modLabel(mod.n) : '', md: mod ? mod.d : 0, boil, big: isBig(p.t)});
  cart.forEach(x => x.bk = bucketOf(x));
  save(); renderCart(); toast(`«${p.t}» в корзине`);
  $('#cartBtn').classList.remove('bump'); void $('#cartBtn').offsetWidth; $('#cartBtn').classList.add('bump');
}
function renderCart(){
  cart.forEach(x => { x.bk = bucketOf(x); x.step = x.step || 1; });
  const n = cart.length;
  $('#cartCount').hidden = !n; $('#cartCount').textContent = n;
  $('#cartList').innerHTML = cart.length ? cart.map((x, i) => `
    <div class="ci">
      <img src="${esc(x.img || 'img/logo.webp')}" alt="">
      <div><b>${esc(x.t)}</b><small>${esc(x.v ? x.v + ' · ' : '')}${rub(x.p)} ${esc(x.u)}</small>
        ${x.m ? `<small class="ci-mod">${esc(x.m)}${x.md ? ` <b>+${rub(x.md)}</b>` : ''}</small>` : ''}
        ${x.bk ? `<small class="ci-mod">Ведёрко для варки <b>+${rub(x.bk)}</b></small>` : ''}</div>
      <div class="qty"><button data-d="-1" data-i="${i}" aria-label="Меньше">−</button><span>${esc(fmtQ(x.q, x.uc))}</span><button data-d="1" data-i="${i}" aria-label="Больше">+</button></div>
    </div>`).join('') : '<div class="drawer-empty">Корзина пока пустая.<br>Загляните в «Новинки» или «Акции».</div>';
  $('#cartSum').textContent = rub(cart.reduce((s, x) => s + lineSum(x), 0));
  $('#checkout').disabled = !cart.length;
  if (!cart.length) showForm?.(false);
}
$('#cartList').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  const x = cart[b.dataset.i]; x.q = Math.round((x.q + b.dataset.d * (x.step || 1)) * 10) / 10;
  if (x.q <= 0) cart.splice(b.dataset.i, 1);
  save(); renderCart();
});
const drawer = $('#drawer');
const panel = drawer.querySelector('.drawer-panel');
const showForm = on => { panel.classList.toggle('form-mode', on); $('#order').hidden = !on; $('.drawer-head h3').textContent = on ? 'Оформление заказа' : 'Корзина'; };
$('#cartBtn').addEventListener('click', () => { drawer.hidden = false; showForm(false); });
drawer.addEventListener('click', e => { if (e.target.closest('[data-close]')) drawer.hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape') { drawer.hidden = true; mega.hidden = true; } });
$('#checkout').addEventListener('click', () => { if (cart.length) { showForm(true); fillOrderForm(); } });
$('#orderBack').addEventListener('click', () => showForm(false));
const form = $('#order');
const today = new Date(); const pad = n => String(n).padStart(2, '0');
$('#oDate').min = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
form.addEventListener('change', e => {
  if (e.target.name === 'how') { const d = e.target.value === 'Доставка'; $('#addrBox').hidden = !d; $('#pickNote').hidden = d; }
});
$('#oPhone').addEventListener('input', e => e.target.classList.remove('bad'));
form.addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(form), err = $('#orderErr');
  const phone = String(f.get('phone') || '').trim();
  if (phone.replace(/\D/g, '').length < 10) { $('#oPhone').classList.add('bad'); err.textContent = 'Укажите телефон, чтобы мы могли подтвердить заказ'; err.hidden = false; $('#oPhone').focus(); return; }
  if (!$('#oAgree').checked) { err.textContent = 'Нужно согласие на обработку данных'; err.hidden = false; return; }
  err.hidden = true;
  const how = f.get('how');
  const lines = cart.map((x, i) => `${i + 1}. ${x.t}${x.v ? ' (' + x.v + ')' : ''} — ${fmtQ(x.q, x.uc)} × ${rub(x.p)} ${x.u}`
    + (x.m ? `\n   ${x.m}${x.md ? ' (+' + rub(x.md) + ')' : ''}` : '') + (x.bk ? `\n   Ведёрко для варки: +${rub(x.bk)}` : ''));
  const total = cart.reduce((s, x) => s + lineSum(x), 0);
  const date = f.get('date') ? f.get('date').split('-').reverse().join('.') : '';
  const msg = ['Здравствуйте! Заказ с сайта Раковар64:', '', ...lines, '', `Итого примерно: ${rub(total)}`, '',
    `Имя: ${f.get('name') || '—'}`, `Телефон: ${phone}`, `Получение: ${how}`,
    how === 'Доставка' ? `Адрес: ${f.get('addr') || '—'}` : 'Адрес магазина: ул. Рабочая 114/44',
    `Когда: ${[date, f.get('time')].filter(Boolean).join(' ') || 'как можно скорее'}`,
    f.get('comment') ? `Комментарий: ${f.get('comment')}` : ''].filter(s => s !== null).join('\n');
  saveOrder({how, addr: how === 'Доставка' ? (f.get('addr') || '') : 'Самовывоз, ул. Рабочая 114/44', when: [date, f.get('time')].filter(Boolean).join(' '), comment: f.get('comment') || '', name: f.get('name') || '', phone, items: cart.map(x => ({...x})), total});
  const a = document.createElement('a');
  a.href = 'https://wa.me/' + WA_PHONE + '?text=' + encodeURIComponent(msg.trim());
  a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
  toast('Открываем WhatsApp…');
});
renderCart();

let tt;
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 1800); }

/* ---------- отзывы (с Яндекс Карт, как на текущем сайте) ---------- */
const REV = [
  ['Кристина Некезова','Декабрь 2025','Периодически заказываю здесь свежую охлаждённую форель с икрой с разделкой на филе. Всё заранее приготовят, все пожелания учтут. Вежливые продавцы. Вкусные деликатесы. Икра домашней засолки получается изумительная.'],
  ['Андрей','Июнь 2025','Отличный магазин. Большой выбор морепродуктов. Очень нравится выбор малосольной красной рыбы уже в нарезке, особенно нерка. Цены хорошие. Есть икра различных рыб по заманчивым ценам.'],
  ['Елена Сергеева','Май 2025','Если вы любите рыбу так, как люблю её я, то вам в этот прекрасный магазин РАКОВАР! Здесь огромный ассортимент свежайшей рыбы и морепродуктов. Грамотные продавцы-консультанты помогут выбрать рыбку.'],
  ['Myms','Февраль 2025','Очень нравится обслуживание. Всегда выгодные и приятные для кошелька акции. Всегда свежая продукция. Можно сделать предзаказ на вкусную красную рыбку и икру.'],
  ['Валерий Зеленкин','Январь 2025','Очень достойный магазин, товары на любой вкус, продавцы доброжелательно и с улыбкой провожают с покупками. Рыба и морепродукты высокого качества. Спасибо!'],
  ['Елена','Декабрь 2024','Хороший магазин, не раз приобретали у них морские деликатесы. Очень удобно брать, например, филе форели, готовое для дальнейшего употребления, без лишних временных затрат на расчистку рыбы.'],
  ['Виталий Хлопков','Декабрь 2024','Ассортимент морепродуктов — моё почтение, особенно впечатлил ларь с крабами. Покупал форель и, как хотел, попалась икряная: к замечательной тушке в виде бонуса 350 грамм икры к Новому году.']
];
$('#revs').innerHTML = REV.map(([n, d, t]) => `
  <article class="rev">
    <div class="rev-h"><span class="ava">${esc(n[0])}</span><div><b>${esc(n)}</b><small>${esc(d)} · <span class="stars" role="img" aria-label="5 из 5"><svg viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.5 6 .7-4.4 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.4 7.7l6-.7z"/></svg><svg viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.5 6 .7-4.4 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.4 7.7l6-.7z"/></svg><svg viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.5 6 .7-4.4 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.4 7.7l6-.7z"/></svg><svg viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.5 6 .7-4.4 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.4 7.7l6-.7z"/></svg><svg viewBox="0 0 20 20"><path d="M10 1.5l2.6 5.5 6 .7-4.4 4.1 1.1 5.9L10 14.8l-5.3 2.9 1.1-5.9L1.4 7.7l6-.7z"/></svg></span></small></div></div>
    <p>${esc(t)}</p>
  </article>`).join('');
const revs = $('#revs');
const step = dir => revs.scrollBy({left: dir * (revs.querySelector('.rev').offsetWidth + 14), behavior: 'smooth'});
$('#revPrev').addEventListener('click', () => step(-1));
$('#revNext').addEventListener('click', () => step(1));
revs.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });


/* ---------- карточка товара (окно) ---------- */
const pm = $('#pm');
let pmState = null;
function openProduct(p){
  if (!p) return;
  const photos = [p.thumb || p.img, ...(p.ph || []).slice(1)].filter(Boolean);
  pmState = {p, vi: 0, mi: 0, q: 1, ph: 0, photos};
  drawer.hidden = true; pm.hidden = false; document.body.classList.add('lock');
  if (location.hash !== '#product-' + p.id) history.replaceState(null, '', '#product-' + p.id);
  drawPM();
}
function closePM(){ pm.hidden = true; document.body.classList.remove('lock'); if (location.hash.startsWith('#product-')) history.replaceState(null, '', location.pathname + location.search); }
function drawPM(){
  const {p, vi, mi, q, ph, photos} = pmState;
  const v = p.v && p.v.length ? p.v[vi] : null;
  const g = p.m && p.m[0], mod = g ? g.o[mi] : null;
  const price = v ? v.p : p.p;
  const boil = !!(mod && /варк/i.test(g.n) && !/жив/i.test(mod.n));
  const bucket = boil ? BUCKET(q, isBig(p.t)) : 0;
  const total = price * q + (mod ? mod.d : 0) + bucket;
  const cats = p.c.filter(c => c !== 'Новинки' && c !== 'Акции');
  $('#pmBody').innerHTML = `
    <div class="pm-gal">
      <div class="pm-main${pmState.zoom ? ' zoom' : ''}" data-zoom>${photos.length ? `<img src="${esc(photos[ph])}" alt="${esc(p.t)}" onerror="this.onerror=null;this.src='${esc(p.img || 'img/logo.webp')}'">` : '<img class="noimg" src="img/logo.webp" alt="">'}
        ${photos.length > 1 ? `<button class="pm-nav prev" data-ph="${ph - 1}" aria-label="Предыдущее фото">‹</button><button class="pm-nav next" data-ph="${ph + 1}" aria-label="Следующее фото">›</button>` : ''}
        <button class="fav${isFav(p.id) ? ' on' : ''}" data-pmfav aria-label="В избранное" aria-pressed="${isFav(p.id)}"><svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z"/></svg></button>
      </div>
      ${photos.length > 1 ? `<div class="pm-thumbs">${photos.map((s, i) => `<button data-ph="${i}" aria-current="${i === ph}" aria-label="Фото ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : ''}
    </div>
    <div class="pm-info">
      ${cats.length ? `<div class="pm-cats">${cats.map(c => `<button data-goto="${esc(c)}" data-pm-close>${esc(c)}</button>`).join('')}</div>` : ''}
      <h2 id="pmTitle">${esc(p.t)}</h2>
      <div class="pm-price">${p.old ? `<s>${rub(p.old)}</s>` : ''}<b>${rub(price)}</b><span>${UNIT[p.u] || 'за шт'}</span></div>
      ${p.d ? `<p class="pm-desc">${esc(p.d)}</p>` : ''}
      ${v ? `<div class="pm-block"><span class="pm-label">Фасовка</span><div class="vars">${p.v.map((x, i) => `<button aria-pressed="${i === vi}" data-pvi="${i}">${esc(x.n)}</button>`).join('')}</div></div>` : ''}
      ${g ? `<div class="pm-block"><span class="pm-label">${esc(g.n)}</span><div class="mods" role="radiogroup">${g.o.map((o, i) => `
        <button role="radio" aria-checked="${i === mi}" data-mi="${i}"><span>${esc(modLabel(o.n))}</span>${o.d ? `<small>+${rub(o.d)}</small>` : ''}</button>`).join('')}</div></div>` : ''}
      ${p.x ? `<div class="pm-note">${rich(p.x)}</div>` : ''}
      <div class="pm-buy">
        <div class="pm-qty"><button data-q="-1" aria-label="Меньше">−</button><span>${esc(fmtQ(q, p.u))}</span><button data-q="1" aria-label="Больше">+</button></div>
        <div class="pm-total">
          ${mod && mod.d ? `<small>${esc(modLabel(mod.n))}: +${rub(mod.d)}</small>` : ''}
          ${bucket ? `<small>Ведёрко для варки: +${rub(bucket)}</small>` : ''}
          <b>${rub(total)}</b>
        </div>
        <button class="btn btn-red" data-pmadd>В корзину</button>
      </div>
      ${p.u === 'KGM' || p.u === 'GRM' ? '<p class="note">Цена за вес. Точную сумму назовём при подтверждении заказа.</p>' : ''}
    </div>`;
}
pm.addEventListener('click', e => {
  if (e.target.closest('[data-pm-close]')) return closePM();
  if (!pmState) return;
  const s = pmState, t = e.target;
  const b = t.closest('[data-ph]'); if (b) { s.ph = (+b.dataset.ph + s.photos.length) % s.photos.length; return drawPM(); }
  if (t.closest('[data-zoom]') && !t.closest('button')) { s.zoom = !s.zoom; return drawPM(); }
  if (t.closest('[data-pvi]')) { s.vi = +t.closest('[data-pvi]').dataset.pvi; return drawPM(); }
  if (t.closest('[data-mi]')) { s.mi = +t.closest('[data-mi]').dataset.mi; return drawPM(); }
  if (t.closest('[data-q]')) { const st = STEP(s.p.u); s.q = Math.max(st, Math.round((s.q + t.closest('[data-q]').dataset.q * st) * 10) / 10); return drawPM(); }
  if (t.closest('[data-pmfav]')) { toggleFav(s.p, t.closest('[data-pmfav]')); return renderGrid(); }
  if (t.closest('[data-pmadd]')) {
    const p = s.p, v = p.v && p.v.length ? p.v[s.vi] : null, g = p.m && p.m[0];
    addToCart(p, v, {q: s.q, mod: g ? g.o[s.mi] : null, group: g ? g.n : ''});
    closePM();
  }
});
addEventListener('keydown', e => {
  if (pm.hidden || !pmState) return;
  if (e.key === 'Escape') closePM();
  if (pmState.photos.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { pmState.ph = (pmState.ph + (e.key === 'ArrowRight' ? 1 : -1) + pmState.photos.length) % pmState.photos.length; drawPM(); }
});
const routeProduct = () => { const m = location.hash.match(/^#product-(\w+)$/); if (m && P.length) openProduct(findP(m[1])); };
addEventListener('hashchange', routeProduct);

/* ---------- слайдер на главном экране ---------- */
const sl = $('#slider'), track = $('#slides');
const slideEls = [...track.children], sTabs = [...document.querySelectorAll('.s-tab')];
const DUR = 6000, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let cur = 0, sTimer = null, paused = false;
document.documentElement.style.setProperty('--dur', DUR + 'ms');
function markSlide(){
  slideEls.forEach((s, i) => { s.classList.toggle('on', i === cur); s.setAttribute('aria-hidden', i !== cur); s.inert = i !== cur; });
  sTabs.forEach((t, i) => { t.classList.remove('on'); t.classList.toggle('done', i < cur); t.setAttribute('aria-current', i === cur); });
  void sTabs[cur].offsetWidth; sTabs[cur].classList.add('on');
  plan();
}
function plan(){ clearTimeout(sTimer); if (!paused && !calm) sTimer = setTimeout(() => goSlide(cur + 1), DUR); }
function goSlide(i, smooth = true){
  cur = (i + slideEls.length) % slideEls.length;
  track.scrollTo({left: cur * track.clientWidth, behavior: smooth && !calm ? 'smooth' : 'auto'});
  markSlide();
}
const pause = on => { paused = on; sl.classList.toggle('paused', on); on ? clearTimeout(sTimer) : (void sTabs[cur].offsetWidth, markSlide()); };
$('#sPrev').addEventListener('click', () => goSlide(cur - 1));
$('#sNext').addEventListener('click', () => goSlide(cur + 1));
sTabs.forEach(t => t.addEventListener('click', () => goSlide(+t.dataset.i)));
let sScroll;
track.addEventListener('scroll', () => {
  clearTimeout(sScroll);
  sScroll = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== cur) { cur = i; markSlide(); } }, 120);
}, {passive: true});
track.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') goSlide(cur - 1); if (e.key === 'ArrowRight') goSlide(cur + 1); });
sl.addEventListener('mouseenter', () => pause(true));
sl.addEventListener('mouseleave', () => pause(false));
sl.addEventListener('focusin', () => pause(true));
sl.addEventListener('focusout', e => { if (!sl.contains(e.relatedTarget)) pause(false); });
document.addEventListener('visibilitychange', () => pause(document.hidden));
addEventListener('resize', () => track.scrollTo({left: cur * track.clientWidth}));
markSlide();


/* ---------- к новогоднему столу ----------
   Подборку меняйте здесь: id товаров из data/products.json.
   Если у товара несколько фасовок отдельными позициями, перечислите их в группе — получится одна карточка с выбором веса. */
const NY = [
  {group: ['286893276293', '723413327723', '944982515603'], id: 'ny-osetr', t: 'Икра осётра с/с', d: 'Чёрная икра, баночки 50, 100 и 250 г', k: 'caviar'},
  {group: ['377214390473', '148275464033', '930702855453'], id: 'ny-sterlet', t: 'Икра стерляди с/с', d: 'Чёрная икра, баночки 50, 100 и 250 г', k: 'caviar'},
  {id: '297400070123', k: 'caviar', d: 'Красная икра, 200 г'},
  {id: '712072403833', k: 'sea'},
  {id: '146331981933', k: 'sea', d: 'Для салатов и закусок'},
  {id: '748821062152', k: 'sea', d: 'Крупная, 70–90 шт в кг'},
  {id: '405418111752', k: 'sea'},
  {id: '336579782092', k: 'sea'},
  {id: '915280023762', k: 'fish', d: 'Нарезка, готова к подаче'},
  {id: '824719578632', k: 'fish'},
  {id: '816184531922', k: 'fish'},
  {id: '333788507563', k: 'snack'},
  {id: '815802934723', k: 'snack'},
  {cat: 'Салаты', k: 'snack', onlyTab: true} // во вкладке «Салаты» — все салаты из каталога
];
const NY_TABS = [['all', 'Всё'], ['caviar', 'Икра'], ['sea', 'Крабы и креветки'], ['fish', 'Рыба'], ['snack', 'Салаты']];
let nyList = [], nyTab = 'all';
function renderNY(){
  const cats = NY.filter(x => x.cat);
  nyList = NY.filter(x => !x.cat).map(x => {
    if (x.group) {
      const items = x.group.map(id => P.find(p => p.id === id)).filter(Boolean);
      if (!items.length) return null;
      const g = {...items[0], id: x.id, t: x.t, d: x.d, k: x.k, v: items.map(p => ({n: p.d.replace(/гр$/, ' г'), p: p.p}))};
      EXTRA.push(g); return g;
    }
    const p = P.find(p => p.id === x.id);
    return p ? {...p, d: x.d || p.d, k: x.k} : null;
  }).filter(Boolean);
  cats.forEach(x => P.filter(p => p.c.includes(x.cat) && !nyList.some(n => n.id === p.id)).forEach(p => nyList.push({...p, k: x.k, onlyTab: x.onlyTab})));
  nyList.forEach(p => { if (!EXTRA.some(x => x.id === p.id)) EXTRA.push(p); });
  $('#nyTabs').innerHTML = NY_TABS.filter(([k]) => k === 'all' || nyList.some(p => p.k === k))
    .map(([k, n]) => `<button class="tab" role="tab" data-ny="${k}" aria-selected="${k === nyTab}">${n}</button>`).join('');
  drawNY();
}
function drawNY(){
  const list = nyList.filter(p => nyTab === 'all' ? !p.onlyTab : p.k === nyTab);
  $('#nyRow').innerHTML = list.map(card).join('');
  $('#nyRow').scrollTo({left: 0});
}
$('#nyTabs').addEventListener('click', e => {
  const b = e.target.closest('[data-ny]'); if (!b) return;
  nyTab = b.dataset.ny; $('#nyTabs').querySelectorAll('[data-ny]').forEach(x => x.setAttribute('aria-selected', x === b)); drawNY();
});
$('#nyRow').addEventListener('click', cardClick);
const nyStep = d => { const c = $('#nyRow .p'); if (c) $('#nyRow').scrollBy({left: d * (c.offsetWidth + 14) * 2, behavior: calm ? 'auto' : 'smooth'}); };
$('#nyPrev').addEventListener('click', () => nyStep(-1));
$('#nyNext').addEventListener('click', () => nyStep(1));
$('#nyRow').addEventListener('keydown', e => { if (e.key === 'ArrowLeft') nyStep(-1); if (e.key === 'ArrowRight') nyStep(1); });

/* ---------- личный кабинет ----------
   Сейчас аккаунты хранятся в браузере покупателя (localStorage).
   Для общих аккаунтов на всех устройствах замените функции store.* на запросы к Supabase (см. README). */
const store = {
  get(k, d){ try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (_) { return d; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} }
};
const normPhone = s => { let d = String(s || '').replace(/\D/g, ''); if (d.length === 11 && d[0] === '8') d = '7' + d.slice(1); if (d.length === 10) d = '7' + d; return d; };
const fmtPhone = d => d.length === 11 ? `+${d[0]} (${d.slice(1,4)}) ${d.slice(4,7)}-${d.slice(7,9)}-${d.slice(9)}` : d;
async function hash(s){
  try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('rk64:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  catch (_) { let h = 0; for (const c of 'rk64:' + s) h = (h * 31 + c.charCodeAt(0)) | 0; return 'w' + h; }
}
const users = () => store.get('rk-users', {});
const me = () => { const id = store.get('rk-session', null); return id ? users()[id] || null : null; };
const saveMe = u => { const all = users(); all[u.phone] = u; store.set('rk-users', all); };
const isFav = id => !!me()?.fav?.includes(id);
const STATUS = {sent: 'Отправлен в WhatsApp', done: 'Выполнен'};
const fmtDate = t => new Date(t).toLocaleString('ru-RU', {day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'});

function saveOrder(o){
  const u = me(); if (!u) return;
  u.orders = u.orders || [];
  const num = 'R' + String(Date.now()).slice(-6);
  u.orders.unshift({...o, num, at: Date.now(), status: 'sent'});
  if (o.how === 'Доставка' && o.addr && !(u.addr || []).some(a => a.text === o.addr)) (u.addr = u.addr || []).push({text: o.addr});
  saveMe(u);
}
function fillOrderForm(){
  const u = me(); if (!u) { $('#orderLogin').hidden = false; return; }
  $('#orderLogin').hidden = true;
  if (!$('#oName').value) $('#oName').value = u.name || '';
  if (!$('#oPhone').value) $('#oPhone').value = fmtPhone(u.phone);
  const def = (u.addr || []).find(a => a.main) || (u.addr || [])[0];
  if (def && !$('#oAddr').value) $('#oAddr').value = def.text;
}
function toggleFav(p, btn){
  const u = me();
  if (!u) { toast('Войдите, чтобы сохранять избранное'); return openAcc('login'); }
  u.fav = u.fav || [];
  const on = !u.fav.includes(p.id);
  on ? u.fav.push(p.id) : u.fav.splice(u.fav.indexOf(p.id), 1);
  saveMe(u); btn.classList.toggle('on', on); btn.setAttribute('aria-pressed', on);
  toast(on ? 'Добавлено в избранное' : 'Убрано из избранного');
}

const acc = $('#acc'), accBody = $('#accBody');
let accTab = 'orders', authMode = 'login';
function openAcc(mode){
  if (mode) authMode = mode;
  acc.hidden = false; drawer.hidden = true; renderAcc();
  if (location.hash !== '#account') history.replaceState(null, '', '#account');
}
function closeAcc(){ acc.hidden = true; if (location.hash === '#account') history.replaceState(null, '', location.pathname + location.search); }
$('#accBtn').addEventListener('click', () => openAcc());
acc.addEventListener('click', e => { if (e.target.closest('[data-acc-close]')) closeAcc(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !acc.hidden) closeAcc(); });
if (location.hash === '#account') openAcc();
addEventListener('hashchange', () => { if (location.hash === '#account') openAcc(); });
$('#orderLoginBtn').addEventListener('click', () => openAcc('login'));

function renderHeaderUser(){
  const u = me(), b = $('#accBtn');
  b.classList.toggle('in', !!u);
  b.querySelector('b').textContent = u ? (u.name || 'Я')[0].toUpperCase() : '';
  b.setAttribute('aria-label', u ? 'Личный кабинет: ' + (u.name || fmtPhone(u.phone)) : 'Войти в личный кабинет');
}

function renderAcc(){
  const u = me();
  $('#accTitle').textContent = u ? 'Личный кабинет' : (authMode === 'login' ? 'Вход' : 'Регистрация');
  if (!u) {
    const reg = authMode === 'reg';
    accBody.innerHTML = `
      <div class="auth">
        <div class="seg" role="tablist">
          <label><input type="radio" name="am" value="login" ${!reg ? 'checked' : ''}><span>Вход</span></label>
          <label><input type="radio" name="am" value="reg" ${reg ? 'checked' : ''}><span>Регистрация</span></label>
        </div>
        <form class="order auth-form" id="authForm" novalidate>
          ${reg ? '<label for="aName">Имя</label><input id="aName" autocomplete="name" placeholder="Как к вам обращаться">' : ''}
          <label for="aPhone">Телефон</label><input id="aPhone" type="tel" autocomplete="tel" placeholder="+7 (___) ___-__-__">
          <label for="aPass">Пароль</label><input id="aPass" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" placeholder="${reg ? 'Не короче 6 символов' : 'Ваш пароль'}">
          ${reg ? '<label class="check"><input type="checkbox" id="aAgree" checked> <span>Согласен на <a href="docs/consent.html" target="_blank">обработку персональных данных</a> и с <a href="docs/terms.html" target="_blank">пользовательским соглашением</a></span></label>' : ''}
          <p class="err" id="authErr" hidden></p>
          <button class="btn btn-red btn-wide" type="submit">${reg ? 'Создать аккаунт' : 'Войти'}</button>
        </form>
        <ul class="perks">
          <li><b>История заказов</b>все заказы с сайта и повтор в один клик</li>
          <li><b>Избранное</b>любимые товары под рукой</li>
          <li><b>Адреса</b>форма заказа заполняется сама</li>
        </ul>
      </div>`;
    accBody.querySelectorAll('[name=am]').forEach(r => r.addEventListener('change', () => { authMode = r.value; renderAcc(); }));
    $('#authForm').addEventListener('submit', onAuth);
    return;
  }
  const tabs = [['orders', 'Заказы', (u.orders || []).length], ['fav', 'Избранное', (u.fav || []).length], ['addr', 'Адреса', (u.addr || []).length], ['profile', 'Профиль', '']];
  accBody.innerHTML = `
    <div class="acc-grid">
      <aside class="acc-side">
        <div class="acc-user"><span class="ava">${esc((u.name || 'Я')[0].toUpperCase())}</span><div><b>${esc(u.name || 'Покупатель')}</b><small>${esc(fmtPhone(u.phone))}</small></div></div>
        <nav class="acc-nav">${tabs.map(([k, n, c]) => `<button data-at="${k}" aria-current="${k === accTab}">${n}${c !== '' ? `<small>${c}</small>` : ''}</button>`).join('')}
          <button data-logout class="logout">Выйти</button></nav>
      </aside>
      <div class="acc-main" id="accMain"></div>
    </div>`;
  accBody.querySelectorAll('[data-at]').forEach(b => b.addEventListener('click', () => { accTab = b.dataset.at; renderAcc(); }));
  accBody.querySelector('[data-logout]').addEventListener('click', () => { store.set('rk-session', null); renderHeaderUser(); renderGrid(); authMode = 'login'; renderAcc(); toast('Вы вышли из аккаунта'); });
  const m = $('#accMain');
  if (accTab === 'orders') {
    const os = u.orders || [];
    m.innerHTML = `<h3>История заказов</h3>` + (os.length ? os.map((o, i) => `
      <details class="ord" ${i === 0 ? 'open' : ''}>
        <summary><div><b>Заказ ${esc(o.num)}</b><small>${esc(fmtDate(o.at))}</small></div><span class="st ${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span><b class="ord-sum">${rub(o.total)}</b></summary>
        <div class="ord-body">
          ${o.items.map(x => `<div class="ord-it"><img src="${esc(x.img || 'img/logo.webp')}" alt=""><span>${esc(x.t)}${x.v ? ' · ' + esc(x.v) : ''}${x.m ? '<br><small>' + esc(x.m) + '</small>' : ''}</span><small>${esc(fmtQ(x.q, x.uc))} × ${rub(x.p)}</small></div>`).join('')}
          <p class="ord-meta">${esc(o.how)}${o.how === 'Доставка' ? ': ' + esc(o.addr) : ''}${o.when ? ' · ' + esc(o.when) : ''}${o.comment ? '<br>Комментарий: ' + esc(o.comment) : ''}</p>
          <button class="btn btn-ink" data-repeat="${i}">Повторить заказ</button>
        </div>
      </details>`).join('') : `<div class="acc-empty"><p>Заказов пока нет. Оформите первый, и он появится здесь.</p><button class="btn btn-red" data-acc-close data-goto="Новинки">Перейти к покупкам</button></div>`)
      + `<p class="note">Заказ отправляется в WhatsApp магазина. Статус подтверждения уточняйте в переписке или по телефону +7 (937) 225-35-78.</p>`;
    m.querySelectorAll('[data-repeat]').forEach(b => b.addEventListener('click', () => {
      (u.orders[b.dataset.repeat].items).forEach(x => { const r = cart.find(c => c.key === x.key); r ? r.q += x.q : cart.push({...x}); });
      save(); renderCart(); closeAcc(); drawer.hidden = false; showForm(false); toast('Товары добавлены в корзину');
    }));
  }
  if (accTab === 'fav') {
    const list = (u.fav || []).map(findP).filter(Boolean);
    m.innerHTML = `<h3>Избранное</h3>` + (list.length ? `<div class="grid fav-grid">${list.map(card).join('')}</div>` : `<div class="acc-empty"><p>Нажмите на сердечко на карточке товара, чтобы сохранить его здесь.</p><button class="btn btn-red" data-acc-close data-goto="Новинки">Смотреть новинки</button></div>`);
    m.querySelector('.fav-grid')?.addEventListener('click', e => {
      const el = e.target.closest('.p'); if (!el) return;
      const p = findP(el.dataset.id);
      if (e.target.closest('[data-fav]')) { toggleFav(p, e.target.closest('[data-fav]')); renderAcc(); renderGrid(); return; }
      const vb = e.target.closest('[data-vi]');
      if (vb) { el.querySelectorAll('[data-vi]').forEach(b => b.setAttribute('aria-pressed', b === vb)); el.querySelector('[data-price]').textContent = rub(p.v[vb.dataset.vi].p); return; }
      if (e.target.closest('.add')) { const s = el.querySelector('[data-vi][aria-pressed=true]'); addToCart(p, s ? p.v[s.dataset.vi] : null); }
    });
  }
  if (accTab === 'addr') {
    const as = u.addr || [];
    m.innerHTML = `<h3>Адреса доставки</h3>
      ${as.map((a, i) => `<div class="addr-row"><div><b>${esc(a.text)}</b>${a.main || (i === 0 && !as.some(x => x.main)) ? '<small>Основной</small>' : `<button class="link" data-main="${i}">Сделать основным</button>`}</div><button class="x" data-del="${i}" aria-label="Удалить адрес">×</button></div>`).join('') || '<p class="note">Сохранённых адресов нет. Адрес из заказа сохранится автоматически.</p>'}
      <form class="addr-add" id="addrForm"><input id="newAddr" placeholder="Улица, дом, квартира" aria-label="Новый адрес"><button class="btn btn-ink" type="submit">Добавить</button></form>`;
    m.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { u.addr.splice(b.dataset.del, 1); saveMe(u); renderAcc(); }));
    m.querySelectorAll('[data-main]').forEach(b => b.addEventListener('click', () => { u.addr.forEach((a, i) => a.main = i === +b.dataset.main); saveMe(u); renderAcc(); }));
    $('#addrForm').addEventListener('submit', e => { e.preventDefault(); const v = $('#newAddr').value.trim(); if (!v) return; (u.addr = u.addr || []).push({text: v}); saveMe(u); renderAcc(); });
  }
  if (accTab === 'profile') {
    m.innerHTML = `<h3>Профиль</h3>
      <form class="order prof" id="profForm" novalidate>
        <label for="pName">Имя</label><input id="pName" value="${esc(u.name || '')}" autocomplete="name">
        <label for="pPhone">Телефон</label><input id="pPhone" value="${esc(fmtPhone(u.phone))}" disabled>
        <label for="pMail">Email</label><input id="pMail" type="email" value="${esc(u.email || '')}" autocomplete="email" placeholder="Для чеков и новостей об акциях">
        <label for="pBday">День рождения</label><input id="pBday" type="date" value="${esc(u.bday || '')}">
        <label class="check"><input type="checkbox" id="pNews" ${u.news ? 'checked' : ''}> Сообщать о новинках и акциях</label>
        <button class="btn btn-red" type="submit">Сохранить</button>
      </form>
      <form class="order prof" id="passForm" novalidate>
        <h4>Смена пароля</h4>
        <label for="pOld">Текущий пароль</label><input id="pOld" type="password" autocomplete="current-password">
        <label for="pNew">Новый пароль</label><input id="pNew" type="password" autocomplete="new-password" placeholder="Не короче 6 символов">
        <p class="err" id="passErr" hidden></p>
        <button class="btn btn-ink" type="submit">Изменить пароль</button>
      </form>`;
    $('#profForm').addEventListener('submit', e => { e.preventDefault(); Object.assign(u, {name: $('#pName').value.trim(), email: $('#pMail').value.trim(), bday: $('#pBday').value, news: $('#pNews').checked}); saveMe(u); renderHeaderUser(); renderAcc(); toast('Профиль сохранён'); });
    $('#passForm').addEventListener('submit', async e => {
      e.preventDefault(); const err = $('#passErr');
      if (await hash($('#pOld').value) !== u.pass) { err.textContent = 'Неверный текущий пароль'; err.hidden = false; return; }
      if ($('#pNew').value.length < 6) { err.textContent = 'Новый пароль не короче 6 символов'; err.hidden = false; return; }
      u.pass = await hash($('#pNew').value); saveMe(u); renderAcc(); toast('Пароль изменён');
    });
  }
}

async function onAuth(e){
  e.preventDefault();
  const err = $('#authErr'), fail = t => { err.textContent = t; err.hidden = false; };
  const phone = normPhone($('#aPhone').value), pass = $('#aPass').value;
  if (phone.length !== 11) return fail('Введите номер телефона полностью');
  if (pass.length < 6) return fail('Пароль не короче 6 символов');
  const all = users();
  if (authMode === 'reg') {
    if (all[phone]) return fail('Этот номер уже зарегистрирован. Войдите.');
    if (!$('#aAgree').checked) return fail('Нужно согласие на обработку данных');
    saveMe({phone, name: $('#aName').value.trim(), pass: await hash(pass), at: Date.now(), orders: [], fav: [], addr: []});
    toast('Аккаунт создан');
  } else {
    if (!all[phone] || all[phone].pass !== await hash(pass)) return fail('Неверный телефон или пароль');
    toast('С возвращением!');
  }
  store.set('rk-session', phone); accTab = 'orders';
  renderHeaderUser(); renderGrid(); renderAcc();
  if (!$('#order').hidden) fillOrderForm();
}
renderHeaderUser();

/* ---------- уведомление о cookie ---------- */
if (!store.get('rk-cookie-ok', false)) $('#cookie').hidden = false;
$('#cookieOk').addEventListener('click', () => { store.set('rk-cookie-ok', true); $('#cookie').hidden = true; });
}
