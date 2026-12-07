{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rub = n => Math.round(n).toLocaleString('ru-RU') + ' ₽';
const UNIT = {KGM:'за кг', GRM:'за 100 г', NMP:'за шт', PCE:'за шт'};
const TABS = ['Новинки','Акции','Раки','Крабы','Икра','Креветки','Хвосты креветок','Охлажденная рыба','Слабосолёная рыба','Стейки рыбы','Филе рыбы','Копченая продукция','Вяленая продукция','Полуфабрикаты'];
const BIG = ['Раки','Икра'];
const PAGE = 8;
const WA_PHONE = '79372253578'; // номер WhatsApp магазина, на который уходят заказы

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
const heroImgs = [...document.querySelectorAll('.hero img, .promo img, .logo img')];
let loaded = 0;
const bump = () => { loaded++; target = Math.max(target, 15 + 75 * loaded / heroImgs.length); };
heroImgs.forEach(i => i.complete ? bump() : (i.addEventListener('load', bump, {once:true}), i.addEventListener('error', bump, {once:true})));
window.addEventListener('load', () => target = 100);
setTimeout(() => target = 100, 4000); // страховка: не держим посетителя дольше 4 секунд

/* ---------- шапка ---------- */
const hdr = $('#hdr');
const onScroll = () => hdr.classList.toggle('scrolled', scrollY > 40);
addEventListener('scroll', onScroll, {passive:true}); onScroll();
const mega = $('#megamenu'), catBtn = $('#catBtn');
catBtn.addEventListener('click', () => { mega.hidden = !mega.hidden; catBtn.setAttribute('aria-expanded', !mega.hidden); });
document.addEventListener('click', e => { if (!mega.hidden && !e.target.closest('#megamenu,#catBtn')) { mega.hidden = true; catBtn.setAttribute('aria-expanded', false); } });

/* ---------- данные ---------- */
let P = [], C = [], filter = 'Новинки', query = '', limit = PAGE;
const count = c => P.filter(p => p.c.includes(c)).length;

Promise.all([fetch('data/categories.json').then(r => r.json()), fetch('data/products.json').then(r => r.json())])
  .then(([cats, prods]) => {
    C = cats; P = prods.filter(p => p.p > 0);
    renderCats(); renderTabs(); renderGrid();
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
    <div class="p-img">
      ${img ? `<img src="${esc(img)}" alt="${esc(p.t)}" loading="lazy" onerror="this.onerror=null;this.src='${esc(p.img || 'img/logo.webp')}'">` : '<img class="noimg" src="img/logo.webp" alt="">'}
      ${isSale ? '<span class="badge">Акция</span>' : isNew ? '<span class="badge new">Новинка</span>' : ''}
    </div>
    <div class="p-body">
      <h3>${esc(p.t)}</h3>
      ${p.d ? `<p class="p-desc">${esc(p.d)}</p>` : ''}
      ${v ? `<div class="vars">${v.map((x, i) => `<button aria-pressed="${i === 0}" data-vi="${i}">${esc(x.n)}</button>`).join('')}</div>` : ''}
      <div class="p-foot">
        <div class="price">${p.old ? `<s>${rub(p.old)}</s>` : ''}<b data-price>${rub(price)}</b><small>${UNIT[p.u] || 'за шт'}</small></div>
        <button class="add" aria-label="В корзину: ${esc(p.t)}">+</button>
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
$('#grid').addEventListener('click', e => {
  const el = e.target.closest('.p'); if (!el) return;
  const p = P.find(x => x.id === el.dataset.id);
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
});

/* ---------- корзина ---------- */
let cart = [];
try { cart = JSON.parse(localStorage.getItem('rakovar-cart') || '[]'); } catch (_) {}
const save = () => { try { localStorage.setItem('rakovar-cart', JSON.stringify(cart)); } catch (_) {} };
function addToCart(p, v){
  const key = p.id + (v ? '|' + v.n : '');
  const row = cart.find(x => x.key === key);
  if (row) row.q++;
  else cart.push({key, t: p.t, v: v ? v.n : '', p: v ? v.p : p.p, u: UNIT[p.u] || 'за шт', img: p.thumb || p.img, q: 1});
  save(); renderCart(); toast(`«${p.t}» в корзине`);
  $('#cartBtn').classList.remove('bump'); void $('#cartBtn').offsetWidth; $('#cartBtn').classList.add('bump');
}
function renderCart(){
  const n = cart.reduce((s, x) => s + x.q, 0);
  $('#cartCount').hidden = !n; $('#cartCount').textContent = n;
  $('#cartList').innerHTML = cart.length ? cart.map((x, i) => `
    <div class="ci">
      <img src="${esc(x.img || 'img/logo.webp')}" alt="">
      <div><b>${esc(x.t)}</b><small>${esc(x.v ? x.v + ' · ' : '')}${rub(x.p)} ${esc(x.u)}</small></div>
      <div class="qty"><button data-d="-1" data-i="${i}" aria-label="Меньше">−</button><span>${x.q}</span><button data-d="1" data-i="${i}" aria-label="Больше">+</button></div>
    </div>`).join('') : '<div class="drawer-empty">Корзина пока пустая.<br>Загляните в «Новинки» или «Акции».</div>';
  $('#cartSum').textContent = rub(cart.reduce((s, x) => s + x.p * x.q, 0));
  $('#checkout').disabled = !cart.length;
  if (!cart.length) showForm?.(false);
}
$('#cartList').addEventListener('click', e => {
  const b = e.target.closest('[data-d]'); if (!b) return;
  const x = cart[b.dataset.i]; x.q += +b.dataset.d;
  if (x.q <= 0) cart.splice(b.dataset.i, 1);
  save(); renderCart();
});
const drawer = $('#drawer');
const panel = drawer.querySelector('.drawer-panel');
const showForm = on => { panel.classList.toggle('form-mode', on); $('#order').hidden = !on; $('.drawer-head h3').textContent = on ? 'Оформление заказа' : 'Корзина'; };
$('#cartBtn').addEventListener('click', () => { drawer.hidden = false; showForm(false); });
drawer.addEventListener('click', e => { if (e.target.closest('[data-close]')) drawer.hidden = true; });
addEventListener('keydown', e => { if (e.key === 'Escape') { drawer.hidden = true; mega.hidden = true; } });
$('#checkout').addEventListener('click', () => { if (cart.length) showForm(true); });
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
  const lines = cart.map((x, i) => `${i + 1}. ${x.t}${x.v ? ' (' + x.v + ')' : ''} × ${x.q} — ${rub(x.p)} ${x.u}`);
  const total = cart.reduce((s, x) => s + x.p * x.q, 0);
  const date = f.get('date') ? f.get('date').split('-').reverse().join('.') : '';
  const msg = ['Здравствуйте! Заказ с сайта Раковар64:', '', ...lines, '', `Итого примерно: ${rub(total)}`, '',
    `Имя: ${f.get('name') || '—'}`, `Телефон: ${phone}`, `Получение: ${how}`,
    how === 'Доставка' ? `Адрес: ${f.get('addr') || '—'}` : 'Адрес магазина: ул. Рабочая 114/44',
    `Когда: ${[date, f.get('time')].filter(Boolean).join(' ') || 'как можно скорее'}`,
    f.get('comment') ? `Комментарий: ${f.get('comment')}` : ''].filter(s => s !== null).join('\n');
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
    <div class="rev-h"><span class="ava">${esc(n[0])}</span><div><b>${esc(n)}</b><small>${esc(d)} · <span class="stars">★★★★★</span></small></div></div>
    <p>${esc(t)}</p>
  </article>`).join('');
const revs = $('#revs');
const step = dir => revs.scrollBy({left: dir * (revs.querySelector('.rev').offsetWidth + 14), behavior: 'smooth'});
$('#revPrev').addEventListener('click', () => step(-1));
$('#revNext').addEventListener('click', () => step(1));
revs.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
}
