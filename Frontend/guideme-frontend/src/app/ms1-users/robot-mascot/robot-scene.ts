import {
  AmbientLight, AnimationAction, AnimationMixer, CanvasTexture, DirectionalLight, LoopOnce, LoopRepeat, Material, MathUtils, Mesh,
  MeshBasicMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Scene,
  ShadowMaterial, Texture, Timer, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { creerRobot, Expression } from './robot-modele';
import { etatCourant, FIN_APPARITION, RobotDemande, RobotEtat } from './robot-etats';

export interface RobotOptions {
  /** `prefers-reduced-motion` : une pose fixe par état, sans boucle d'animation. */
  immobile: boolean;
  surEtat(etat: RobotEtat): void;
}

const HAUTEUR = 3.25, FOV = 24, BAS = new Vector3(0, -1, 0);
/** Doigt replié dans la paume. */
const FERME = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.8);
const POUCE_FERME = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -.35);

/** Rendu Three.js de la mascotte. Aucune dépendance à Angular ; `liberer()` rend toute la mémoire GPU. */
export class RobotScene {
  private readonly rendu: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, .1, 60);
  private readonly robot = creerRobot();
  private readonly mixer = new AnimationMixer(this.robot.racine);
  private readonly actions: Record<'respirer' | 'saluer' | 'encourager' | 'lire', AnimationAction>;
  private readonly poids = { saluer: 0, encourager: 0 };
  private readonly temps = new Timer();
  private readonly taille: ResizeObserver;
  private readonly visibilite: IntersectionObserver;

  private etat: RobotEtat | null = null;
  private demande: RobotDemande | null = null;
  private curseur: Vector2 | null = null;
  private dernierMouvement = -Infinity;
  /** Profondeur visée devant l'épaule : plus grande sur téléphone, où le bras passe devant la carte touristique. */
  private avance = .45;
  private pointe = 0;
  private viseeInscription = 0;
  private cap = 0; private inclinaison = 0;
  private readonly expression: Expression = { sourire: 1, ouverture: 1, regardX: 0, regardY: 0 };
  private dernierVisage = '';
  private prochainClin = 2; private prochaineLecture = 11;
  /** Poses posées par le mixer, rétablies avant chaque mise à jour (il ne réécrit pas une valeur inchangée). */
  private readonly base: [Quaternion, Quaternion][];
  private lentes = 0; private images = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly cibles: { connexion: HTMLElement; inscription: HTMLElement },
    private readonly options: RobotOptions,
  ) {
    this.rendu = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
    this.rendu.toneMapping = NeutralToneMapping;
    this.rendu.toneMappingExposure = 1.02;
    this.rendu.shadowMap.enabled = true;
    this.rendu.shadowMap.type = PCFShadowMap;
    this.rendu.setPixelRatio(Math.min(devicePixelRatio, 2));

    this.eclairer();
    this.scene.add(this.robot.racine);
    this.robot.racine.rotation.y = .36;

    const { clips } = this.robot;
    this.actions = {
      respirer: this.mixer.clipAction(clips.respirer).setLoop(LoopRepeat, Infinity),
      saluer: this.mixer.clipAction(clips.saluer).setLoop(LoopRepeat, Infinity).setEffectiveWeight(0),
      encourager: this.mixer.clipAction(clips.encourager).setLoop(LoopOnce, 1).setEffectiveWeight(0),
      lire: this.mixer.clipAction(clips.lire).setLoop(LoopOnce, 1),
    };
    this.actions.encourager.clampWhenFinished = true;
    this.base = [this.robot.epaule, this.robot.coude, this.robot.index, ...this.robot.replies, this.robot.pouce].map((o) => [o.quaternion, o.quaternion.clone()]);
    if (!options.immobile) { this.actions.respirer.play(); this.actions.saluer.play(); }

    this.temps.connect(document);
    this.taille = new ResizeObserver(() => this.cadrer());
    this.taille.observe(canvas);
    this.cadrer();
    // Rien n'est calculé quand le robot n'est pas à l'écran (page défilée sur téléphone).
    this.visibilite = new IntersectionObserver(([e]) => this.rendu.setAnimationLoop(e.isIntersecting && !options.immobile ? () => this.image() : null));
    this.visibilite.observe(canvas);
  }

  /** Action de la page (survol, clic, connexion réussie) ; `null` : le robot reprend son cycle. */
  demander(demande: RobotDemande | null) {
    this.demande = demande;
    if (this.options.immobile) this.figer();
  }

  /** Position de la souris dans la fenêtre. */
  suivre(x: number, y: number) {
    if (this.options.immobile) return;
    (this.curseur ??= new Vector2()).set(x, y);
    this.dernierMouvement = this.temps.getElapsed();
  }

  liberer() {
    this.rendu.setAnimationLoop(null);
    this.taille.disconnect();
    this.visibilite.disconnect();
    this.temps.dispose();
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.robot.racine);
    this.scene.environment?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof DirectionalLight) o.shadow.dispose();
      if (!(o instanceof Mesh)) return;
      o.geometry.dispose();
      for (const m of [o.material].flat() as Material[]) {
        for (const v of Object.values(m)) if (v instanceof Texture) v.dispose();
        m.dispose();
      }
    });
    this.rendu.dispose();
    this.rendu.forceContextLoss();
  }

  private eclairer() {
    const pmrem = new PMREMGenerator(this.rendu), salle = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(salle, .04).texture;
    this.scene.environmentIntensity = .55;
    salle.dispose(); pmrem.dispose();

    const soleil = new DirectionalLight(0xfff1dc, 2.3); // lumière chaude venant de la mer, à droite
    soleil.position.set(2.4, 7, 4);
    soleil.castShadow = true;
    soleil.shadow.mapSize.set(1024, 1024);
    soleil.shadow.radius = 5;
    soleil.shadow.bias = -.0006; soleil.shadow.normalBias = .02;
    Object.assign(soleil.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2, near: 1, far: 16 });
    const ciel = new DirectionalLight(0x9cc8ff, .9);
    ciel.position.set(-4, 3, 1);
    this.scene.add(soleil, soleil.target, ciel, ciel.target, new AmbientLight(0xffffff, .35));
    this.soleil = soleil;

    const sol = new Mesh(new PlaneGeometry(14, 8), new ShadowMaterial({ color: 0x3a2f45, opacity: .34 }));
    sol.rotation.x = -Math.PI / 2;
    sol.receiveShadow = true;
    this.scene.add(sol);
    // Ombre de contact douce sous les pieds
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(48,38,60,.62)'); g.addColorStop(1, 'rgba(48,38,60,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    this.contact = new Mesh(new PlaneGeometry(2.1, 1.35), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }));
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.position.y = .004;
    this.scene.add(this.contact);
  }
  private soleil!: DirectionalLight;
  private contact!: Mesh<PlaneGeometry, MeshBasicMaterial>;

  /** Taille et place du robot selon la zone disponible : toujours posé sur la terrasse, jamais coupé. */
  private cadrer() {
    const l = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!l || !h) return;
    this.rendu.setSize(l, h, false);
    const petit = innerWidth <= 960; // carte sous le décor (voir se-connecter.scss)
    const part = Math.min(petit ? .76 : .6, (petit ? .62 : .72) * l / h);
    const distance = HAUTEUR / part / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
    const c = this.camera;
    c.aspect = l / h;
    c.position.set(0, 0, distance);
    c.rotation.set(-.12, 0, 0);
    c.updateProjectionMatrix();
    // Glisse la caméra le long de son axe vertical jusqu'à poser les pieds à la bonne hauteur.
    for (let i = 0; i < 3; i++) {
      c.updateMatrixWorld();
      const y = new Vector3(0, 0, 0).project(c).y, voulu = -1 + 2 * (petit ? .15 : .075);
      c.translateY((y - voulu) * HAUTEUR / part / 2);
    }
    c.updateMatrixWorld();
    this.avance = petit ? 2.6 : .45;
    const x = ((petit ? .27 : .31) - .5) * (HAUTEUR / part) * c.aspect;
    this.robot.racine.position.x = this.contact.position.x = x;
    this.soleil.position.x = x + 2.4; this.soleil.target.position.x = x;
    if (this.options.immobile) this.figer();
  }

  private ecran(o: { getWorldPosition(v: Vector3): Vector3 }): Vector2 {
    const r = this.canvas.getBoundingClientRect(), v = o.getWorldPosition(new Vector3()).project(this.camera);
    return new Vector2(r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height);
  }

  private centre(el: HTMLElement): Vector2 {
    const r = el.getBoundingClientRect();
    return new Vector2(r.left + r.width / 2, r.top + r.height / 2);
  }

  /** Point 3D situé derrière un pixel de la fenêtre, dans le plan vertical z donné. */
  private monde(p: Vector2, z: number): Vector3 {
    const r = this.canvas.getBoundingClientRect();
    const v = new Vector3((p.x - r.left) / r.width * 2 - 1, 1 - (p.y - r.top) / r.height * 2, .5).unproject(this.camera);
    const d = v.sub(this.camera.position);
    return this.camera.position.clone().addScaledVector(d, (z - this.camera.position.z) / d.z);
  }

  private changerEtat(etat: RobotEtat) {
    if (etat === this.etat) return;
    this.etat = etat;
    if (etat === 'LOADING' || etat === 'SUCCESS') this.actions.encourager.reset().play();
    this.options.surEtat(etat);
  }

  private image() {
    this.temps.update();
    const brut = this.temps.getDelta(), dt = Math.min(brut, .1), t = this.temps.getElapsed();
    this.alleger(brut);
    this.changerEtat(etatCourant(t, this.demande, t - this.dernierMouvement));

    // Apparition : le robot grandit et se pose avec un léger rebond
    const a = Math.min(1, t / FIN_APPARITION), e = 1 + 2.2 * (a - 1) ** 3 + 1.2 * (a - 1) ** 2;
    this.robot.racine.scale.setScalar(Math.max(.001, e));
    this.contact.material.opacity = a;
    this.robot.racine.position.y = this.etat === 'SUCCESS' ? Math.abs(Math.sin(t * 6)) * .12 : 0;

    if (this.etat === 'IDLE' && t > this.prochaineLecture) { this.actions.lire.reset().play(); this.prochaineLecture = t + 13; }
    this.animer(dt, t);
    this.rendu.render(this.scene, this.camera);
  }

  /** Pose fixe, sans mouvement, pour `prefers-reduced-motion`. */
  private figer() {
    this.changerEtat(this.demande ?? 'IDLE');
    this.animer(1e3, 0);
    this.rendu.render(this.scene, this.camera);
  }

  private animer(dt: number, t: number) {
    const { robot, etat } = this;
    const vers = (v: number, cible: number, vitesse: number) => MathUtils.damp(v, cible, vitesse, dt);
    const inscription = etat === 'POINT_REGISTER', montre = etat === 'POINT_LOGIN' || inscription;
    const lecture = this.actions.lire.isRunning();

    // 1. Animations enregistrées
    for (const [q, b] of this.base) q.copy(b);
    this.poids.saluer = vers(this.poids.saluer, etat === 'WAVE' ? 1 : 0, 7);
    this.poids.encourager = vers(this.poids.encourager, etat === 'LOADING' || etat === 'SUCCESS' ? 1 : 0, 11);
    this.actions.saluer.setEffectiveWeight(this.poids.saluer);
    this.actions.encourager.setEffectiveWeight(this.poids.encourager);
    this.mixer.update(Math.min(dt, 1));
    for (const [q, b] of this.base) b.copy(q);

    // 2. Tête et regard : curseur, bouton montré, carte, ou petit mouvement naturel
    const cible = montre ? this.centre(inscription ? this.cibles.inscription : this.cibles.connexion) : etat === 'FOLLOW_CURSOR' ? this.curseur : null;
    let cap = Math.sin(t * .55) * .1, inclinaison = Math.sin(t * .8) * .03, rx = Math.sin(t * .4) * .25, ry = 0;
    if (cible) {
      const p = this.ecran(robot.tete), n = Math.max(innerWidth, 700);
      const dx = MathUtils.clamp((cible.x - p.x) / n * 1.7, -1, 1), dy = MathUtils.clamp((cible.y - p.y + 60) / innerHeight * 1.4, -1, 1);
      cap = dx * .62; inclinaison = dy * .24; rx = dx; ry = -dy;
    } else if (lecture) { cap = .22; inclinaison = .3; rx = .3; ry = -1; }
    this.cap = vers(this.cap, cap, 5);
    this.inclinaison = vers(this.inclinaison, inclinaison, 5);
    robot.tete.rotation.set(this.inclinaison, this.cap - robot.racine.rotation.y, .07 + Math.sin(t * .7) * .015);
    robot.corps.rotation.z = Math.sin(t * .9) * .012;

    // 3. Bras tendu vers le vrai bouton, quelle que soit la taille de l'écran
    this.pointe = vers(this.pointe, montre ? 1 : 0, montre ? 6 : 4);
    this.viseeInscription = this.pointe < .02 ? +inscription : vers(this.viseeInscription, +inscription, 8);
    if (this.pointe > .001) {
      robot.racine.updateMatrixWorld(true);
      const o = robot.epaule.getWorldPosition(new Vector3()), z = o.z + this.avance;
      const but = this.monde(this.centre(this.cibles.connexion), z).lerp(this.monde(this.centre(this.cibles.inscription), z), this.viseeInscription);
      const repere = robot.epaule.parent!.getWorldQuaternion(new Quaternion()), inverse = repere.clone().invert();
      const viser = (p: Vector3) => new Quaternion().setFromUnitVectors(BAS, p.clone().sub(o).normalize().applyQuaternion(inverse));
      // L'index n'est pas dans l'axe du bras : on décale la visée d'autant pour que ce soit lui qui tombe sur le bouton.
      const ecart = new Vector3(robot.index.position.x, 0, robot.index.position.z).applyQuaternion(repere.multiply(viser(but)));
      robot.epaule.quaternion.slerp(viser(but.sub(ecart)), this.pointe);
      robot.coude.quaternion.slerp(new Quaternion(), this.pointe);
      robot.index.quaternion.slerp(new Quaternion(), this.pointe);
      for (const d of robot.replies) d.quaternion.slerp(FERME, this.pointe);
      robot.pouce.quaternion.slerp(POUCE_FERME, this.pointe);
    }

    // 4. Visage
    const f = this.expression, joyeux = etat !== 'IDLE' && etat !== 'FOLLOW_CURSOR';
    f.sourire = vers(f.sourire, joyeux || this.options.immobile ? 1 : .35, 8);
    f.regardX = vers(f.regardX, rx, 9); f.regardY = vers(f.regardY, ry, 9);
    if (t > this.prochainClin + .16) this.prochainClin = t + 2.2 + Math.random() * 2.6;
    f.ouverture = t > this.prochainClin ? Math.abs((t - this.prochainClin) / .08 - 1) : 1;
    const cle = [f.sourire, f.ouverture, f.regardX, f.regardY].map((v) => v.toFixed(2)).join();
    if (cle !== this.dernierVisage) { this.dernierVisage = cle; robot.visage(f); }

    // 5. Hologramme pendant l'ouverture de Keycloak
    robot.hologramme.visible = this.poids.encourager > .05 && etat !== 'SUCCESS';
    robot.hologramme.scale.setScalar(Math.max(.001, this.poids.encourager));
    robot.hologramme.rotation.y = -robot.racine.rotation.y;
    robot.hologramme.getObjectByName('orbite')!.rotation.z = -t * 4;
  }

  /** Appareil trop lent : on baisse une fois la finesse du rendu. */
  private alleger(dt: number) {
    if (this.rendu.getPixelRatio() <= 1 || ++this.images < 30 || dt > 1) return;
    this.lentes = dt > .04 ? this.lentes + 1 : 0;
    if (this.lentes > 40) { this.rendu.setPixelRatio(1); this.cadrer(); }
  }
}
