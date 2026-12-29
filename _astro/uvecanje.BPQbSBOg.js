/**
 * Uvećavanje fotografija na cijeloj stranici: klik ili dodir otvara sliku preko ekrana, a listaju se
 * sve iz istog niza (galerija, mjesto na karti) ili sve pojedinačne na stranici.
 * Otvorena slika približava se dodirom, klikom ili s dva prsta.
 * Slike koje su dio poveznice ili gumba (kartice) i dalje vode na svoju stranicu.
 */
const T = {
  hr: ['Zatvori', 'Prethodna fotografija', 'Sljedeća fotografija', 'Fotografija', 'Uvećaj'],
  en: ['Close', 'Previous photo', 'Next photo', 'Photo', 'Enlarge'],
  de: ['Schließen', 'Vorheriges Foto', 'Nächstes Foto', 'Foto', 'Vergrößern'],
  pl: ['Zamknij', 'Poprzednie zdjęcie', 'Następne zdjęcie', 'Zdjęcie', 'Powiększ'],
  cs: ['Zavřít', 'Předchozí fotografie', 'Další fotografie', 'Fotografie', 'Zvětšit'],
};
const [tZatvori, tPrethodna, tSljedeca, tFotografija, tUvecaj] = T[document.documentElement.lang.slice(0, 2)] ?? T.hr;

const NIZ = '.foto-niz, .slike';
// Kartice kuća vode na izravnu stranicu kuće, naslovnica je video, a potraga je igra.
const BEZ = 'a, button, .kuca, .harbour, mala-potraga, dialog, #pozornica, [aria-hidden="true"]';
const SLIKE = 'img[src*="/foto/"], img.crtez';
const NAJVISE = 4;

let prozor = null;
let stavke = [];
let koja = 0;
let otvorio = null;
let visinaPrije = 0;
let korakUPovijesti = false;
let zum = 1;

const slikaOd = (el) => (el.tagName === 'IMG' ? el : el.querySelector('img'));

for (const img of document.querySelectorAll(SLIKE)) {
  if (!img.closest('main') || img.closest(BEZ)) continue;
  img.classList.add('uvecaj');
  img.tabIndex = 0;
  img.setAttribute('role', 'button');
  img.setAttribute('aria-haspopup', 'dialog');
  img.setAttribute('aria-label', `${tUvecaj}: ${opis(img) || tFotografija}`);
}

function opis(el) {
  const figura = el.closest('figure');
  const potpis = (el.tagName === 'A' ? el : figura)?.querySelector('figcaption .opis-slike, figcaption');
  return potpis?.textContent.trim() || slikaOd(el)?.alt || '';
}

function izgradi() {
  const d = document.createElement('dialog');
  d.className = 'lightbox';
  d.setAttribute('aria-label', tFotografija);
  d.innerHTML = `
    <button type="button" class="lb-btn lb-close" aria-label="${tZatvori}">✕</button>
    <button type="button" class="lb-btn lb-prev" aria-label="${tPrethodna}">‹</button>
    <figure class="lb-fig">
      <picture><source type="image/avif"><source type="image/webp"><img alt=""></picture>
      <figcaption aria-live="polite" aria-atomic="true"><span class="lb-cap"></span> <span class="lb-count"></span></figcaption>
    </figure>
    <button type="button" class="lb-btn lb-next" aria-label="${tSljedeca}">›</button>`;
  document.body.append(d);
  d.querySelector('.lb-close').addEventListener('click', zatvori);
  d.querySelector('.lb-prev').addEventListener('click', () => listaj(-1));
  d.querySelector('.lb-next').addEventListener('click', () => listaj(1));
  const fig = d.querySelector('.lb-fig');
  const img = fig.querySelector('img');
  // Klik na sliku približava, a klik pokraj nje zatvara.
  d.addEventListener('click', (e) => {
    if (e.target === img) priblizi(zum > 1 ? 1 : 2.5, e.clientX, e.clientY);
    else if (e.target === d || e.target === fig) zatvori();
  });
  d.addEventListener('cancel', (e) => { e.preventDefault(); zatvori(); });
  d.addEventListener('keydown', (e) => {
    e.stopPropagation(); // karta ispod ne smije reagirati na iste tipke
    if (e.key === 'ArrowLeft' && zum === 1) listaj(-1);
    else if (e.key === 'ArrowRight' && zum === 1) listaj(1);
    else if (e.key === '+' || e.key === '=') priblizi(zum * 1.5);
    else if (e.key === '-') priblizi(zum / 1.5);
  });

  // Jedan prst lista ili zatvara, dva prsta približavaju.
  let pocetak = null;
  let stisak = null;
  const razmak = ([a, b]) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  d.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      stisak = { razmak: razmak(e.touches), zum };
      pocetak = null;
    } else if (e.touches.length === 1 && zum === 1) pocetak = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    else pocetak = null;
  }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (!stisak || e.touches.length !== 2) return;
    e.preventDefault();
    const [a, b] = e.touches;
    priblizi((stisak.zum * razmak(e.touches)) / stisak.razmak, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
  }, { passive: false });
  d.addEventListener('touchend', (e) => {
    if (stisak) {
      if (e.touches.length < 2) stisak = null;
      return;
    }
    if (!pocetak) return;
    const dx = e.changedTouches[0].clientX - pocetak.x;
    const dy = e.changedTouches[0].clientY - pocetak.y;
    pocetak = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) listaj(dx < 0 ? 1 : -1);
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) zatvori();
  });
  return d;
}

