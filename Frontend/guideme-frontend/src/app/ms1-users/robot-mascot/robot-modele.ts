import {
  AnimationClip, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry,
  DoubleSide, Euler, Group, LatheGeometry, Material, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Object3D,
  PlaneGeometry, Quaternion, QuaternionKeyframeTrack, RepeatWrapping, RingGeometry, SphereGeometry, SRGBColorSpace, TorusGeometry,
  TubeGeometry, Vector2, Vector3, VectorKeyframeTrack,
} from 'three';

/** Expression du visage : tout varie de façon continue pour rester fluide. */
export interface Expression { sourire: number; ouverture: number; regardX: number; regardY: number }

/** Articulations et éléments pilotés par la scène. */
export interface Robot {
  racine: Group; corps: Group; tete: Group;
  epaule: Group; coude: Group; index: Group; replies: Group[]; pouce: Group;
  hologramme: Group;
  clips: { respirer: AnimationClip; saluer: AnimationClip; encourager: AnimationClip; lire: AnimationClip };
  visage(e: Expression): void;
}

const BLANC = 0xf6f8fc, MARINE = 0x123a80, BLEU = 0x1f6fd0, LUMIERE = 0x55c4ff, ORANGE = '#f26a1b';
const BAS = new Vector3(0, -1, 0);

/** Forme arrondie (superellipsoïde) : une sphère quand n = 2, de plus en plus proche d'un cube quand n augmente. */
function galet(a: number, b: number, c: number, n = 2.6, detail = 48): BufferGeometry {
  const g = new SphereGeometry(1, detail, Math.round(detail * 0.7));
  const p = g.getAttribute('position') as BufferAttribute, nor = g.getAttribute('normal') as BufferAttribute, v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.divideScalar((Math.abs(v.x) ** n + Math.abs(v.y) ** n + Math.abs(v.z) ** n) ** (1 / n));
    p.setXYZ(i, v.x * a, v.y * b, v.z * c);
    const d = (x: number, r: number) => (Math.sign(x) * Math.abs(x) ** (n - 1)) / r;
    v.set(d(v.x, a), d(v.y, b), d(v.z, c)).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

function toile(l: number, h: number, dessin: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = l; canvas.height = h;
  dessin(canvas.getContext('2d')!);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Tressage de la paille : brins croisés clairs et foncés. */
const paille = () => {
  const t = toile(256, 256, (c) => {
    c.fillStyle = '#e3bd7c'; c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) for (let x = 0; x < 256; x += 16) {
      const pair = (y / 8) % 2 ? 8 : 0, r = Math.random();
      c.fillStyle = r > .6 ? '#efd097' : r > .25 ? '#d9ad68' : '#c79750';
      c.fillRect(x + pair, y + 1, 14, 5);
      c.fillStyle = 'rgba(120,78,28,.35)'; c.fillRect(x + pair, y + 6, 15, 1.5);
    }
  });
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(9, 3);
  return t;
};

/** Contour simplifié de la Tunisie (longitude, latitude). */
const TUNISIE = [[8.6, 36.9], [9.8, 37.3], [10.3, 36.8], [11.05, 37.05], [10.6, 36.35], [10.6, 35.8], [11.1, 35.2], [10.6, 34.5], [10.1, 34.1],
  [10.3, 33.7], [11.1, 33.6], [11.5, 33.1], [10.3, 32.0], [10.2, 31.4], [9.5, 30.3], [9.1, 32.0], [8.3, 32.6], [7.6, 33.4], [7.9, 34.2], [8.3, 34.9], [8.2, 36.4]];

const planTouristique = () => toile(768, 512, (c) => {
  c.fillStyle = '#a9d8ec'; c.fillRect(0, 0, 768, 512);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3;
  for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * 85); c.lineTo(768, i * 85); c.moveTo(i * 128, 0); c.lineTo(i * 128, 512); c.stroke(); }
  const xy = ([lon, lat]: number[]) => [(lon - 7.2) * 98 + 150, (37.6 - lat) * 64 + 16] as const;
  c.beginPath(); TUNISIE.forEach((p) => c.lineTo(...xy(p))); c.closePath();
  const g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#a5cf85'); g.addColorStop(.45, '#dfe0a0'); g.addColorStop(1, '#efc27e');
  c.fillStyle = g; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 6; c.stroke();
  // Itinéraire de la médina au désert
  c.setLineDash([12, 10]); c.strokeStyle = '#123a80'; c.lineWidth = 6;
  c.beginPath(); c.moveTo(...xy([10.2, 36.7])); c.lineTo(...xy([10, 35.7])); c.lineTo(...xy([8.9, 34.4])); c.lineTo(...xy([9.1, 33.4])); c.stroke();
  c.setLineDash([]);
  const [x, y] = xy([10.1, 36.1]);
  c.fillStyle = ORANGE; c.beginPath(); c.arc(x, y - 58, 40, Math.PI * .85, Math.PI * 2.15); c.lineTo(x, y + 26); c.closePath(); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 58, 16, 0, 7); c.fill();
  c.strokeStyle = '#fff'; c.lineWidth = 14; c.strokeRect(0, 0, 768, 512);
});

