/**
 * 3D pogled na Mimice i Mediće: snimka iz zraka (DGU) prevučena preko terena (Copernicus DEM).
 * karta.js ga učitava tek kad ga gost odabere, zajedno s Three.js. Ovdje su samo teren i kamera;
 * oznake, filtri, popis i opisi zajednički su svim pogledima i ostaju u karta.js.
 * Podlogu izrađuje scripts/karta-teren.py.
 */

// Okviri: zapad, jug, istok, sjever. Isti su u scripts/karta-teren.py.
const BLIZU = [16.789, 43.3965, 16.826, 43.4235];
const SIRE = [16.735, 43.385, 16.875, 43.45];
const DALEKO = [16.4, 43.12, 16.995, 43.55];
// Metri od središta mjesta: x istok, z jug, y visina.
const X = (duzina) => (duzina - 16.808) * 80880;
const Z = (sirina) => (43.4055 - sirina) * 111100;
/** Dokle se cilj kamere smije pomaknuti, u metrima. */
const RUB = { zapad: -2300, istok: 2300, sjever: -1900, jug: 500 };
const NAJBLIZE = 60;
const NAJDALJE = 7000;
const ogranici = (v, od, do_) => Math.max(od, Math.min(v, do_));

/** Gotovi pogledi: cilj, pa kamera. */
const POGLEDI = {
  sve: [[-150, 130, -40], [-650, 800, 2250]],
  mimice: [[90, 30, 40], [-120, 330, 850]],
  medici: [[X(16.7998), 35, Z(43.4048)], [X(16.7976), 200, Z(43.4005)]],
  juto: [[X(16.8073), 12, Z(43.4051)], [X(16.8062), 120, Z(43.4025)]],
  kutlesa: [[X(16.8133), 10, Z(43.4043)], [X(16.8137), 125, Z(43.4014)]],
  selo: [[X(16.8118), 70, Z(43.4058)], [X(16.8108), 230, Z(43.402)]],
  kosmatica: [[X(16.7922), 570, Z(43.4158)], [X(16.7985), 800, Z(43.4085)]],
  brac: [[X(16.808), 420, Z(43.4035)], [X(16.8115), 740, Z(43.4146)]],
};

// ---------- Boje terena, mora i neba ----------

const VERT = `varying vec3 P,N;void main(){P=position;N=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`;
const ZAJEDNO = `precision highp float;varying vec3 P,N;uniform vec4 blizu,sire,daleko;
const vec3 HORIZONT=vec3(.80,.88,.92);const vec3 SUNCE=vec3(.46,.62,.63);
float sum(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 #define H(q) fract(sin(dot(q,vec2(12.98,78.23)))*43758.5)
 return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
float rub(vec4 r,float s){vec2 a=min(P.xz-r.xy,r.zw-P.xz);return smoothstep(0.,s,min(a.x,a.y));}
vec3 more(vec3 dno){vec3 v=normalize(cameraPosition-P);float d=distance(cameraPosition,P);
 float f=.04+.7*pow(1.-max(v.y,0.),4.);float mir=smoothstep(5000.,300.,d);
 vec2 w=vec2(sum(P.xz*.09),sum(P.zx*.09+40.))-.5+.5*(vec2(sum(P.xz*.31),sum(P.zx*.31+9.))-.5);
 vec3 n=normalize(vec3(w.x*.16*mir,1.,w.y*.16*mir));
 float s=pow(max(dot(reflect(-v,n),SUNCE),0.),70.);
 return mix(dno,vec3(.62,.78,.87),f)+s*.35+(w.x+w.y)*.02*mir;}
vec3 zrak(vec3 c){float d=distance(cameraPosition,P);return mix(c,HORIZONT,1.-exp(-pow(d/17000.,1.6)));}
const vec3 DUBOKO=vec3(.055,.24,.34);`;
const FRAG_BLIZU = ZAJEDNO + `uniform sampler2D tB,tS;
vec2 uvu(vec4 r){return vec2((P.x-r.x)/(r.z-r.x),1.-(P.z-r.y)/(r.w-r.y));}
void main(){vec3 c=mix(texture2D(tS,uvu(sire)).rgb,texture2D(tB,uvu(blizu)).rgb,rub(blizu,160.));
 float voda=1.-smoothstep(.2,1.2,P.y);
 vec3 n=normalize(N);float sv=.74+.36*dot(n,SUNCE);
 vec3 kopno=pow(c,vec3(1.02))*sv*vec3(1.06,1.02,.96);
 float plicak=smoothstep(.16,.42,c.g);
 vec3 m=more(mix(DUBOKO,c*vec3(1.,1.22,1.2),plicak));
 // svijetlo uz obalu (rive, mulovi, plaže) ostaje kopno i kad je visina nula
 voda*=1.-smoothstep(.34,.48,c.r);
 gl_FragColor=vec4(zrak(mix(kopno,m,voda)),1.);}`;