/** Slika raste oko točke (x, y), pa ono što je gost dodirnuo ostaje pod prstom. */
function priblizi(novi, x = innerWidth / 2, y = innerHeight / 2) {
  const fig = prozor.querySelector('.lb-fig');
  const img = fig.querySelector('img');
  novi = Math.min(NAJVISE, Math.max(1, novi));
  if (novi < 1.05) novi = 1;
  if (novi === zum) return;
  const prije = img.getBoundingClientRect();
  if (zum === 1) img.style.setProperty('--lb-osnova', `${prije.width}px`);
  const [u, v] = [(x - prije.left) / prije.width, (y - prije.top) / prije.height];
  zum = novi;
  fig.classList.toggle('zum', zum > 1);
  img.style.setProperty('--lb-zum', zum);
  if (zum === 1) return;
  // Uvećana slika treba i veću datoteku.
  for (const s of fig.querySelectorAll('source')) s.sizes = `${Math.round(prije.width * zum)}px`;
  const poslije = img.getBoundingClientRect();
  fig.scrollBy({ left: poslije.left + u * poslije.width - x, top: poslije.top + v * poslije.height - y, behavior: 'instant' });
}

function prikazi() {
  const el = stavke[koja];
  const mala = slikaOd(el);
  const slika = mala.closest('picture');
  const velika = prozor.querySelector('.lb-fig img');
  const [avif, webp] = prozor.querySelectorAll('source');
  zum = 1;
  prozor.querySelector('.lb-fig').classList.remove('zum');
  velika.style.removeProperty('--lb-zum');
  // Učitava se samo odabrana slika, u veličini koju ekran treba.
  for (const [s, tip] of [[avif, 'avif'], [webp, 'webp']]) {
    const srcset = slika?.querySelector(`source[type="image/${tip}"]:not([media])`)?.getAttribute('srcset');
    s.sizes = '100vw';
    if (srcset) s.srcset = srcset;
    else s.removeAttribute('srcset');
  }
  // Veličina se računa iz prave širine i visine: Safari zna zadržati veličinu sličice iz galerije.
  const w = Number(mala.getAttribute('width')) || mala.naturalWidth;
  const h = Number(mala.getAttribute('height')) || mala.naturalHeight;
  if (w && h) {
    velika.width = w;
    velika.height = h;
    velika.style.setProperty('--lb-w', `${w}px`);
    velika.style.setProperty('--lb-omjer', String(w / h));
  } else {
    velika.removeAttribute('width');
    velika.removeAttribute('height');
    velika.removeAttribute('style');
  }
  velika.src = el.href ?? mala.getAttribute('src');
  velika.alt = mala.alt;
  prozor.querySelector('.lb-cap').textContent = opis(el);
  prozor.querySelector('.lb-count').textContent = stavke.length > 1 ? `${koja + 1} / ${stavke.length}` : '';
  prozor.querySelector('.lb-prev').hidden = stavke.length < 2;
  prozor.querySelector('.lb-next').hidden = stavke.length < 2;
}

function listaj(korak) {
  if (stavke.length < 2) return;
  koja = (koja + korak + stavke.length) % stavke.length;
  prikazi();
}

function otvori(el) {
  const niz = el.closest(NIZ);
  const sve = [...(niz ?? document).querySelectorAll('a.foto-link, img.uvecaj')];
  stavke = niz ? sve : sve.filter((s) => !s.closest(NIZ) && s.getClientRects().length);
  koja = Math.max(0, stavke.indexOf(el));
  otvorio = el;
  visinaPrije = scrollY;
  prozor ??= izgradi();
  prikazi();
  prozor.showModal();
  document.documentElement.classList.add('lb-open');
  // Tipka „Natrag” zatvara fotografiju umjesto da napusti stranicu.
  history.pushState({ ...history.state, lightbox: true }, '');
  korakUPovijesti = true;
}

function sakrij() {
  if (prozor?.open) prozor.close();
  document.documentElement.classList.remove('lb-open');
  // Sidro iz prethodnog koraka povijesti zna nakon popstate ponovno pomaknuti stranicu.
  const okidac = otvorio;
  requestAnimationFrame(() => {
    if (!okidac?.isConnected || prozor?.open) return;
    if (location.hash) scrollTo({ top: visinaPrije, behavior: 'instant' });
    okidac.focus({ preventScroll: true });
  });
}

function zatvori() {
  if (korakUPovijesti) {
    korakUPovijesti = false;
    history.back(); // popstate zatvara
  } else sakrij();
}

addEventListener('popstate', () => {
  if (prozor?.open) {
    korakUPovijesti = false;
    sakrij();
  }
});

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
  let el = e.target.closest('a.foto-link, img.uvecaj');
  // Na tabletu tekst stoji preko naslovne fotografije: klik pokraj natpisa i dalje je klik na fotografiju.
  if (!el && e.target.matches('.scenic .frame')) {
    el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.matches('img.uvecaj'))
      ?? e.target.querySelector('figure img.uvecaj');
  }
  if (!el) return;
  e.preventDefault();
  otvori(el);
});
document.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches?.('img.uvecaj')) return;
  e.preventDefault();
  otvori(e.target);
});
