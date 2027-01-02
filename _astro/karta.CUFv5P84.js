/**
 * Karta Mimica: crta podlogu (podloga.json) na platno, postavlja oznake, filtre i popis.
 * Sav tekst je u HTML-u (src/pages/[lang]/[karta]/vodic.astro), ovdje je samo ponašanje.
 *
 * Koordinate podloge: Web Mercator, razina 20, pomaknut za x0/y0. Pogled je točka u sredini
 * pozornice (cx, cy) i razina zumiranja z, gdje je jedan piksel zaslona 2^(20 - z) jedinica.
 *
 * Pogled iz zraka ista je karta sa snimkom odozgo kao podlogom: koordinate su iste, pa oznake,
 * filtri, zumiranje i popis rade jednako. Snimku izrađuje scripts/karta-snimka.py.
 *
 * Pogled 3D ima svoj teren i kameru (karta-3d.js), koji se učitavaju tek kad ga gost odabere.
 * Oznake, filtri, popis i opisi i ondje su ovi isti.
 */
(() => {
  'use strict';
  const RAZINA = 20;
  const $ = (upit, od = document) => od.querySelector(upit);
  const $$ = (upit, od = document) => [...od.querySelectorAll(upit)];
  const ogranici = (v, od, do_) => Math.max(od, Math.min(v, do_));

  const pozornica = $('#pozornica');
  const platno = $('#platno');
  const olovka = platno.getContext('2d');
  const panel = $('#panel');
  const snimka = $('#snimka');
  const main = $('main');
  const x0 = 146744716;
  const y0 = 98216997;

  function uSvijet(sirina, duzina) {
    const k = 256 * 2 ** RAZINA;
    return [
      ((duzina + 180) / 360) * k - x0,
      ((1 - Math.asinh(Math.tan((sirina * Math.PI) / 180)) / Math.PI) / 2) * k - y0,
    ];
  }

  const oznake = $$('#oznake .oznaka').map((el) => {
    const ime = $('.ime', el);
    const [x, y] = uSvijet(+el.dataset.sirina, +el.dataset.duzina);
    // Putovi do plaža imaju i točke, od magistrale do mora.
    const polozaji = el.dataset.put?.split(' ').map((t) => t.split(',').map(Number));
    const put = polozaji?.map((t) => uSvijet(...t));
    return { el, polozaj: [+el.dataset.sirina, +el.dataset.duzina], polozaji, id: el.dataset.id, kat: el.dataset.kat, ime, naziv: el.getAttribute('aria-label'), x, y, put, izgradnja: 'izgradnja' in el.dataset, daleko: 'daleko' in el.dataset };
  });
  const kartaOpis = pozornica.getAttribute('aria-label');
  const clanci = new Map($$('article', panel).map((a) => [a.id, a]));
  const granice = [uSvijet(43.4225, 16.782), uSvijet(43.395, 16.832)];
  /** Rubovi snimke iz zraka (gore lijevo, dolje desno); isti okvir je u scripts/karta-snimka.py. */
  const SNIMKA = [uSvijet(43.4185, 16.791), uSvijet(43.3985, 16.824)];
  const SIRINA_SNIMKE = SNIMKA[1][0] - SNIMKA[0][0];
  const VISINA_SNIMKE = SNIMKA[1][1] - SNIMKA[0][1];
  /** Samo Mimice, bez Medića i Kršćana: početni prikaz na uskoj karti. */
  const MIMICE = [uSvijet(43.409, 16.805), uSvijet(43.401, 16.815)];
  const uOkviru = (t, [a, b]) => t.x >= a[0] && t.x <= b[0] && t.y >= a[1] && t.y <= b[1];
  /** Razine zumiranja: krajnje, za više mjesta odjednom, za jedno mjesto, za udaljeno mjesto i za imena. */
  const POGLEDI = {
    karta: { najmanje: 13.5, najvise: 20, obuhvat: 18.6, mjesto: 17, udaljeno: 15.5, imena: 15.5 },
    // Najmanja razina snimke ovisi o zaslonu (izmjeri).
    zrak: { najmanje: 14, najvise: 19.5, obuhvat: 18.6, mjesto: 17.5, udaljeno: 16, imena: 15.5 },
    // U 3D pogledu o udaljenosti kamere brine karta-3d.js.
    '3d': {},
  };

  let sirina = 0;
  let visina = 0;
  let cx = 0;
  let cy = 0;
  let z = 16;
  let pogled = 'karta';
  let filtar = '';
  let odabrano = '';
  let staze = null;
  let zakazano = false;
  /** Položaj gosta { x, y, tocnost }, tek kad ga sam zatraži. Ostaje u pregledniku. */
  let ja = null;
  /** 3D teren (karta-3d.js), tek kad ga gost prvi put otvori. */
  let teren = null;
  /** Pogled koji je gost zadnji odabrao; 3D se prikaže kad se učita, ako ga gost u međuvremenu nije napustio. */
  let trazeno = 'karta';

  const mobitel = () => getComputedStyle(panel).position === 'absolute';
  const mjerilo = () => 2 ** (z - RAZINA);
  /** Koliko pozornice odozdo pokriva list na mobitelu. */
  const pokriveno = () => (mobitel() ? Math.min(panel.offsetHeight, main.clientHeight * 0.75) : 0);

  // ---------- Podloga ----------

  /** Natpisi koji nisu mjesta s popisa: naselja, uvale i planina. */
  const NATPISI = [
    ['Mimice', 43.4021, 16.8094, 'naselje', 14, 17.2],
    ['Medići', 43.4024, 16.8003, 'naselje', 14, 17.2],
    ['Uvala Juto', 43.40405, 16.80722, 'more', 15.6, 20],
    ['Uvala Kutleša', 43.40285, 16.81335, 'more', 15.6, 20],
    ['Brački kanal', 43.3994, 16.8075, 'more', 13.5, 17],
    ['Omiška Dinara', 43.4128, 16.8075, 'planina', 13.5, 16.8],
    ['← Omiš 13 km', 43.40555, 16.7938, 'cesta', 14.6, 18],
    ['Makarska 24 km →', 43.40395, 16.8165, 'cesta', 14.6, 18],
  ].map(([tekst, sir, duz, vrsta, od, do_]) => {
    const [x, y] = uSvijet(sir, duz);
    return { tekst, x, y, vrsta, od, do_ };
  });
  // Vrsta ceste: boja, rub, širina na razini 17, najmanja širina, isprekidano.
  const CESTE = {
    t: { boja: '#7b8b57', sirina: 1.6, najmanje: 1.2, crtice: [6, 4] },
    p: { boja: '#b08a63', sirina: 1.8, najmanje: 1, crtice: [2.5, 2.5] },
    s: { boja: '#ffffff', rub: '#d8cbb2', sirina: 4, najmanje: 1.4 },
    u: { boja: '#ffffff', rub: '#cdbd9f', sirina: 7, najmanje: 2.4 },
    m: { boja: '#f6cf7c', rub: '#cf9b3c', sirina: 10, najmanje: 3.6 },
  };

  function putanja(tocke, u = new Path2D(), zatvori = false) {
    u.moveTo(tocke[0], tocke[1]);
    for (let i = 2; i < tocke.length; i += 2) u.lineTo(tocke[i], tocke[i + 1]);
    if (zatvori) u.closePath();
    return u;
  }

  function pripremi(podloga) {
    const plohe = (popis) => {
      const u = new Path2D();
      for (const ploha of popis) for (const prsten of ploha) putanja(prsten, u, true);
      return u;
    };
    const ceste = {};
    for (const [vrsta, , tocke] of podloga.ceste) putanja(tocke, (ceste[vrsta] ??= new Path2D()));
    staze = {
      kopno: plohe(podloga.kopno),
      suma: plohe(podloga.suma),
      plaza: plohe(podloga.plaza),
      groblje: plohe(podloga.groblje),
      zgrade: plohe(podloga.zgrade),
      ceste,
      ulice: spojiUlice(podloga.ceste),
    };
  }

  /** Imenovane ulice; najduži dio svake nosi natpis. */
  function spojiUlice(ceste) {
    const ulice = [];
    for (const [vrsta, ime, tocke] of ceste) {
      if (!ime || !'mu'.includes(vrsta)) continue;
      const duljine = [0];
      for (let i = 2; i < tocke.length; i += 2) {
        duljine.push(duljine.at(-1) + Math.hypot(tocke[i] - tocke[i - 2], tocke[i + 1] - tocke[i - 1]));
      }
      ulice.push({ ime, tocke, duljine, duljina: duljine.at(-1) });
    }
    return ulice.sort((a, b) => b.duljina - a.duljina);
  }

  function tockaNa({ tocke, duljine }, d) {
    let i = 1;
    while (i < duljine.length - 1 && duljine[i] < d) i++;
    const dio = (d - duljine[i - 1]) / (duljine[i] - duljine[i - 1] || 1);
    const j = i * 2;
    return [tocke[j - 2] + (tocke[j] - tocke[j - 2]) * dio, tocke[j - 1] + (tocke[j + 1] - tocke[j - 1]) * dio];
  }

  function natpis(tekst, x, y, boja, rub = '#fbf6ea') {
    olovka.strokeStyle = rub;
    olovka.lineWidth = 3.5;
    olovka.lineJoin = 'round';
    olovka.strokeText(tekst, x, y);
    olovka.fillStyle = boja;
    olovka.fillText(tekst, x, y);
  }

  function crtajUlice(k) {
    if (z < 15.8) return;
    olovka.font = `600 ${z >= 17.5 ? 12.5 : 11}px "Montserrat Variable", Arial, sans-serif`;
    const zauzeto = [];
    for (const ulica of staze.ulice) {
      const tekst = olovka.measureText(ulica.ime).width + 12;
      const duljina = ulica.duljina * k;
      const razmak = 420;
      for (let d = Math.min(duljina / 2, razmak / 2); d + tekst / 2 < duljina; d += razmak / 3) {
        if (d < tekst / 2) continue;
        const [x1, y1] = tockaNa(ulica, (d - tekst / 2) / k);
        const [x2, y2] = tockaNa(ulica, (d + tekst / 2) / k);
        const tetiva = Math.hypot(x2 - x1, y2 - y1) * k;
        const x = ((x1 + x2) / 2 - cx) * k + sirina / 2;
        const y = ((y1 + y2) / 2 - cy) * k + visina / 2;
        // Natpis stoji samo na gotovo ravnom dijelu, unutar zaslona i dalje od istog imena.
        if (tetiva < tekst * 0.97 || x < 0 || x > sirina || y < 0 || y > visina) continue;
        if (zauzeto.some((v) => Math.hypot(v.x - x, v.y - y) < (v.ime === ulica.ime ? razmak : 70))) continue;
        let kut = Math.atan2(y2 - y1, x2 - x1);
        if (Math.abs(kut) > Math.PI / 2) kut += Math.PI;
        olovka.save();
        olovka.translate(x, y);
        olovka.rotate(kut);
        natpis(ulica.ime, 0, 0.5, '#5d5341');
        olovka.restore();
        zauzeto.push({ x, y, ime: ulica.ime });
      }
    }
  }

  // ---------- Putovi do plaža ----------

  /** Uz filtre koji nemaju veze s dolaskom na plažu crta se samo odabrani put. */
  const vidljiviPutovi = () => oznake.filter((o) => o.put
    && (o.id === odabrano || (z >= 15 && ['', 'plaze', 'putovi', 'prijevoz'].includes(filtar))));

  function crtajPutove(k) {
    olovka.lineJoin = 'round';
    olovka.lineCap = 'round';
    // Odabrani put je zadnji, iznad ostalih.
    for (const o of vidljiviPutovi().sort((a, b) => (a.id === odabrano) - (b.id === odabrano))) {
      const debljina = o.id === odabrano ? 7 : 4;
      const crta = new Path2D();
      for (const [x, y] of o.put) crta.lineTo((x - cx) * k + sirina / 2, (y - cy) * k + visina / 2);
      olovka.strokeStyle = '#fff';
      olovka.lineWidth = debljina + 3;
      olovka.stroke(crta);
      olovka.strokeStyle = o.el.style.getPropertyValue('--boja');
      olovka.lineWidth = debljina;
      // Put koji se tek gradi je isprekidan.
      if (o.izgradnja) olovka.setLineDash([debljina * 1.6, debljina * 2]);
      olovka.stroke(crta);
      olovka.setLineDash([]);
    }
  }

  /** Put ispod prsta ili pokazivača (x, y na pozornici). */
  function putNa(x, y) {
    const k = mjerilo();
    const [tx, ty] = [cx + (x - sirina / 2) / k, cy + (y - visina / 2) / k];
    let najblizi = null;
    let najmanje = 14 / k;
    for (const o of vidljiviPutovi()) {
      for (let i = 1; i < o.put.length; i++) {
        const [[ax, ay], [bx, by]] = [o.put[i - 1], o.put[i]];
        const [dx, dy] = [bx - ax, by - ay];
        const dio = ogranici(((tx - ax) * dx + (ty - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const razmak = Math.hypot(tx - ax - dio * dx, ty - ay - dio * dy);
        if (razmak < najmanje) [najblizi, najmanje] = [o, razmak];
      }
    }
    return najblizi;
  }

  const MORE = '#112d39';

  function crtajSnimku() {
    const gustoca = platno.width / sirina;
    const k = mjerilo();
    olovka.setTransform(gustoca, 0, 0, gustoca, 0, 0);
    olovka.fillStyle = MORE;
    olovka.fillRect(0, 0, sirina, visina);
    if (!snimka.complete || !snimka.naturalWidth) return;
    olovka.imageSmoothingQuality = 'high';
    const x = (SNIMKA[0][0] - cx) * k + sirina / 2;
    const y = (SNIMKA[0][1] - cy) * k + visina / 2;
    olovka.drawImage(snimka, x, y, SIRINA_SNIMKE * k, VISINA_SNIMKE * k);
    crtajPutove(k);
    olovka.textAlign = 'center';
    olovka.textBaseline = 'middle';
    crtajNatpise(k);
  }

  function crtajPodlogu() {
    const gustoca = platno.width / sirina;
    const k = mjerilo();
    olovka.setTransform(gustoca, 0, 0, gustoca, 0, 0);
    olovka.fillStyle = '#b9dde2';
    olovka.fillRect(0, 0, sirina, visina);
    if (!staze) return;
    const g = gustoca * k;
    olovka.setTransform(g, 0, 0, g, gustoca * (sirina / 2 - cx * k), gustoca * (visina / 2 - cy * k));
    olovka.lineJoin = 'round';
    olovka.lineCap = 'round';
    const ispuni = (u, boja, rub, debljina = 1) => {
      olovka.fillStyle = boja;
      olovka.fill(u);
      if (!rub) return;
      olovka.strokeStyle = rub;
      olovka.lineWidth = debljina / k;
      olovka.stroke(u);
    };
    ispuni(staze.kopno, '#f8f1e1', '#8dbcc4', 1.5);
    ispuni(staze.suma, '#dfe7c8');
    ispuni(staze.plaza, '#f5dd9f', '#dfbd6a');
    ispuni(staze.groblje, '#d8dfcb', '#b5bfa3');
    if (z >= 15) ispuni(staze.zgrade, '#e8d5bf', z >= 16.5 ? '#cdb497' : null, 0.8);
    const debljina = (v) => Math.max(v.najmanje, v.sirina * 2 ** (0.75 * (z - 17)));
    const potez = (u, boja, d, crtice = []) => {
      olovka.setLineDash(crtice.map((c) => c / k));
      olovka.strokeStyle = boja;
      olovka.lineWidth = d / k;
      olovka.stroke(u);
    };
    const vidljive = Object.entries(CESTE).filter(([v]) => staze.ceste[v] && (z >= 14.6 || v === 'm' || v === 't'));
    for (const [v, c] of vidljive) if (c.rub) potez(staze.ceste[v], c.rub, debljina(c) + 1.8);
    for (const [v, c] of vidljive) potez(staze.ceste[v], c.boja, debljina(c), c.crtice);
    olovka.setLineDash([]);

    olovka.setTransform(gustoca, 0, 0, gustoca, 0, 0);
    olovka.textAlign = 'center';
    olovka.textBaseline = 'middle';
    crtajPutove(k);
    crtajUlice(k);
    crtajNatpise(k);
  }

  /** Na snimci su natpisi bijeli s tamnim rubom. */
  function crtajNatpise(k) {
    const izZraka = pogled === 'zrak';
    for (const n of NATPISI) {
      if (z < n.od || z > n.do_) continue;
      const x = (n.x - cx) * k + sirina / 2;
      const y = (n.y - cy) * k + visina / 2;
      const [pismo, boja, rub] = {
        more: ['italic 600 19px "Cormorant Garamond Variable", Georgia, serif', '#22606f', '#cfe8eb'],
        cesta: ['700 12px "Montserrat Variable", Arial, sans-serif', '#855c12'],
        planina: ['700 20px "Cormorant Garamond Variable", Georgia, serif', '#55663a'],
        naselje: ['700 27px "Cormorant Garamond Variable", Georgia, serif', '#112f49'],
      }[n.vrsta];
      olovka.font = pismo;
      if (izZraka) natpis(n.tekst, x, y, '#fff', '#0b2537c0');
      else natpis(n.tekst, x, y, boja, rub);
    }
  }

  // ---------- Oznake ----------

  function postaviOznake() {
    const k = mjerilo();
    const na3D = pogled === '3d';
    const vidljive = oznake.filter((o) => !filtar || o.kat === filtar);
    const skupine = [];
    for (const o of oznake) o.el.hidden = true;
    // Odabrana oznaka uvijek ostaje samostalna, ostale se skupljaju kad bi se preklapale.
    for (const o of [...vidljive].sort((a, b) => (b.id === odabrano) - (a.id === odabrano))) {
      const tocka = na3D ? teren.naZaslonu(o.polozaj) : { x: (o.x - cx) * k + sirina / 2, y: (o.y - cy) * k + visina / 2 };
      if (!tocka) continue;
      const { x, y } = tocka;
      const blizu = skupine.find((s) => s.clanovi[0].id !== odabrano && Math.hypot(s.x - x, s.y - y) < 38);
      if (blizu) blizu.clanovi.push(o);
      else skupine.push({ x, y, clanovi: [o] });
    }
    const zauzeto = skupine.map((s) => [s.x - 20, s.y - 46, s.x + 20, s.y]);
    const sudar = (a) => zauzeto.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
    for (const { x, y, clanovi } of skupine) {
      const [o] = clanovi;
      const skupina = clanovi.length > 1;
      o.el.hidden = x < -30 || x > sirina + 30 || y < -10 || y > visina + 60;
      if (o.el.hidden) continue;
      o.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      o.el.classList.toggle('skupina', skupina);
      o.el.classList.toggle('odabrana', o.id === odabrano);
      $('b', o.el).textContent = skupina ? clanovi.length : '';
      o.clanovi = clanovi;
      const imena = clanovi.map((c) => c.naziv);
      o.el.setAttribute('aria-label', skupina ? $('#oznake').dataset.skupina + imena.join(', ') : imena[0]);
      o.ime.hidden = skupina;
      if (skupina) continue;
      o.sirinaImena ??= o.ime.offsetWidth;
      const pola = o.sirinaImena / 2;
      // Ime puta stoji iznad oznake, da ne pokrije crtu.
      const vrh = o.put ? y - 53 - o.ime.offsetHeight : y;
      const okvir = [x - pola - 3, vrh + 1, x + pola + 3, vrh + 25];
      o.ime.hidden = o.id !== odabrano && ((!na3D && z < POGLEDI[pogled].imena) || sudar(okvir));
      if (!o.ime.hidden) zauzeto.push(okvir);
    }
  }

  function postaviMene() {
    const el = $('#ja');
    const tocka = ja && pogled === '3d' ? teren.naZaslonu(ja.polozaj) : null;
    el.hidden = !ja || (pogled === '3d' && !tocka);
    if (el.hidden) return;
    if (tocka) {
      el.style.transform = `translate(${tocka.x}px, ${tocka.y}px)`;
      $('i', el).style.width = $('i', el).style.height = 0;
      return;
    }
    const k = mjerilo();
    el.style.transform = `translate(${(ja.x - cx) * k + sirina / 2}px, ${(ja.y - cy) * k + visina / 2}px)`;
    $('i', el).style.width = $('i', el).style.height = `${2 * ja.tocnost * k}px`;
  }

  /** Pogled ostaje na snimci. Kad je niža od zaslona, drži se gornjeg ruba, a ispod nje je more. */
  function zadrziSnimku() {
    const k = mjerilo();
    const [[lijevo, gore], [desno, dolje]] = SNIMKA;
    const [polaX, polaY] = [sirina / 2 / k, visina / 2 / k];
    cx = ogranici(cx, lijevo + polaX, Math.max(lijevo + polaX, desno - polaX));
    cy = ogranici(cy, gore + polaY, Math.max(gore + polaY, dolje - polaY + pokriveno() / k));
  }

  /** Oznake nakon svakog crtanja terena. */
  function nacrtano3D() {
    if (pogled !== '3d') return;
    postaviOznake();
    postaviMene();
  }

  function crtaj() {
    if (pogled === '3d') {
      const letovi = $('#letovi').offsetHeight;
      const [filtriVisina, dno] = [$('#filtri').offsetHeight, mobitel() ? pokriveno() : 0];
      teren.slobodno(filtriVisina, dno + letovi);
      for (const o of oznake) {
        o.traka?.(['', 'plaze', 'putovi', 'prijevoz'].includes(filtar) || o.id === odabrano, o.id === odabrano);
      }
      return teren.crtaj();
    }
    if (zakazano) return;
    zakazano = true;
    requestAnimationFrame(() => {
      zakazano = false;
      if (!sirina || !visina || pogled === '3d') return;
      if (pogled === 'zrak') {
        zadrziSnimku();
        crtajSnimku();
      } else {
        cx = ogranici(cx, granice[0][0], granice[1][0]);
        cy = ogranici(cy, granice[0][1], granice[1][1]);
        crtajPodlogu();
      }
      postaviOznake();
      postaviMene();
      $('[data-radnja="blize"]').disabled = z >= POGLEDI[pogled].najvise;
      $('[data-radnja="dalje"]').disabled = z <= POGLEDI[pogled].najmanje;
    });
  }

  function zumiraj(razlika, x = sirina / 2, y = (visina - pokriveno()) / 2) {
    if (pogled === '3d') {
      teren.zaustavi();
      return teren.zumiraj(2 ** (-razlika / 2));
    }
    const prije = 1 / mjerilo();
    z = ogranici(z + razlika, POGLEDI[pogled].najmanje, POGLEDI[pogled].najvise);
    const poslije = 1 / mjerilo();
    cx += (x - sirina / 2) * (prije - poslije);
    cy += (y - visina / 2) * (prije - poslije);
    crtaj();
  }

  /** Prikazuje zadane oznake u vidljivom dijelu karte. */
  function obuhvati(popis, najvise = POGLEDI[pogled].obuhvat) {
    if (!popis.length) return;
    if (pogled === '3d') {
      oznaciLet();
      crtaj();
      return teren.obuhvati(popis.map((o) => o.polozaj));
    }
    const xs = popis.map((o) => o.x);
    const ys = popis.map((o) => o.y);
    const [l, d, g, dn] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const dolje = pokriveno() + 45;
    const gore = 125;
    // Gumbi za zumiranje.
    const desno = 45;
    const omjer = Math.min((sirina - 110 - desno) / (d - l || 1), Math.max(visina - gore - dolje, 80) / (dn - g || 1));
    z = ogranici(RAZINA + Math.log2(omjer), POGLEDI[pogled].najmanje, najvise);
    cx = (l + d) / 2 + desno / 2 / mjerilo();
    cy = (g + dn) / 2 + (dolje - gore) / 2 / mjerilo();
    crtaj();
  }

  const tockePuta = (o) => (o.put ?? [[o.x, o.y]]).map(([x, y], i) => ({ x, y, polozaj: o.polozaji?.[i] ?? o.polozaj }));

  /** Bez filtra: Mimice i Medići, a na uskoj karti samo Mimice. S filtrom: ta mjesta, a ako ih nema, i udaljena. */
  function pocetniPogled(sve = false) {
    const popis = oznake.filter((o) => !filtar || o.kat === filtar);
    const blizu = popis.filter((o) => !o.daleko);
    if (pogled === '3d' && !filtar) {
      oznaciLet('sve');
      crtaj();
      return teren.pogledaj('sve');
    }
    if (!sve && !filtar && sirina < 600) return obuhvati(blizu.filter((o) => uOkviru(o, MIMICE)));
    if (filtar === 'putovi') return obuhvati(popis.flatMap(tockePuta));
    obuhvati(filtar === 'staze' || !blizu.length ? popis : blizu);
  }

  // ---------- Panel ----------

  function otvoriPopis(otvoren) {
    main.classList.toggle('otvoren', otvoren);
    $('#rucka').setAttribute('aria-expanded', otvoren);
  }

  const adresa = (sidro) => (sidro ? `#${sidro}` : location.pathname + location.search);

  function sakrijMjesto() {
    clanci.get(odabrano).hidden = true;
    odabrano = '';
    main.classList.remove('mjesto');
    crtaj();
  }

  function zatvoriMjesto() {
    if (!odabrano) return;
    sakrijMjesto();
    // Mjesto otvoreno na karti ima svoj korak u povijesti preglednika; popstate ga više ne nalazi otvorenog.
    if (history.state?.mjesto) history.back();
    else history.replaceState(null, '', adresa(''));
  }

  function natragNaPopis() {
    const veza = $(`#popis a[href="#${odabrano}"]`);
    sakrijMjesto();
    otvoriPopis(true);
    veza.focus();
  }

  /** Prvo otvoreno mjesto dodaje korak u povijest, pa tipka za natrag vraća na popis. */
  function odaberi(id, izAdrese = false) {
    if (!izAdrese) {
      if (odabrano) history.replaceState(history.state, '', adresa(id));
      else {
        history.replaceState(null, '', adresa(''));
        history.pushState({ mjesto: true }, '', adresa(id));
      }
    }
    const prethodno = clanci.get(odabrano);
    if (prethodno) prethodno.hidden = true;
    odabrano = id;
    const clanak = clanci.get(id);
    clanak.hidden = false;
    main.classList.add('mjesto');
    panel.scrollTop = 0;
    $('h2', clanak).focus({ preventScroll: true });
    const o = oznake.find((v) => v.id === id);
    if (filtar && o.kat !== filtar) postaviFiltar('');
    srediMjesto();
  }

  /** Odabrano mjesto u sredinu slobodnog dijela karte. */
  function srediMjesto() {
    const o = oznake.find((v) => v.id === odabrano);
    if (o.put || pogled === '3d') return obuhvati(tockePuta(o));
    z = Math.max(z, POGLEDI[pogled][o.daleko ? 'udaljeno' : 'mjesto']);
    cx = o.x;
    cy = o.y + (pokriveno() / 2 - 20) / mjerilo();
    crtaj();
  }

  function postaviFiltar(novi) {
    filtar = novi;
    for (const b of $$('[data-filtar]')) {
      const da = b.dataset.filtar === novi;
      b.setAttribute('aria-pressed', da);
      if (da) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
    let broj = 0;
    for (const s of $$('#popis section')) {
      s.hidden = !!novi && s.dataset.kat !== novi;
      if (!s.hidden) broj += $$('li', s).length;
    }
    $('#rucka b').textContent = broj;
  }

  function filtriraj(novi) {
    zatvoriMjesto();
    postaviFiltar(novi);
    panel.scrollTop = 0;
    pocetniPogled();
  }

  /** Mijenja samo podlogu: filtar i odabrano mjesto ostaju. */
  function postaviPogled(koji) {
    trazeno = koji;
    if (koji === '3d' && !teren) return ucitajTeren();
    if (koji === pogled) return prikaziPoruku();
    const s3D = pogled === '3d';
    pogled = koji;
    const izZraka = koji === 'zrak';
    main.classList.toggle('trodim', koji === '3d');
    teren?.ukljuci(koji === '3d');
    if (koji === '3d') {
      for (const b of $$('[data-pogled]')) b.setAttribute('aria-pressed', b.dataset.pogled === koji);
      main.classList.remove('iz-zraka');
      pozornica.setAttribute('aria-label', pozornica.dataset.opis3d);
      prikaziPoruku(pozornica.dataset[matchMedia('(pointer: fine)').matches ? 'uputaMis' : 'uputaPrsti']);
      for (const g of ['blize', 'dalje']) $(`[data-radnja="${g}"]`).disabled = false;
      teren.pogledaj('sve', true);
      oznaciLet('sve');
      if (odabrano) srediMjesto();
      else if (filtar) pocetniPogled();
      return crtaj();
    }
    for (const b of $$('[data-pogled]')) b.setAttribute('aria-pressed', b.dataset.pogled === koji);
    main.classList.toggle('iz-zraka', izZraka);
    pozornica.setAttribute('aria-label', izZraka ? pozornica.dataset.snimkaOpis : kartaOpis);
    if (izZraka) snimka.loading = 'eager';
    prikaziPoruku();
    // Isti dio karte ostaje na zaslonu.
    z = ogranici(z, POGLEDI[pogled].najmanje, POGLEDI[pogled].najvise);
    if (s3D && odabrano) return srediMjesto();
    if (s3D) return pocetniPogled();
    crtaj();
  }

  // ---------- 3D ----------

  const bezKretanja = matchMedia('(prefers-reduced-motion: reduce)');
  let ucitavanje = false;

  const ucitajSliku = async (src) => {
    const slika = new Image();
    slika.src = src;
    await slika.decode();
    return slika;
  };
  const ucitajSkriptu = (src) => new Promise((uspjeh, neuspjeh) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = uspjeh;
    s.onerror = () => {
      s.remove();
      neuspjeh(new Error(src));
    };
    document.head.append(s);
  });

  /** Oko 3,5 MB, zato tek na dodir gumba „3D”. */
  async function ucitajTeren() {
    prikaziPoruku(pozornica.dataset.ucitavam3d, true);
    if (ucitavanje) return;
    ucitavanje = true;
    const gumb = $('[data-pogled="3d"]');
    gumb.setAttribute('aria-busy', 'true');
    try {
      const adrese = Object.fromEntries($$('link[data-3d]').map((l) => [l.dataset['3d'], l.href]));
      const [modul, visine, blizu, sire] = await Promise.all([
        import(adrese.teren),
        fetch(adrese.visine).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))),
        ucitajSliku(adrese.blizu),
        ucitajSliku(adrese.sire),
        window.THREE ?? ucitajSkriptu(adrese.three),
      ]);
      const novi = modul.napravi(window.THREE, { pozornica, visine, blizu, sire, mirno: bezKretanja.matches, nacrtano: nacrtano3D });
      for (const o of oznake) if (o.polozaji) o.traka = novi.dodajPut(o.polozaji, o.izgradnja);
      novi.velicina(sirina, visina);
      teren = novi;
      if (trazeno === '3d') postaviPogled('3d');
    } catch (greska) {
      console.error(greska);
      if (trazeno === '3d') prikaziPoruku(pozornica.dataset.greska3d);
      trazeno = pogled;
    } finally {
      ucitavanje = false;
      gumb.removeAttribute('aria-busy');
    }
  }

  function oznaciLet(koji = '') {
    for (const b of $$('[data-let]')) b.setAttribute('aria-pressed', b.dataset.let === koji);
  }

  function odleti(gumb) {
    zatvoriMjesto();
    oznaciLet(gumb.dataset.let);
    gumb.scrollIntoView({ block: 'nearest', inline: 'center' });
    crtaj();
    teren.pogledaj(gumb.dataset.let);
  }

  const greske = { karta: '', zrak: '', '3d': '' };
  let gasenjePoruke = 0;
  /** Kratka obavijest, a bez nje greška podloge ako je ima. */
  function prikaziPoruku(kratka = '', ostaje = false) {
    clearTimeout(gasenjePoruke);
    $('#poruka').textContent = kratka || greske[pogled];
    if (kratka && !ostaje) gasenjePoruke = setTimeout(prikaziPoruku, 6000);
  }

  // ---------- Gdje sam ja ----------

  let pracenje = null;
  let trebaSrediti = false;

  function prikaziMene() {
    trebaSrediti = false;
    $('[data-radnja="gdje-sam"]').removeAttribute('aria-busy');
    if (!uOkviru(ja, pogled === 'karta' ? granice : SNIMKA)) return prikaziPoruku($('#poruka').dataset.daleko);
    prikaziPoruku();
    if (pogled === '3d') return obuhvati([ja]);
    z = Math.max(z, POGLEDI[pogled].mjesto);
    cx = ja.x;
    cy = ja.y + pokriveno() / 2 / mjerilo();
    crtaj();
  }

  function gdjeSam() {
    const { nedopusteno, nepoznato } = $('#poruka').dataset;
    if (!navigator.geolocation) return prikaziPoruku(nepoznato);
    if (ja) return prikaziMene();
    trebaSrediti = true;
    $('[data-radnja="gdje-sam"]').setAttribute('aria-busy', 'true');
    if (pracenje !== null) return;
    pracenje = navigator.geolocation.watchPosition(({ coords }) => {
      const [x, y] = uSvijet(coords.latitude, coords.longitude);
      // Koliko jedinica podloge ima metar na ovoj širini.
      const metar = (256 * 2 ** RAZINA) / (40075016.7 * Math.cos((coords.latitude * Math.PI) / 180));
      ja = { x, y, polozaj: [coords.latitude, coords.longitude], tocnost: coords.accuracy * metar };
      if (trebaSrediti) prikaziMene();
      else crtaj();
    }, (greska) => {
      // Kratak prekid signala ne briše zadnji poznati položaj.
      if (ja && greska.code !== greska.PERMISSION_DENIED) return;
      navigator.geolocation.clearWatch(pracenje);
      pracenje = null;
      ja = null;
      trebaSrediti = false;
      $('[data-radnja="gdje-sam"]').removeAttribute('aria-busy');
      prikaziPoruku(greska.code === greska.PERMISSION_DENIED ? nedopusteno : nepoznato);
      crtaj();
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 });
  }

  // ---------- Događaji ----------

  const prsti = new Map();
  let povuceno = false;
  let pocetak = [0, 0];
  let razmakPrstiju = 0;

  /** U 3D pogledu desna tipka miša okreće teren. */
  let desna = false;

  pozornica.addEventListener('contextmenu', (e) => {
    if (pogled === '3d') e.preventDefault();
  });
  pozornica.addEventListener('pointerdown', (e) => {
    desna = pogled === '3d' && e.button === 2;
    if (e.button && !desna) return;
    if (pogled === '3d') teren.zaustavi();
    if (!prsti.size) {
      povuceno = false;
      pocetak = [e.clientX, e.clientY];
    }
    prsti.set(e.pointerId, [e.clientX, e.clientY]);
    razmakPrstiju = 0;
  });
  pozornica.addEventListener('pointermove', (e) => {
    const prije = prsti.get(e.pointerId);
    if (!prije) return;
    prsti.set(e.pointerId, [e.clientX, e.clientY]);
    if (!povuceno && Math.hypot(e.clientX - pocetak[0], e.clientY - pocetak[1]) < 5) return;
    if (!povuceno) {
      povuceno = true;
      pozornica.setPointerCapture(e.pointerId);
    }
    if (pogled === '3d') {
      oznaciLet();
      const drugi = [...prsti].find(([id]) => id !== e.pointerId)?.[1];
      return teren.povuci(prije, [e.clientX, e.clientY], drugi, desna);
    }
    if (prsti.size === 2) {
      const [a, b] = [...prsti.values()];
      const razmak = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const okvir = pozornica.getBoundingClientRect();
      if (razmakPrstiju) {
        zumiraj(Math.log2(razmak / razmakPrstiju), (a[0] + b[0]) / 2 - okvir.left, (a[1] + b[1]) / 2 - okvir.top);
      }
      razmakPrstiju = razmak;
    }
    // S dva prsta svaki pomiče kartu za polovicu, pa prati njihovu sredinu.
    const dio = 1 / prsti.size / mjerilo();
    cx -= (e.clientX - prije[0]) * dio;
    cy -= (e.clientY - prije[1]) * dio;
    crtaj();
  });
  for (const vrsta of ['pointerup', 'pointercancel']) {
    addEventListener(vrsta, (e) => {
      const bio = prsti.delete(e.pointerId);
      razmakPrstiju = 0;
      if (bio && pogled === '3d' && !prsti.size) teren.pusti();
    });
  }
  // Klik nakon povlačenja nije odabir.
  pozornica.addEventListener('click', (e) => {
    if (povuceno && e.detail) {
      povuceno = false;
      e.stopPropagation();
    }
  }, true);
  pozornica.addEventListener('wheel', (e) => {
    e.preventDefault();
    const okvir = pozornica.getBoundingClientRect();
    const korak = e.deltaMode ? e.deltaY * 20 : e.deltaY;
    zumiraj(ogranici(-korak / 240, -0.8, 0.8), e.clientX - okvir.left, e.clientY - okvir.top);
  }, { passive: false });
  pozornica.addEventListener('dblclick', (e) => {
    if (e.target.closest('button')) return;
    const okvir = pozornica.getBoundingClientRect();
    zumiraj(1, e.clientX - okvir.left, e.clientY - okvir.top);
  });

  document.addEventListener('click', (e) => {
    const jezici = $('.jezici');
    if (!jezici.contains(e.target)) jezici.open = false;
    const veza = e.target.closest('#popis a');
    if (veza) {
      e.preventDefault();
      odaberi(veza.hash.slice(1));
      return;
    }
    const gumb = e.target.closest('button');
    if (!gumb) {
      if (pozornica.contains(e.target)) {
        const okvir = pozornica.getBoundingClientRect();
        const put = pogled !== '3d' && putNa(e.clientX - okvir.left, e.clientY - okvir.top);
        if (put) return odaberi(put.id);
        zatvoriMjesto();
        otvoriPopis(false);
      }
      return;
    }
    if (gumb.id === 'rucka') return otvoriPopis(!main.classList.contains('otvoren'));
    if ('filtar' in gumb.dataset) return filtriraj(gumb.dataset.filtar);
    if (gumb.dataset.let) return odleti(gumb);
    if (gumb.dataset.pogled) return postaviPogled(gumb.dataset.pogled);
    if (gumb.classList.contains('oznaka')) {
      const o = oznake.find((v) => v.el === gumb);
      if (o.clanovi.length > 1) {
        if (pogled === '3d') {
          oznaciLet();
          return teren.obuhvati(o.clanovi.map((c) => c.polozaj), true);
        }
        // Skupina se otvara približavanjem; mjesta na istoj točki razdvaja najveće zumiranje.
        return obuhvati(o.clanovi, POGLEDI[pogled].najvise);
      }
      return odaberi(gumb.dataset.id);
    }
    switch (gumb.dataset.radnja) {
      case 'blize': return zumiraj(1);
      case 'dalje': return zumiraj(-1);
      case 'okreni': return teren.okreni();
      case 'gdje-sam': return gdjeSam();
      case 'sve':
        filtriraj('');
        return pocetniPogled(true);
      case 'zatvori':
        zatvoriMjesto();
        return otvoriPopis(false);
      case 'popis': {
        const korak = history.state?.mjesto;
        natragNaPopis();
        if (korak) history.back();
        else history.replaceState(null, '', adresa(''));
        return;
      }
    }
  });

  addEventListener('pointerdown', () => document.body.classList.remove('tipkovnica'), true);
  document.addEventListener('keydown', (e) => {
    document.body.classList.add('tipkovnica');
    if (e.key === 'Escape') {
      $('.jezici').open = false;
      zatvoriMjesto();
      return;
    }
    if (panel.contains(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const smjer = { ArrowLeft: [-90, 0], ArrowRight: [90, 0], ArrowUp: [0, -90], ArrowDown: [0, 90] }[e.key];
    if (smjer && pogled === '3d') {
      teren.pomakni(-smjer[0], -smjer[1]);
      e.preventDefault();
    } else if (smjer) {
      cx += smjer[0] / mjerilo();
      cy += smjer[1] / mjerilo();
      crtaj();
      e.preventDefault();
    } else if (e.key === '+' || e.key === '=') zumiraj(1);
    else if (e.key === '-') zumiraj(-1);
  });

  // Filtri su u jednom redu: povlače se prstom, a kotačićem se pomiču u stranu.
  const filtri = $('#filtri');
  const klizaci = [filtri, $('#letovi')];
  function rubFiltara() {
    // Red koji ne stane u širinu mora primati dodir: Safari na iPhoneu inače ne pomiče ni gumbe u njemu.
    for (const red of klizaci) red.classList.toggle('klizi', red.scrollWidth > red.clientWidth);
    filtri.classList.toggle('ima-lijevo', filtri.scrollLeft > 4);
    filtri.classList.toggle('ima-desno', filtri.scrollLeft + filtri.clientWidth < filtri.scrollWidth - 4);
  }
  filtri.addEventListener('scroll', rubFiltara, { passive: true });
  filtri.addEventListener('wheel', (e) => {
    if (e.deltaX || filtri.scrollWidth <= filtri.clientWidth) return;
    e.preventDefault();
    filtri.scrollLeft += e.deltaMode ? e.deltaY * 20 : e.deltaY;
  }, { passive: false });

  function izmjeri() {
    sirina = pozornica.clientWidth;
    visina = pozornica.clientHeight;
    const gustoca = Math.min(devicePixelRatio || 1, 2.5);
    platno.width = Math.round(sirina * gustoca);
    platno.height = Math.round(visina * gustoca);
    // Snimka uvijek ispunjava širinu; na uskom zaslonu smije biti niža od njega da stanu Mimice i Medići.
    const ispuna = Math.min(visina / VISINA_SNIMKE, sirina / (SIRINA_SNIMKE * 0.68));
    POGLEDI.zrak.najmanje = RAZINA + Math.log2(Math.max(sirina / SIRINA_SNIMKE, ispuna) || 1);
    if (pogled === 'zrak') z = Math.max(z, POGLEDI.zrak.najmanje);
    rubFiltara();
    if (sirina) teren?.velicina(sirina, visina);
    crtaj();
  }
  // „letovi” se pojave tek u 3D pogledu, pa se i redovi mjere zasebno.
  const mjeraRedova = new ResizeObserver(rubFiltara);
  for (const red of klizaci) mjeraRedova.observe(red);
  let izmjereno = false;
  new ResizeObserver(() => {
    izmjeri();
    if (izmjereno || !sirina) return;
    izmjereno = true;
    if (!odabrano) pocetniPogled();
  }).observe(pozornica);

  /** #juto otvara mjesto, #hrana filtar, #iz-zraka snimku, #3d teren. */
  function izSidra() {
    const sidro = decodeURIComponent(location.hash.slice(1));
    if (clanci.has(sidro)) {
      if (sidro !== odabrano) odaberi(sidro, true);
    } else if (sidro === 'iz-zraka') postaviPogled('zrak');
    else if (sidro === '3d') postaviPogled('3d');
    else if ($$('[data-filtar]').some((b) => sidro && b.dataset.filtar === sidro)) filtriraj(sidro);
  }
  main.classList.add('radi');
  izmjeri();
  pocetniPogled();
  izSidra();
  addEventListener('hashchange', izSidra);
  // Tipka za natrag na mobitelu: s otvorenog mjesta na popis.
  addEventListener('popstate', () => {
    if (odabrano && !clanci.has(decodeURIComponent(location.hash.slice(1)))) natragNaPopis();
  });

  fetch($('#podloga').href)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((podloga) => {
      pripremi(podloga);
      crtaj();
    })
    .catch(() => {
      greske.karta = $('#poruka').dataset.greska;
      prikaziPoruku();
    });
  snimka.addEventListener('load', crtaj);
  snimka.addEventListener('error', () => {
    greske.zrak = $('#poruka').dataset.greskaSnimke;
    prikaziPoruku();
  });
  document.fonts?.ready.then(() => {
    for (const o of oznake) o.sirinaImena = undefined;
    rubFiltara();
    crtaj();
  });
})();