/** Logo officiel (version claire) posé sur le sac : le SVG est chargé après, le sac reste uni en attendant. */
function logoDuSac(): CanvasTexture {
  const t = toile(512, 512, () => {});
  void fetch('/logo-guidini-clair.svg').then((r) => (r.ok ? r.text() : Promise.reject())).then((svg) => {
    const url = URL.createObjectURL(new Blob([svg.replace('<svg ', '<svg width="1064" height="396" ')], { type: 'image/svg+xml' }));
    const img = new Image();
    img.onload = () => {
      (t.image as HTMLCanvasElement).getContext('2d')!.drawImage(img, 10, 165, 492, 183);
      t.needsUpdate = true;
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }).catch(() => { /* logo indisponible : sac sans marquage */ });
  return t;
}

export function creerRobot(): Robot {
  const email = (color: number, o = {}) => new MeshPhysicalMaterial({ color, roughness: .34, clearcoat: .55, clearcoatRoughness: .25, ...o });
  const blanc = email(BLANC), marine = email(MARINE, { roughness: .5, clearcoat: .2 }), bleu = email(BLEU, { roughness: .4 });
  const lumiere = new MeshBasicMaterial({ color: LUMIERE, toneMapped: false });
  const tissu = new MeshStandardMaterial({ color: 0x14336b, roughness: .85 });
  const ecran = new MeshPhysicalMaterial({ color: 0x04070f, roughness: .12, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: .75 });

  const groupe = (nom: string, parent: Object3D, x = 0, y = 0, z = 0) => {
    const g = new Group(); g.name = nom; g.position.set(x, y, z); parent.add(g); return g;
  };
  const piece = (parent: Object3D, geo: BufferGeometry, mat: Material, x = 0, y = 0, z = 0) => {
    const m = new Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
  };

  const racine = new Group(); racine.name = 'racine';

  // ---- Jambes (fixes au sol)
  for (const s of [-1, 1]) {
    const j = groupe(`jambe${s}`, racine, s * .29, 0, 0);
    j.rotation.y = s * .16;
    piece(j, galet(.255, .04, .35, 2.5), bleu, 0, .04, .06);
    piece(j, galet(.265, .215, .36, 2.3), blanc, 0, .23, .06);
    piece(j, new CylinderGeometry(.2, .245, .24, 32), bleu, 0, .47, 0);
  }

  // ---- Corps
  const corps = groupe('corps', racine, 0, .55, 0);
  piece(corps, galet(.47, .25, .37, 2.5), new MeshPhysicalMaterial({ color: 0x3d6399, roughness: .55 }), 0, .12, 0);
  const torse = groupe('torse', corps, 0, .52, 0);
  piece(torse, galet(.49, .47, .385, 2.5), blanc);
  piece(torse, new CylinderGeometry(.19, .23, .2, 32), marine, 0, .48, 0);
  for (const s of [-1, 1]) {
    const c = new CatmullRomCurve3([[.27, .25, -.42], [.3, .47, -.12], [.31, .42, .2], [.33, .15, .4], [.38, -.14, .34], [.47, -.24, .02], [.4, -.24, -.36]].map(([x, y, z]) => new Vector3(x * s, y, z)));
    const b = piece(torse, new TubeGeometry(c, 48, .062, 12), marine);
    b.receiveShadow = false;
  }

  // ---- Sac à dos, tourné vers le visiteur pour que le logo se lise
  const sac = groupe('sac', torse, -.66, -.02, -.42);
  sac.rotation.y = -.95;
  piece(sac, galet(.4, .53, .27, 3.2), tissu, 0, 0, 0);
  piece(sac, galet(.33, .2, .1, 3.4), tissu, 0, -.27, .22);
  piece(sac, new TorusGeometry(.11, .028, 10, 24, Math.PI), marine, 0, .51, 0);
  const marque = piece(sac, new PlaneGeometry(.68, .68), new MeshBasicMaterial({ map: logoDuSac(), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }), -.02, .2, .285);
  marque.castShadow = false;

  // ---- Tête
  const cou = groupe('cou', torse, 0, .5, 0);
  const tete = groupe('tete', cou, 0, .08, 0);
  const crane = groupe('crane', tete, 0, .52, .02);
  piece(crane, galet(.77, .57, .63, 2.7, 64), blanc);
  // Écran bombé qui épouse la tête, bordé d'un liseré lumineux
  const EL = .635, EH = .425, EN = 3.3;
  const rayon = (x: number, y: number) => Math.min(1, (Math.abs(x / EL) ** EN + Math.abs(y / EH) ** EN) ** (1 / EN));
  const surface = (x: number, y: number) => .63 * Math.max(0, 1 - Math.abs(x / .77) ** 2.7 - Math.abs((y - .02) / .57) ** 2.7) ** (1 / 2.7);
  const relief = (x: number, y: number) => surface(x, y) + .006 + .035 * (1 - rayon(x, y) ** 4);
  const contour: Vector3[] = [], sommets: number[] = [], faces: number[] = [];
  for (let k = 0; k < 128; k++) {
    const u = Math.cos(k / 64 * Math.PI), v = Math.sin(k / 64 * Math.PI), q = (Math.abs(u) ** EN + Math.abs(v) ** EN) ** (-1 / EN);
    contour.push(new Vector3(u * q * EL, v * q * EH, 0));
  }
  for (let a = 0; a <= 20; a++) for (const p of contour) { const x = p.x * a / 20, y = p.y * a / 20; sommets.push(x, y, relief(x, y)); }
  for (let a = 0; a < 20; a++) for (let k = 0; k < 128; k++) {
    const i = a * 128 + k, s = a * 128 + (k + 1) % 128;
    faces.push(i, i + 128, s + 128, i, s + 128, s);
  }
  const verre = new BufferGeometry();
  verre.setAttribute('position', new BufferAttribute(new Float32Array(sommets), 3));
  verre.setIndex(faces); verre.computeVertexNormals();
  piece(crane, verre, ecran, 0, -.02, 0).castShadow = false;
  const lisere = new CatmullRomCurve3(contour.map((p) => new Vector3(p.x, p.y, surface(p.x, p.y) + .002)), true);
  piece(crane, new TubeGeometry(lisere, 200, .017, 10, true), new MeshBasicMaterial({ color: 0x2f8fe8 }), 0, -.02, 0).castShadow = false;
  for (const s of [-1, 1]) {
    const o = groupe(`oreille${s}`, crane, s * .77, -.05, 0);
    o.rotation.z = Math.PI / 2;
    piece(o, new CylinderGeometry(.23, .25, .16, 40), marine);
    piece(o, new TorusGeometry(.155, .017, 10, 40), lumiere, 0, -s * .083, 0).rotation.x = Math.PI / 2;
  }

  // Visage : une texture dessinée, plaquée sur la courbure de l'écran
  const dessinVisage = document.createElement('canvas');
  dessinVisage.width = 768; dessinVisage.height = 512;
  const pinceau = dessinVisage.getContext('2d')!;
  const textureVisage = new CanvasTexture(dessinVisage);
  textureVisage.colorSpace = SRGBColorSpace;
  const geoVisage = new PlaneGeometry(1.14, .76, 32, 24), pv = geoVisage.getAttribute('position');
  for (let i = 0; i < pv.count; i++) pv.setZ(i, relief(pv.getX(i), pv.getY(i)) + .006);
  piece(crane, geoVisage, new MeshBasicMaterial({ map: textureVisage, transparent: true, toneMapped: false }), 0, -.02, 0).castShadow = false;

  const visage = ({ sourire, ouverture, regardX, regardY }: Expression) => {
    const c = pinceau;
    c.clearRect(0, 0, 768, 512);
    c.save();
    c.translate(384 + regardX * 55, 232 - regardY * 34); c.scale(1.12, 1.12);
    c.lineCap = 'round'; c.shadowColor = '#1b8dff'; c.shadowBlur = 34;
    const g = c.createLinearGradient(0, -80, 0, 90); g.addColorStop(0, '#d9f5ff'); g.addColorStop(1, '#4fbcff');
    c.strokeStyle = c.fillStyle = g;
    for (const x of [-165, 165]) {
      if (sourire > .6) { // yeux rieurs « ∩ »
        c.lineWidth = 30; c.beginPath(); c.arc(x, 26, 56, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
      } else {
        const h = Math.max(9, 118 * ouverture);
        c.beginPath(); c.roundRect(x - 36, -h / 2, 72, h, Math.min(36, h / 2)); c.fill();
      }
    }
    const a = .5 + sourire * .55; // bouche : de plus en plus ouverte vers le haut
    c.lineWidth = 19; c.beginPath(); c.arc(0, 58, 52, Math.PI / 2 - a, Math.PI / 2 + a); c.stroke();
    c.restore();
    textureVisage.needsUpdate = true;
  };

  // ---- Chapeau de paille
  const chapeau = groupe('chapeau', crane, -.03, .3, -.03);
  chapeau.rotation.set(-.13, 0, .12);
  const tresse = paille();
  const matPaille = new MeshStandardMaterial({ map: tresse, bumpMap: tresse, bumpScale: 1.4, roughness: .85, side: DoubleSide });
  const profil = [[0, .5], [.3, .5], [.5, .47], [.6, .4], [.655, .28], [.7, .08], [.73, .02], [.85, -.01], [1, -.035], [1.09, -.03], [1.105, -.05], [1.08, -.07], [.9, -.045], [.72, -.03]];
  piece(chapeau, new LatheGeometry(profil.map(([x, y]) => new Vector2(x, y)), 72), matPaille);
  piece(chapeau, new CylinderGeometry(.672, .722, .17, 64, 1, true), new MeshStandardMaterial({ color: 0x173f86, roughness: .75, side: DoubleSide }), 0, .125, 0);

  // ---- Bras : épaule > coude > main > doigts
  const bras = (cote: 'G' | 'D') => {
    const s = cote === 'G' ? -1 : 1;
    const epaule = groupe(`epaule${cote}`, torse, s * .5, .27, .03);
    piece(epaule, galet(.17, .17, .17, 2), blanc);
    piece(epaule, new CapsuleGeometry(.135, .26, 10, 28), blanc, 0, -.2, 0);
    const coude = groupe(`coude${cote}`, epaule, 0, -.4, 0);
    piece(coude, galet(.137, .137, .137, 2), blanc);
    piece(coude, new CylinderGeometry(.13, .155, .28, 28), blanc, 0, -.15, 0);
    piece(coude, galet(.185, .085, .185, 3), marine, 0, -.31, 0);
    const main = groupe(`main${cote}`, coude, 0, -.44, 0);
    piece(main, galet(.125, .125, .1, 2.4), blanc);
    const doigts = [-.075, 0, .075].map((x, i) => {
      const d = groupe(`doigt${cote}${i}`, main, -s * x, -.09, 0);
      piece(d, new CapsuleGeometry(.043, i === 0 ? .17 : .12, 8, 16), blanc, 0, i === 0 ? -.105 : -.08, 0);
      return d;
    });
    const pouce = groupe(`pouce${cote}`, main, s * .085, -.01, .03);
    piece(pouce, new CapsuleGeometry(.047, .15, 8, 16), blanc, 0, -.1, 0);
    return { epaule, coude, main, doigts, pouce, s };
  };
  type Bras = ReturnType<typeof bras>;
  /** Pose d'un bras décrite par la direction du haut du bras et de l'avant-bras dans le repère du torse. */
  const pose = (haut: number[], avant: number[], plis: [number, number, number], pouce: number, s = 1) => {
    const e = new Quaternion().setFromUnitVectors(BAS, new Vector3(...haut).normalize());
    const c = e.clone().invert().multiply(new Quaternion().setFromUnitVectors(BAS, new Vector3(...avant).normalize()));
    return { e, c, d: plis.map((p) => new Quaternion().setFromEuler(new Euler(-p, 0, 0))), p: new Quaternion().setFromEuler(new Euler(0, 0, s * pouce)) };
  };
  type Pose = ReturnType<typeof pose>;
  const poser = (b: Bras, p: Pose) => {
    b.epaule.quaternion.copy(p.e); b.coude.quaternion.copy(p.c); b.doigts.forEach((d, i) => d.quaternion.copy(p.d[i])); b.pouce.quaternion.copy(p.p);
  };
  const pistes = (cote: 'G' | 'D', temps: number[], poses: Pose[]) => {
    const q = (nom: string, lire: (p: Pose) => Quaternion) => new QuaternionKeyframeTrack(`${nom}.quaternion`, temps, poses.flatMap((p) => lire(p).toArray()));
    return [q(`epaule${cote}`, (p) => p.e), q(`coude${cote}`, (p) => p.c), q(`pouce${cote}`, (p) => p.p), ...[0, 1, 2].map((i) => q(`doigt${cote}${i}`, (p) => p.d[i]))];
  };

  const G = bras('G'), D = bras('D');
  const repos = pose([.42, -.9, .06], [.1, -.92, .4], [.35, .45, .5], .45);
  const tient = pose([-.42, -.86, .3], [.36, .06, .92], [1.25, 1.25, 1.25], .7, -1);
  const lit = pose([-.42, -.72, .55], [.36, .42, .85], [1.25, 1.25, 1.25], .7, -1);
  poser(D, repos); poser(G, tient);

  // ---- Carte touristique tenue par la main gauche
  const plan = planTouristique();
  const geoPlan = new PlaneGeometry(.98, .64, 24, 1), pp = geoPlan.getAttribute('position');
  for (let i = 0; i < pp.count; i++) pp.setZ(i, .1 * Math.abs(((pp.getX(i) / .98 + .5) * 2) % 2 - 1) - .05); // pliure centrale
  geoPlan.computeVertexNormals();
  const carte = groupe('carte', torse, .1, -.02, .66);
  carte.rotation.set(-.42, -.1, .1);
  const papier = piece(carte, geoPlan, new MeshStandardMaterial({ map: plan, color: 0xd2d2d2, roughness: .9, envMapIntensity: .6, side: DoubleSide }));
  papier.receiveShadow = false;
  racine.updateMatrixWorld(true);
  G.main.attach(carte);

  // ---- Hologramme bleu présenté pendant l'ouverture de Keycloak
  const hologramme = groupe('hologramme', corps, 1.2, 1.55, .3);
  hologramme.visible = false;
  const halo = (g: BufferGeometry, opacity: number) => {
    const m = new Mesh(g, new MeshBasicMaterial({ color: new Color(LUMIERE), transparent: true, opacity, side: DoubleSide, depthWrite: false, toneMapped: false }));
    hologramme.add(m); return m;
  };
  halo(new CircleGeometry(.27, 48), .16);
  halo(new RingGeometry(.265, .285, 64), .95);
  halo(new RingGeometry(.31, .335, 48, 1, 0, Math.PI * 1.3), .7).name = 'orbite';
  halo(new RingGeometry(.09, .125, 32, 1, 0, Math.PI), .95).position.y = .05; // cadenas
  halo(new PlaneGeometry(.27, .19), .85).position.y = -.05;

  // ---- Animations (jouées par AnimationMixer)
  const salut = (x: number) => pose([.86, .3, .22], [x, .95, .15], [.05, .05, .05], .95);
  const ouvert = pose([.6, -.7, .35], [.84, .12, .5], [1.75, 1.8, 1.85], 1.65);
  const pousse = pose([.7, -.45, .45], [.84, .3, .5], [1.75, 1.8, 1.85], 1.65);
  const clips = {
    respirer: new AnimationClip('respirer', 3.6, [
      new VectorKeyframeTrack('torse.scale', [0, 1.8, 3.6], [1, 1, 1, 1.018, 1.012, 1.03, 1, 1, 1]),
      new VectorKeyframeTrack('corps.position', [0, 1.8, 3.6], [0, .55, 0, 0, .566, 0, 0, .55, 0]),
    ]),
    saluer: new AnimationClip('saluer', 2.4, pistes('D', [0, .4, .8, 1.2, 1.6, 2, 2.4], [salut(.35), salut(.75), salut(-.05), salut(.75), salut(-.05), salut(.75), salut(.35)])),
    encourager: new AnimationClip('encourager', 1, pistes('D', [0, .35, .7, 1], [ouvert, pousse, ouvert, pousse])),
    lire: new AnimationClip('lire', 4.2, pistes('G', [0, .9, 3.2, 4.2], [tient, lit, lit, tient])),
  };

  visage({ sourire: 1, ouverture: 1, regardX: 0, regardY: 0 });
  return { racine, corps, tete, epaule: D.epaule, coude: D.coude, index: D.doigts[0], replies: D.doigts.slice(1), pouce: D.pouce, hologramme, clips, visage };
}
