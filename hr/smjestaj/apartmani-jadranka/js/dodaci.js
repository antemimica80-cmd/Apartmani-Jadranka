// Dodaci uz preseljenu stranicu Apartmana Jadranka. Sve ostalo (izgled, tekstovi, kalendar)
// ostaje u izvornim datotekama; bez ove datoteke stranica radi kao prije.
//
//  1. ?jezik=de  otvara stranicu na jeziku s kojeg gost dolazi s Mimice.hr
//  2. Google Analytics tek uz pristanak (isti odgovor vrijedi i na ostatku stranice)
//  3. izvan domene mimice.hr upiti se ne šalju (testni pregled)
//  4. poveznice „Postavke kolačića” i „Mimice.hr” u podnožju
(function () {
  var ANALITIKA = 'G-CR2MEZJY6G';
  var DOMENA = 'mimice.hr';
  var KLJUC = 'pristanak';
  var GODINA = 365 * 24 * 60 * 60;
  var prava = location.hostname === DOMENA;

  var T = {
    hr: { naslov: 'Kolačići, ali ne oni s bademima', tekst: 'Smijemo li brojati posjete uz Google Analytics? Tako vidimo što vam na stranici koristi. Bez vašeg pristanka ništa se ne uključuje.', da: 'Može, brojite', ne: 'Ne, hvala', vise: 'Više o privatnosti', postavke: 'Postavke kolačića', proba: 'Ovo je testna stranica, upit nije poslan.' },
    en: { naslov: 'Cookies, but not the almond kind', tekst: 'May we count visits with Google Analytics? It shows us which pages are useful to you. Nothing is switched on without your consent.', da: 'Fine, count me', ne: 'No, thanks', vise: 'More about privacy', postavke: 'Cookie settings', proba: 'This is a test page, your inquiry was not sent.' },
    de: { naslov: 'Cookies, aber leider ohne Mandeln', tekst: 'Dürfen wir Besuche mit Google Analytics zählen? So sehen wir, was Ihnen auf der Seite hilft. Ohne Ihre Einwilligung wird nichts eingeschaltet.', da: 'Ja, gern zählen', ne: 'Nein, danke', vise: 'Mehr zum Datenschutz', postavke: 'Cookie-Einstellungen', proba: 'Dies ist eine Testseite, Ihre Anfrage wurde nicht gesendet.' },
    pl: { naslov: 'Ciasteczka, ale nie te z migdałami', tekst: 'Czy możemy liczyć odwiedziny za pomocą Google Analytics? Dzięki temu widzimy, co się wam przydaje. Bez waszej zgody nic się nie włącza.', da: 'Tak, liczcie', ne: 'Nie, dziękuję', vise: 'Więcej o prywatności', postavke: 'Ustawienia cookies', proba: 'To strona testowa, zapytanie nie zostało wysłane.' },
    cs: { naslov: 'Cookies, ale ne ty s mandlemi', tekst: 'Smíme počítat návštěvy pomocí Google Analytics? Vidíme tak, co vám na stránce pomáhá. Bez vašeho souhlasu se nic nezapne.', da: 'Ano, počítejte', ne: 'Ne, děkuji', vise: 'Více o soukromí', postavke: 'Nastavení cookies', proba: 'Toto je testovací stránka, poptávka nebyla odeslána.' }
  };

  // Jezik se upisuje prije nego što i18n.js postavi tekstove.
  var adresa = new URL(location.href);
  var trazeni = adresa.searchParams.get('jezik');
  if (T[trazeni]) {
    try { localStorage.setItem('jadranka-lang', trazeni); } catch (e) { /* ostaje jezik stranice */ }
    adresa.searchParams.delete('jezik');
    history.replaceState(null, '', adresa);
  }
  function tekst() { return T[window.Jadranka.getLang()] || T.hr; }

  function procitaj() {
    try {
      var z = JSON.parse(localStorage.getItem(KLJUC) || '{}');
      return Date.now() - z.kada < GODINA * 1000 ? z.odgovor : undefined;
    } catch (e) { return undefined; }
  }

  function obrisiKolacice() {
    document.cookie.split('; ').forEach(function (par) {
      var ime = par.split('=')[0];
      if (!/^_ga(_|$)/.test(ime)) return;
      ['', '; domain=' + location.hostname].forEach(function (d) { document.cookie = ime + '=; path=/; max-age=0' + d; });
    });
  }

  var ukljuceno = false;
  function primijeni(odgovor) {
    window['ga-disable-' + ANALITIKA] = !(prava && odgovor === 'da');
    if (!prava || odgovor !== 'da') { obrisiKolacice(); return; }
    if (ukljuceno) return;
    ukljuceno = true;
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('js', new Date());
    gtag('config', ANALITIKA, { cookie_expires: GODINA, allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ANALITIKA;
    document.head.appendChild(s);
  }

  var STIL =
    '.pristanak{position:fixed;z-index:90;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));max-width:420px;margin-left:auto;padding:18px 20px 20px;background:var(--color-white);color:var(--color-text);border:1px solid var(--color-sand-dark);border-radius:var(--radius-lg);box-shadow:var(--shadow-soft)}' +
    '.pristanak[hidden]{display:none}.pristanak:focus{outline:none}' +
    '.pristanak h2{font-family:var(--font-display);font-size:1.35rem;font-weight:600;line-height:1.2;color:var(--color-sea-deep);margin-bottom:6px}' +
    '.pristanak p{font-size:.92rem;line-height:1.5}.pristanak a{text-decoration:underline}' +
    '.pristanak div{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}' +
    '.pristanak button{min-height:44px;padding:6px 10px;border:1px solid var(--color-sea-deep);border-radius:var(--radius);background:none;color:var(--color-sea-deep);font:500 .9rem/1.2 var(--font-body);cursor:pointer}' +
    '.pristanak button:hover{background:var(--color-sea-deep);color:var(--color-white)}' +
    '@media print{.pristanak{display:none}}';

  function pristanak() {
    var stil = document.createElement('style');
    stil.textContent = STIL;
    document.head.appendChild(stil);

    var okvir = document.createElement('section');
    okvir.className = 'pristanak';
    okvir.tabIndex = -1;
    okvir.setAttribute('aria-labelledby', 'pristanak-h');
    okvir.innerHTML = '<h2 id="pristanak-h"></h2><p><span></span> <a></a></p><div><button type="button" data-odgovor="ne"></button><button type="button" data-odgovor="da"></button></div>';
    var poveznica = document.querySelector('.footer-links a');
    okvir.querySelector('a').href = poveznica ? poveznica.href : '#';
    document.body.appendChild(okvir);

    var odgovor = procitaj();
    primijeni(odgovor);
    okvir.hidden = Boolean(odgovor);

    var povratak;
    okvir.addEventListener('click', function (e) {
      var izbor = e.target.getAttribute('data-odgovor');
      if (!izbor) return;
      try { localStorage.setItem(KLJUC, JSON.stringify({ odgovor: izbor, kada: Date.now() })); } catch (err) { /* bez pohrane pitamo ponovno */ }
      primijeni(izbor);
      okvir.hidden = true;
      if (povratak) povratak.focus();
    });
    document.querySelectorAll('[data-kolacici]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        povratak = a;
        okvir.hidden = false;
        okvir.focus();
      });
    });
    return okvir;
  }

  function prevedi(okvir) {
    var t = tekst();
    okvir.querySelector('h2').textContent = t.naslov;
    okvir.querySelector('span').textContent = t.tekst;
    okvir.querySelector('a').textContent = t.vise;
    okvir.querySelector('[data-odgovor=ne]').textContent = t.ne;
    okvir.querySelector('[data-odgovor=da]').textContent = t.da;
    document.querySelectorAll('[data-kolacici]').forEach(function (a) { a.textContent = t.postavke; });
    // Natrag na početnu na istom jeziku; ispred /hr/ može stajati mapa testnog pregleda.
    document.querySelectorAll('[data-natrag]').forEach(function (a) {
      a.href = location.pathname.split('/hr/smjestaj/')[0] + '/' + window.Jadranka.getLang() + '/';
    });
  }

  // Hvata se prije izvornih skripti, pa se zahtjev uopće ne pokreće.
  document.addEventListener('submit', function (e) {
    if (prava) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    var stanje = e.target.querySelector('.form-status');
    if (stanje) { stanje.textContent = tekst().proba; stanje.className = 'form-status visible success'; }
  }, true);

  document.addEventListener('DOMContentLoaded', function () {
    var okvir = pristanak();
    prevedi(okvir);
    document.addEventListener('jadranka:languagechange', function () { prevedi(okvir); });
  });
})();