const FRAG_DALEKO = ZAJEDNO + `void main(){vec2 a=min(P.xz-sire.xy,sire.zw-P.xz);if(min(a.x,a.y)>120.)discard;
 vec3 n=normalize(N);float t=.3+sum(P.xz*.0035)*.25+sum(P.xz*.011)*.15;
 vec3 k=mix(vec3(.27,.36,.24),vec3(.58,.57,.48),smoothstep(.45,.75,t+P.y/2200.+(1.-n.y)*.6));
 k*=.72+.5*dot(n,SUNCE);
 vec3 c=mix(k,more(DUBOKO),1.-smoothstep(.5,4.,P.y));
 gl_FragColor=vec4(mix(HORIZONT,zrak(c),rub(daleko,5000.)),1.);}`;
const FRAG_NEBO = `varying vec3 P;void main(){float h=max(normalize(P).y,0.);
 gl_FragColor=vec4(mix(vec3(.80,.88,.92),vec3(.30,.55,.78),pow(h,.55)),1.);}`;

/**
 * @param THREE biblioteka Three.js
 * @param postavke pozornica, visine (visine.json), blizu i sire (učitane slike), mirno (bez kretanja),
 *   nacrtano (poziva se nakon svakog crtanja, da se oznake pomaknu s terenom)
 */
export function napravi(THREE, { pozornica, visine, blizu, sire, mirno, nacrtano }) {
  const okvir = (o) => new THREE.Vector4(X(o[0]), Z(o[3]), X(o[2]), Z(o[1]));

  function mreza({n, m, d}, o) {
    const b = atob(d), h = new Float32Array(n * m);
    for (let i = 0; i < h.length; i++) h[i] = (b.charCodeAt(2 * i) | b.charCodeAt(2 * i + 1) << 8) / 10;
    const r = okvir(o), dx = (r.z - r.x) / (n - 1), dz = (r.w - r.y) / (m - 1);
    const visina = (x, z) => {
      const u = Math.min(n - 1.001, Math.max(0, (x - r.x) / dx)), v = Math.min(m - 1.001, Math.max(0, (z - r.y) / dz));
      const i = u | 0, j = v | 0, a = u - i, c = v - j, k = j * n + i;
      return (h[k] * (1 - a) + h[k + 1] * a) * (1 - c) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * c;
    };
    const p = new Float32Array(n * m * 3), ix = new Uint32Array((n - 1) * (m - 1) * 6);
    for (let j = 0, k = 0; j < m; j++) for (let i = 0; i < n; i++, k += 3) p.set([r.x + i * dx, h[j * n + i], r.y + j * dz], k);
    for (let j = 0, k = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++, k += 6) { const a = j * n + i; ix.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeVertexNormals();
    return {g, visina, r};
  }

  const crtac = new THREE.WebGLRenderer({ antialias: true });
  const platno = crtac.domElement;
  platno.id = 'platno-3d';
  platno.setAttribute('aria-hidden', 'true');
  const scena = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(42, 1, 8, 70000);
  const cilj = new THREE.Vector3();

  const tekstura = (slika) => {
    const t = new THREE.Texture(slika);
    t.format = THREE.RGBFormat;
    t.anisotropy = Math.min(8, crtac.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };
  const okviri = { blizu: { value: okvir(BLIZU) }, sire: { value: okvir(SIRE) }, daleko: { value: okvir(DALEKO) } };
  const tlo = mreza(visine.sire, SIRE);
  const materijal = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: { ...okviri, ...uniforms } });
  scena.add(
    new THREE.Mesh(tlo.g, materijal(FRAG_BLIZU, { tB: { value: tekstura(blizu) }, tS: { value: tekstura(sire) } })),
    new THREE.Mesh(mreza(visine.daleko, DALEKO).g, materijal(FRAG_DALEKO)),
    new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: VERT, fragmentShader: FRAG_NEBO })),
  );

  let sirina = 1;
  let visina = 1;
  /** Koliko je sredina slobodnog prostora iznad sredine pozornice (filtri gore, list i gumbi dolje). */
  let pomak = 0;
  let pomakCilj = 0;
  let aktivan = false;
  let zakazano = 0;
  let prije = 0;
  let let_ = null;
  let klizi = null;

  function zakazi() {
    if (!zakazano && aktivan) zakazano = requestAnimationFrame(korak);
  }

  /** Crta samo dok se nešto miče, da se baterija ne troši uzalud. */
  function korak(sad) {
    zakazano = 0;
    if (!aktivan) return;
    const dt = Math.min(0.05, (sad - prije) / 1000);
    prije = sad;
    let dalje = false;
    if (let_) {
      const l = let_;
      l.t = Math.min(1, l.t + dt / 2);
      const e = l.t * l.t * (3 - 2 * l.t);
      cilj.lerpVectors(l.c0, l.c1, e);
      kamera.position.setFromSpherical(new THREE.Spherical(
        Math.exp(Math.log(l.s0.radius) * (1 - e) + Math.log(l.s1.radius) * e),
        l.s0.phi + (l.s1.phi - l.s0.phi) * e,
        l.s0.theta + l.zakret * e,
      )).add(cilj);
      if (l.t === 1) let_ = null;
      dalje = true;
    } else if (klizi && !klizi.drzi) {
      pomakni(klizi.x, klizi.y);
      klizi.x *= Math.exp(-dt * 6);
      klizi.y *= Math.exp(-dt * 6);
      if (Math.hypot(klizi.x, klizi.y) < 0.2) klizi = null;
      dalje = true;
    }
    if (Math.abs(pomakCilj - pomak) > 0.3) {
      pomak = mirno ? pomakCilj : pomak + (pomakCilj - pomak) * Math.min(1, dt * 6);
      dalje = true;
    }
    slikaj();
    if (dalje) zakazi();
  }

  function slikaj() {
    // Kamera ne ulazi u planinu.
    kamera.position.y = Math.max(kamera.position.y, tlo.visina(kamera.position.x, kamera.position.z) + 25);
    kamera.lookAt(cilj);
    kamera.setViewOffset(sirina, visina, 0, pomak, sirina, visina);
    kamera.updateMatrixWorld();
    crtac.render(scena, kamera);
    nacrtano();
  }

  function leti(noviCilj, novaKamera) {
    klizi = null;
    if (mirno) {
      let_ = null;
      cilj.copy(noviCilj);
      kamera.position.copy(novaKamera);
      return zakazi();
    }
    const s0 = new THREE.Spherical().setFromVector3(kamera.position.clone().sub(cilj));
    const s1 = new THREE.Spherical().setFromVector3(novaKamera.clone().sub(noviCilj));
    const d = s1.theta - s0.theta;
    let_ = { t: 0, c0: cilj.clone(), c1: noviCilj, s0, s1, zakret: Math.atan2(Math.sin(d), Math.cos(d)) };
    if (!zakazano) prije = performance.now();
    zakazi();
  }

  function pogledaj(ime, odmah = false) {
    const [c, k] = POGLEDI[ime].map((t) => new THREE.Vector3(...t));
    // Na uskom zaslonu kamera stane dalje, da u kadar stane ista širina.
    k.sub(c).multiplyScalar(ogranici(1.25 / Math.sqrt(kamera.aspect), 1, 1.7)).add(c);
    if (!odmah) return leti(c, k);
    let_ = klizi = null;
    cilj.copy(c);
    kamera.position.copy(k);
    zakazi();
  }

  /** Pomicanje kao na karti: teren prati prst, a cilj kamere ostaje na tlu. */
  function pomakni(dx, dy) {
    const v = kamera.position.clone().sub(cilj);
    const r = v.length();
    const metar = (2 * r * Math.tan((kamera.fov * Math.PI) / 360)) / visina;
    const kut = Math.atan2(v.x, v.z);
    const a = -dx * metar;
    const b = (-dy * metar) / Math.max(0.35, v.y / r);
    const x = ogranici(cilj.x + a * Math.cos(kut) + b * Math.sin(kut), RUB.zapad, RUB.istok);
    const z = ogranici(cilj.z - a * Math.sin(kut) + b * Math.cos(kut), RUB.sjever, RUB.jug);
    cilj.set(x, cilj.y + (tlo.visina(x, z) - cilj.y) * Math.min(1, Math.hypot(dx, dy) / 60), z);
    kamera.position.copy(cilj).add(v);
    zakazi();
  }

  function zaokreni(zakret, nagib, omjer = 1) {
    let_ = null;
    const s = new THREE.Spherical().setFromVector3(kamera.position.clone().sub(cilj));
    s.theta += zakret;
    s.phi = ogranici(s.phi + nagib, 0.15, 1.5);
    s.radius = ogranici(s.radius * omjer, NAJBLIZE, NAJDALJE);
    kamera.position.setFromSpherical(s).add(cilj);
    zakazi();
  }

  const naTlu = ([sir, duz], iznad = 0) => new THREE.Vector3(X(duz), tlo.visina(X(duz), Z(sir)) + iznad, Z(sir));

  /** Kamera prilazi točkama s mora. Uz `blize` je svaki put bliža, da se skupina oznaka razdvoji. */
  function obuhvati(tocke, blize = false) {
    const kutija = new THREE.Box3().setFromPoints(tocke.map((t) => naTlu(t)));
    const c = kutija.getCenter(new THREE.Vector3());
    c.y = tlo.visina(c.x, c.z);
    const raspon = kutija.getSize(new THREE.Vector3()).length();
    let r = Math.max(c.y > 400 ? 700 : 330, raspon * Math.max(1.5, 1.5 / kamera.aspect));
    if (blize) r = Math.max(NAJBLIZE, Math.min(Math.max(90, raspon * Math.max(3, 2 / kamera.aspect)), 0.55 * kamera.position.distanceTo(cilj)));
    // Izbliza gledamo strmije, pa se oznake jedna iza druge bolje razdvoje.
    const smjer = blize && r < 330 ? new THREE.Vector3(-0.08, 0.9, 0.43) : new THREE.Vector3(-0.12, 0.62, 0.78);
    leti(c, smjer.multiplyScalar(Math.min(r, NAJDALJE)).add(c));
  }

  const v = new THREE.Vector3();
  const q = new THREE.Vector3();
  /** Mjesto na zaslonu, ili null ako je iza kamere ili ga zaklanja planina. */
  function naZaslonu(tocka) {
    const p = naTlu(tocka, 4);
    v.copy(p).project(kamera);
    if (v.z > 1) return null;
    for (let t = 0.04; t < 0.97; t += 0.02) {
      q.lerpVectors(p, kamera.position, t);
      if (tlo.visina(q.x, q.z) > q.y + 4) return null;
    }
    return { x: ((v.x + 1) / 2) * sirina, y: ((1 - v.y) / 2) * visina };
  }

  /** Put kao uska traka položena po terenu; put u izgradnji je isprekidan. */
  function dodajPut(put, uIzgradnji) {
    const rubovi = put.map((t) => naTlu(t));
    const tocke = [];
    for (let i = 1; i < rubovi.length; i++) {
      const n = Math.max(1, Math.ceil(rubovi[i - 1].distanceTo(rubovi[i]) / 6));
      for (let j = 0; j < n; j++) tocke.push(rubovi[i - 1].clone().lerp(rubovi[i], j / n));
    }
    tocke.push(rubovi.at(-1));
    const vrhovi = [];
    const trokuti = [];
    const s = new THREE.Vector3();
    tocke.forEach((p, i) => {
      s.subVectors(tocke[Math.min(tocke.length - 1, i + 1)], tocke[Math.max(0, i - 1)]).setY(0).normalize().multiplyScalar(1.8);
      for (const strana of [1, -1]) {
        const x = p.x - s.z * strana;
        const z = p.z + s.x * strana;
        vrhovi.push(x, Math.max(tlo.visina(p.x, p.z) + 2.5, tlo.visina(x, z) + 1.5), z);
      }
      if (i && !(uIzgradnji && i % 5 > 2)) {
        const a = 2 * i - 2;
        trokuti.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vrhovi, 3));
    g.setIndex(trokuti);
    const boja = uIzgradnji ? 0xf0b93a : 0xffffff;
    const traka = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: boja, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }));
    scena.add(traka);
    return (vidljiv, odabran) => {
      traka.visible = vidljiv;
      traka.material.color.setHex(odabran ? 0xf6bd44 : boja);
    };
  }

  platno.addEventListener('webglcontextrestored', zakazi);
  pozornica.prepend(platno);

  return {
    pogledaj, obuhvati, naZaslonu, dodajPut, crtaj: zakazi,
    pomakni(dx, dy) {
      let_ = null;
      pomakni(dx, dy);
    },
    zumiraj: (omjer) => zaokreni(0, 0, omjer),
    okreni() {
      const smjer = kamera.position.clone().sub(cilj).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 4);
      leti(cilj.clone(), smjer.add(cilj));
    },
    /** Prst ili miš s točke a na b; drugi je položaj drugog prsta. Desna tipka miša okreće. */
    povuci(a, b, drugi, desna) {
      let_ = null;
      if (desna) return zaokreni((a[0] - b[0]) * 0.006, (a[1] - b[1]) * 0.006);
      if (!drugi) {
        klizi = { x: (klizi?.x ?? 0) * 0.5 + (b[0] - a[0]) * 0.5, y: (klizi?.y ?? 0) * 0.5 + (b[1] - a[1]) * 0.5, kad: performance.now(), drzi: true };
        return pomakni(b[0] - a[0], b[1] - a[1]);
      }
      klizi = null;
      const [p, n] = [a, b].map((t) => [t[0] - drugi[0], t[1] - drugi[1]]);
      const kut = Math.atan2(n[1], n[0]) - Math.atan2(p[1], p[0]);
      // Razmak približava, zakretanje okreće, a oba prsta gore ili dolje naginju pogled.
      zaokreni(Math.atan2(Math.sin(kut), Math.cos(kut)), (a[1] - b[1]) * 0.0025, Math.hypot(...p) / Math.max(20, Math.hypot(...n)));
      pomakni((b[0] - a[0]) / 2, 0);
    },
    /** Nakon brzog povlačenja teren još malo klizi. */
    pusti() {
      if (klizi) klizi.drzi = false;
      if (klizi && (mirno || performance.now() - klizi.kad > 60)) klizi = null;
      zakazi();
    },
    zaustavi() {
      let_ = klizi = null;
    },
    velicina(s, v_) {
      sirina = s;
      visina = v_;
      crtac.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      crtac.setSize(s, v_, false);
      kamera.aspect = s / v_;
      kamera.updateProjectionMatrix();
      zakazi();
    },
    slobodno(gore, dolje) {
      pomakCilj = Math.max(0, (dolje - gore) / 2);
      zakazi();
    },
    ukljuci(da) {
      aktivan = da;
      if (da) {
        prije = performance.now();
        zakazi();
      }
    },
  };
}
