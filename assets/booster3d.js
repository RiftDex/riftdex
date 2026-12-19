/* Riftdex : ouverture de booster en vraie 3D (three.js, WebGL).
   Le booster est un volume gonflé aux bords sertis, éclairé en temps réel avec un matériau métallisé irisé.
   Seule l'image du booster (servie avec CORS par TCGplayer) sert de texture ; les dos de cartes sont dessinés ici. */
(function () {
  "use strict";
  const T = () => window.THREE;
  let chargement = null;

  // three.js n'est chargé qu'à la première ouverture, pour garder la page légère.
  function chargerThree() {
    if (window.THREE) return Promise.resolve();
    if (chargement) return chargement;
    chargement = new Promise((ok, ko) => {
      const s = document.createElement("script");
      s.src = "assets/vendor/three.min.js";
      s.onload = () => (window.THREE ? ok() : ko(new Error("three.js absent")));
      s.onerror = () => ko(new Error("three.js introuvable"));
      document.head.appendChild(s);
    });
    return chargement;
  }

  function supporte() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  }

  const COULEURS = {
    normal: { lueur: 0xbfd2ff, rim1: 0x8a7bff, rim2: 0x4fb3ff, rayons: [0.75, 0.82, 1.0] },
    epique: { lueur: 0xffd27a, rim1: 0xffb347, rim2: 0xffe7a3, rayons: [1.0, 0.82, 0.45] },
    showcase: { lueur: 0xb59bff, rim1: 0x9b6bff, rim2: 0x5ad1ff, rayons: [0.7, 0.55, 1.0] },
    signee: { lueur: 0xffffff, rim1: 0xff5fb0, rim2: 0x5fe0ff, rayons: [1.0, 0.9, 0.7] },
  };
  const PARAMS = {
    normal: { tension: 0.7, tours: 0, etincelles: 140, secousse: 0.02, lumiere: 18, rayon: 0.55 },
    epique: { tension: 1.0, tours: 0, etincelles: 260, secousse: 0.05, lumiere: 35, rayon: 0.9 },
    showcase: { tension: 1.6, tours: 1, etincelles: 420, secousse: 0.09, lumiere: 55, rayon: 1.2 },
    signee: { tension: 2.2, tours: 3, etincelles: 600, secousse: 0.12, lumiere: 70, rayon: 1.4 },
  };

  const L = 1.2, H = 2.0, SERTI = 0.12, DECHIRURE = H / 2 - 0.26; // y de la ligne de déchirure

  // ---------- Textures dessinées ----------
  function canvasTex(w, h, dessin) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    dessin(c.getContext("2d"), w, h);
    const t = new (T().CanvasTexture)(c); t.colorSpace = T().SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  function losange(g, cx, cy, r, trait) {
    g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath();
    if (trait) { g.lineWidth = trait; g.stroke(); } else g.fill();
  }
  const texDosBooster = () => canvasTex(512, 854, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, "#2b2457"); gr.addColorStop(0.5, "#120f26"); gr.addColorStop(1, "#2b2457");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(217,180,106,.35)"; g.lineWidth = 6; g.strokeRect(24, 70, w - 48, h - 140);
    g.strokeStyle = "#d9b46a"; losange(g, w / 2, h / 2, 110, 6);
    g.fillStyle = "#8a7bff"; losange(g, w / 2, h / 2, 62);
  });
  const texDosCarte = () => canvasTex(372, 520, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h * 0.45, h * 0.7);
    gr.addColorStop(0, "#3a3180"); gr.addColorStop(1, "#15122b");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = "#d9b46a"; g.lineWidth = 8; g.strokeRect(10, 10, w - 20, h - 20);
    g.lineWidth = 2; g.strokeStyle = "rgba(217,180,106,.5)"; g.strokeRect(24, 24, w - 48, h - 48);
    g.strokeStyle = "#d9b46a"; losange(g, w / 2, h / 2, 70, 5);
    g.fillStyle = "#8a7bff"; losange(g, w / 2, h / 2, 40);
  });
  // Masques de la déchirure en dents de scie : bande du haut / corps du booster.
  function texMasque(haut) {
    const t = canvasTex(256, 512, (g, w, h) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      const y0 = (H / 2 - DECHIRURE) / H * h; // depuis le haut
      g.fillStyle = "#fff"; g.beginPath();
      const dents = 22;
      if (haut) {
        g.moveTo(0, 0); g.lineTo(w, 0);
        for (let i = dents; i >= 0; i--) g.lineTo((i / dents) * w, y0 + (i % 2 ? -5 : 5));
      } else {
        for (let i = 0; i <= dents; i++) g.lineTo((i / dents) * w, y0 + (i % 2 ? -5 : 5));
        g.lineTo(w, h); g.lineTo(0, h);
      }
      g.closePath(); g.fill();
    });
    t.colorSpace = T().NoColorSpace;
    return t;
  }
  // Pointillés qui défilent le long de la ligne de déchirure.
  const texPointilles = () => {
    const t = canvasTex(64, 8, (g, w, h) => { g.fillStyle = "#fff"; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 9, h); });
    t.wrapS = T().RepeatWrapping; t.repeat.set(8, 1);
    return t;
  };
  const texPoint = () => canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.8)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });

  // ---------- Géométrie : sachet gonflé, sertis plats et striés en haut et en bas ----------
  function geoSachet(signe) {
    const g = new (T().PlaneGeometry)(L, H, 60, 100);
    const p = g.attributes.position;
    const hi = H / 2 - SERTI;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const u = Math.abs(2 * x / L), v = Math.abs(y / hi);
      let z;
      if (v >= 1) {
        z = 0.0035 * Math.sin(x * 190) * signe; // sertissage strié
      } else {
        const fx = 1 - Math.pow(u, 5), fy = 1 - Math.pow(v, 7);
        z = signe * (0.1 * fx * fy + 0.0035 * Math.sin(x * 23 + y * 11) * fx * fy);
      }
      p.setZ(i, z);
    }
    g.computeVertexNormals();
    return g;
  }

  // ---------- Matériaux additifs : rayon de lumière et soleil ----------
  function matRayon(couleur) {
    return new (T().ShaderMaterial)({
      uniforms: { c: { value: new (T().Color)(couleur) }, f: { value: 0 } },
      vertexShader: "varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }",
      fragmentShader: "uniform vec3 c; uniform float f; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float bord=pow(abs(dot(vN,vV)),1.6); float a=bord*pow(1.-vUv.y,1.4)*f; gl_FragColor=vec4(c*a*1.6,a); }",
      transparent: true, depthWrite: false, blending: T().AdditiveBlending, side: T().DoubleSide,
    });
  }
  function matSoleil(rgb, arcenciel) {
    return new (T().ShaderMaterial)({
      uniforms: { t: { value: 0 }, f: { value: 0 }, c: { value: new (T().Vector3)(...rgb) }, arc: { value: arcenciel ? 1 : 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform float t; uniform float f; uniform vec3 c; uniform float arc; varying vec2 vUv;
        vec3 hsv(float h){ vec3 k=abs(fract(h+vec3(0.,.666,.333))*6.-3.); return clamp(k-1.,0.,1.); }
        void main(){ vec2 p=vUv-.5; float r=length(p)*2.; float a=atan(p.y,p.x);
          float rayons=pow(.5+.5*sin(a*18.+t*.6),6.)+.6*pow(.5+.5*sin(a*7.-t*.35),8.);
          float fond=exp(-r*2.2); float m=(rayons*.55+fond*1.2)*smoothstep(1.,.05,r)*f;
          vec3 col=mix(c, hsv(a/6.2831+t*.08), arc);
          gl_FragColor=vec4(col*m, m); }`,
      transparent: true, depthWrite: false, blending: T().AdditiveBlending,
    });
  }

  // ---------- Petit moteur d'animation ----------
  const ease = {
    out3: (t) => 1 - Math.pow(1 - t, 3), inout3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out5: (t) => 1 - Math.pow(1 - t, 5), in2: (t) => t * t, outBack: (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  };

  function ouvrir(opts) {
    return chargerThree().then(() => new Promise((fini, echec) => {
      try { scene(opts, fini); } catch (e) { echec(e); }
    }));
  }

  function scene(o, fini) {
    const THREE = T();
    const niveau = o.niveau, C = COULEURS[niveau], P = PARAMS[niveau];
    const hote = o.conteneur;

    const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    rendu.setPixelRatio(Math.min(devicePixelRatio, 2));
    rendu.outputColorSpace = THREE.SRGBColorSpace;
    rendu.toneMapping = THREE.ACESFilmicToneMapping;
    rendu.toneMappingExposure = 1.05;
    rendu.domElement.className = "toile-3d";
    hote.appendChild(rendu.domElement);

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    cam.position.set(0, 0, 6.2);

    // Environnement de reflets : des panneaux lumineux autour, pour que le métal du booster vive quand il tourne.
    const pm = new THREE.PMREMGenerator(rendu);
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0b0918, side: THREE.BackSide })));
    const panneau = (c, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    panneau(0xffffff, 0, 6, 6, 10, 2.2); panneau(new THREE.Color(C.rim1).multiplyScalar(3), -8, 1, 2, 3, 9); panneau(new THREE.Color(C.rim2).multiplyScalar(3), 8, -1, 2, 3, 9);
    panneau(0xfff1d6, 4, 5, -6, 6, 1.5); panneau(0x6a5cff, -5, -5, 4, 7, 1.5);
    const envTex = pm.fromScene(env, 0.035).texture;
    sc.environment = envTex;

    sc.add(new THREE.AmbientLight(0xffffff, 0.35));
    const cle = new THREE.DirectionalLight(0xffffff, 2.2); cle.position.set(2.5, 3, 5); sc.add(cle);
    const rim1 = new THREE.PointLight(C.rim1, 18, 12); rim1.position.set(-2.6, 1.6, -1.5); sc.add(rim1);
    const rim2 = new THREE.PointLight(C.rim2, 14, 12); rim2.position.set(2.6, -1.4, -1.2); sc.add(rim2);
    const faille = new THREE.PointLight(C.lueur, 0, 8); sc.add(faille);

    // Soleil de rayons derrière le booster.
    const soleil = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), matSoleil(C.rayons, niveau === "signee"));
    soleil.position.z = -4; sc.add(soleil);

    // ---------- Le booster ----------
    const racine = new THREE.Group(); sc.add(racine);
    const sachet = new THREE.Group(); racine.add(sachet);
    const geoAvant = geoSachet(1), geoArriere = geoSachet(-1);
    const texDos = texDosBooster();
    const avant = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12,
      iridescence: niveau === "normal" ? 0.35 : 0.8, iridescenceIOR: 1.35, envMapIntensity: 1.3, alphaTest: 0.5 });
    const arriere = new THREE.MeshPhysicalMaterial({ map: texDos, metalness: 0.7, roughness: 0.28, clearcoat: 1, iridescence: 0.5, envMapIntensity: 1.2, side: THREE.BackSide, alphaTest: 0.5 });
    const masqueHaut = texMasque(true), masqueBas = texMasque(false);
    const avantHaut = avant.clone(), avantBas = avant.clone(), arriereHaut = arriere.clone(), arriereBas = arriere.clone();
    avantHaut.alphaMap = masqueHaut; arriereHaut.alphaMap = masqueHaut; avantBas.alphaMap = masqueBas; arriereBas.alphaMap = masqueBas;

    const corps = new THREE.Group(); sachet.add(corps);
    corps.add(new THREE.Mesh(geoAvant, avantBas), new THREE.Mesh(geoArriere, arriereBas));
    const bande = new THREE.Group(); bande.position.y = DECHIRURE + 0.13; sachet.add(bande);
    const mh = new THREE.Mesh(geoAvant, avantHaut), ah = new THREE.Mesh(geoArriere, arriereHaut);
    mh.position.y = ah.position.y = -bande.position.y; bande.add(mh, ah);

    // Adresse distincte : l'image déjà affichée sans CORS dans la page ne doit pas être reprise du cache.
    const urlTex = o.image + (o.image.includes("?") ? "&" : "?") + "webgl=1";
    new THREE.TextureLoader().setCrossOrigin("anonymous").load(urlTex, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = rendu.capabilities.getMaxAnisotropy();
      const [x0, y0, x1, y1] = o.cadre || [0, 0, 100, 100];
      tex.repeat.set((x1 - x0) / 100, (y1 - y0) / 100); tex.offset.set(x0 / 100, 1 - y1 / 100);
      [avantHaut, avantBas].forEach((m) => { m.map = tex; m.needsUpdate = true; });
    }, undefined, () => { [avantHaut, avantBas].forEach((m) => { m.map = texDos; m.needsUpdate = true; }); });

    // Halo derrière le booster.
    const tPoint = texPoint();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tPoint, color: C.lueur, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(5, 5, 1); halo.position.z = -0.6; racine.add(halo);
    const eclat = new THREE.Sprite(halo.material.clone()); eclat.scale.set(0.1, 0.1, 1); eclat.position.set(0, DECHIRURE, 0.1); sachet.add(eclat);

    // Ligne de déchirure : un guide qui pulse en attente, puis la fente lumineuse qui suit le doigt.
    const geoLigne = new THREE.PlaneGeometry(L, 0.045);
    const fente = new THREE.Mesh(geoLigne, new THREE.MeshBasicMaterial({ color: C.lueur, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    fente.position.set(0, DECHIRURE, 0.075); fente.scale.x = 0.001; sachet.add(fente);
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(L * 1.02, 0.018), new THREE.MeshBasicMaterial({ map: texPointilles(), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    guide.position.set(0, DECHIRURE, 0.07); sachet.add(guide);

    // Rayon qui jaillit de l'ouverture.
    const geoR = new THREE.CylinderGeometry(1.25, 0.45, 4.5, 48, 1, true); geoR.translate(0, 2.25, 0);
    const rayon = new THREE.Mesh(geoR, matRayon(C.lueur)); rayon.position.y = DECHIRURE; rayon.scale.y = 0.01; sachet.add(rayon);

    // Cartes face cachée, rangées dans le booster.
    const geoCarte = new THREE.BoxGeometry(0.98, 1.37, 0.006);
    const matDos = new THREE.MeshStandardMaterial({ map: texDosCarte(), metalness: 0.3, roughness: 0.45 });
    // Dos officiel des cartes classiques, s'il se charge (le site en ligne l'autorise en WebGL).
    if (window.RIFTDEX_DOS) new THREE.TextureLoader().setCrossOrigin("anonymous").load(window.RIFTDEX_DOS, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = rendu.capabilities.getMaxAnisotropy();
      const ancienne = matDos.map; matDos.map = t; matDos.roughness = 0.5; matDos.metalness = 0.1; matDos.needsUpdate = true; ancienne.dispose();
    }, undefined, () => { /* on garde le dos dessiné */ });
    const matTranche = new THREE.MeshStandardMaterial({ color: 0xe9e0c8, roughness: 0.8 });
    const cartes = [];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(geoCarte, [matTranche, matTranche, matTranche, matTranche, matDos, matDos]);
      m.position.set(0, -0.12, -0.02 + i * 0.008); corps.add(m); cartes.push(m);
    }

    // ---------- Particules ----------
    const NP = 900;
    const pos = new Float32Array(NP * 3), col = new Float32Array(NP * 3), vit = new Float32Array(NP * 3), vie = new Float32Array(NP);
    const geoP = new THREE.BufferGeometry();
    geoP.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geoP.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(geoP, new THREE.PointsMaterial({ size: 0.07, map: tPoint, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sc.add(pts);
    for (let i = 0; i < NP; i++) { vie[i] = 0; pos[i * 3 + 1] = -99; }
    let prochaine = 0;
    const cTmp = new THREE.Color();
    function emettre(n, origine, force, teinte) {
      for (let k = 0; k < n; k++) {
        const i = prochaine; prochaine = (prochaine + 1) % NP;
        const a = Math.random() * Math.PI * 2, el = Math.random() * Math.PI - Math.PI / 2, v = force * (0.4 + Math.random());
        pos[i * 3] = origine.x + (Math.random() - 0.5) * 0.8; pos[i * 3 + 1] = origine.y; pos[i * 3 + 2] = origine.z;
        vit[i * 3] = Math.cos(a) * Math.cos(el) * v; vit[i * 3 + 1] = Math.abs(Math.sin(el)) * v * 1.6 + force * 0.6; vit[i * 3 + 2] = Math.sin(a) * Math.cos(el) * v;
        vie[i] = 1 + Math.random() * 1.2;
        if (teinte === "arc") cTmp.setHSL(Math.random(), 0.9, 0.65); else cTmp.set(teinte).offsetHSL(0, 0, (Math.random() - 0.3) * 0.2);
        col[i * 3] = cTmp.r; col[i * 3 + 1] = cTmp.g; col[i * 3 + 2] = cTmp.b;
      }
    }
    // Poussière de faille qui flotte en permanence.
    const poussiere = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 0.035, map: tPoint, color: C.lueur, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
    const pp = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) { pp[i * 3] = (Math.random() - 0.5) * 9; pp[i * 3 + 1] = (Math.random() - 0.5) * 6; pp[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1; }
    poussiere.geometry.setAttribute("position", new THREE.BufferAttribute(pp, 3)); sc.add(poussiere);

    // ---------- Boucle ----------
    const tweens = [];
    const tween = (duree, f, e = ease.out3) => new Promise((ok) => tweens.push({ t0: performance.now(), d: duree * 1000, f, e, ok }));
    const pause = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
    let souris = { x: 0, y: 0 }, inclX = 0, inclY = 0, secousse = 0, etape = "entree", temps = 0, dernier = performance.now(), actif = true;
    const bandeVol = { v: new THREE.Vector3(), w: new THREE.Vector3(), libre: false };
    const tailler = () => { const r = hote.getBoundingClientRect(); rendu.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.updateProjectionMatrix();
      const echelle = Math.min(1, cam.aspect / 0.75); racine.scale.setScalar(echelle); };
    tailler(); addEventListener("resize", tailler);

    function boucle(now) {
      if (!actif) return;
      const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now; temps += dt;
      for (let i = tweens.length - 1; i >= 0; i--) {
        const k = tweens[i], t = Math.min(1, (now - k.t0) / k.d);
        k.f(k.e(t)); if (t >= 1) { tweens.splice(i, 1); k.ok(); }
      }
      if (etape === "attente" || etape === "entree") {
        inclY += (souris.x * 0.55 - inclY) * 0.08; inclX += (souris.y * 0.35 - inclX) * 0.08;
      } else { inclY *= 0.92; inclX *= 0.92; }
      sachet.rotation.x = inclX + Math.sin(temps * 1.3) * 0.03;
      sachet.rotation.z = Math.sin(temps * 0.9) * 0.025;
      sachet.position.y = Math.sin(temps * 1.6) * 0.06;
      racine.rotation.y = inclY;
      if (secousse > 0) { cam.position.x = (Math.random() - 0.5) * secousse; cam.position.y = (Math.random() - 0.5) * secousse; } else { cam.position.x *= 0.8; cam.position.y *= 0.8; }
      if (etape === "attente") { guide.material.opacity = 0.35 + 0.35 * Math.sin(temps * 4); guide.material.map.offset.x = -temps * 0.6; }
      else guide.material.opacity *= 0.85;
      soleil.material.uniforms.t.value = temps; soleil.rotation.z = temps * 0.05;
      poussiere.rotation.y = temps * 0.02; poussiere.position.y = Math.sin(temps * 0.3) * 0.2;
      if (bandeVol.libre) {
        bandeVol.v.y -= 7 * dt;
        bande.position.addScaledVector(bandeVol.v, dt);
        bande.rotation.x += bandeVol.w.x * dt; bande.rotation.y += bandeVol.w.y * dt; bande.rotation.z += bandeVol.w.z * dt;
      }
      for (let i = 0; i < NP; i++) {
        if (vie[i] <= 0) continue;
        vie[i] -= dt;
        vit[i * 3 + 1] -= 2.2 * dt; vit[i * 3] *= 0.985; vit[i * 3 + 2] *= 0.985;
        pos[i * 3] += vit[i * 3] * dt; pos[i * 3 + 1] += vit[i * 3 + 1] * dt; pos[i * 3 + 2] += vit[i * 3 + 2] * dt;
        if (vie[i] <= 0) pos[i * 3 + 1] = -99;
        else { const f = Math.min(1, vie[i]); col[i * 3] *= 0.995 + 0.005 * f; col[i * 3 + 1] *= 0.995 + 0.005 * f; col[i * 3 + 2] *= 0.995 + 0.005 * f; }
      }
      geoP.attributes.position.needsUpdate = true; geoP.attributes.color.needsUpdate = true;
      rendu.render(sc, cam);
      requestAnimationFrame(boucle);
    }
    requestAnimationFrame(boucle);

    const bouger = (e) => { const r = hote.getBoundingClientRect(); souris.x = ((e.clientX - r.left) / r.width - 0.5) * 2; souris.y = ((e.clientY - r.top) / r.height - 0.5) * 2; };
    hote.addEventListener("pointermove", bouger);

    function nettoyer() {
      actif = false; removeEventListener("resize", tailler); hote.removeEventListener("pointermove", bouger);
      sc.traverse((x) => { if (x.geometry) x.geometry.dispose(); const m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((k) => { ["map", "alphaMap"].forEach((t) => k[t] && k[t].dispose()); k.dispose(); }); });
      envTex.dispose(); pm.dispose(); rendu.dispose(); rendu.domElement.remove();
    }

    if (o.controle) {
      o.controle.arreter = () => { if (actif) nettoyer(); };
      if (o.controle.abandon) { nettoyer(); return; }
    }

    // ---------- Geste de déchirure ----------
    // Bords de la ligne de déchirure à l'écran, recalculés à chaque mouvement (le booster bouge).
    const vA = new THREE.Vector3(), vB = new THREE.Vector3();
    function ligneEcran() {
      const r = hote.getBoundingClientRect();
      const proj = (v) => { sachet.localToWorld(v); v.project(cam); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; };
      const a = proj(vA.set(-L / 2, DECHIRURE, 0)), b = proj(vB.set(L / 2, DECHIRURE, 0));
      vA.set(0, H / 2, 0); vB.set(0, -H / 2, 0);
      const h = Math.abs(proj(vA).y - proj(vB).y);
      return { g: a.x, d: b.x, y: (a.y + b.y) / 2, h };
    }
    const SEUIL = 0.8; // part de la largeur à parcourir pour ouvrir
    function attendreGeste() {
      return new Promise((ok) => {
        let suivi = null, dernierSon = 0, fini = false;
        hote.style.touchAction = "none";
        const l0 = ligneEcran(); hote.dataset.ligne = [l0.g, l0.d, l0.y].map(Math.round).join(","); // repère, utile aux tests
        const finir = (sens) => {
          if (fini) return; fini = true;
          hote.removeEventListener("pointerdown", bas); hote.removeEventListener("pointermove", glisse);
          hote.removeEventListener("pointerup", haut); hote.removeEventListener("pointercancel", haut);
          o.attendreClic && o.attendreClic(null);
          ok(sens);
        };
        const lache = () => {
          suivi = null;
          const s0 = fente.scale.x, x0 = fente.position.x, r0 = bande.rotation.z, p0 = bande.position.y;
          tween(0.35, (t) => { fente.scale.x = Math.max(0.001, s0 * (1 - t)); fente.position.x = x0 * (1 - t); fente.material.opacity = 1 - t; bande.rotation.z = r0 * (1 - t); bande.position.y = p0 + (DECHIRURE + 0.13 - p0) * t; });
        };
        const bas = (e) => {
          if (fini || etape !== "attente") return;
          const l = ligneEcran(), tol = Math.max(36, l.h * 0.16), m = (l.d - l.g) * 0.15;
          if (Math.abs(e.clientY - l.y) > tol || e.clientX < l.g - m || e.clientX > l.d + m) { o.horsLigne && o.horsLigne(); return; }
          suivi = { x0: e.clientX, sens: 0, prog: 0 };
          try { hote.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
          o.son("froissement");
        };
        const glisse = (e) => {
          if (!suivi || fini) return;
          const l = ligneEcran(), large = l.d - l.g, tol = Math.max(60, l.h * 0.3);
          if (Math.abs(e.clientY - l.y) > tol) { lache(); return; } // trop loin de la ligne : la déchirure s'arrête
          const dx = e.clientX - suivi.x0;
          if (!suivi.sens && Math.abs(dx) > 8) suivi.sens = Math.sign(dx);
          if (!suivi.sens) return;
          if (Math.sign(dx) !== suivi.sens) { suivi.prog = 0; }
          suivi.prog = Math.max(suivi.prog, Math.min(1, Math.max(0, dx * suivi.sens) / large));
          // La fente part du point de contact et suit le doigt.
          const lx0 = -L / 2 + L * Math.min(1, Math.max(0, (suivi.x0 - l.g) / large));
          const lx1 = Math.min(L / 2, Math.max(-L / 2, lx0 + suivi.sens * suivi.prog * L));
          fente.position.x = (lx0 + lx1) / 2; fente.scale.x = Math.max(0.001, Math.abs(lx1 - lx0) / L); fente.material.opacity = 1;
          bande.rotation.z = -suivi.sens * 0.1 * suivi.prog; bande.position.y = DECHIRURE + 0.13 + 0.05 * suivi.prog;
          secousse = P.secousse * (0.25 + suivi.prog);
          faille.position.set(0, 0, 0); const pt = new THREE.Vector3(lx1, DECHIRURE, 0.08); sachet.localToWorld(pt);
          faille.position.copy(pt).add(new THREE.Vector3(0, 0.2, 0.4)); faille.intensity = P.lumiere * 0.35 * suivi.prog;
          emettre(3, pt, 0.5, niveau === "signee" ? "arc" : C.lueur);
          const now = performance.now();
          if (now - dernierSon > 110) { dernierSon = now; o.son("froissement"); }
          o.progres && o.progres(suivi.prog);
          if (suivi.prog >= SEUIL) {
            const sens = suivi.sens; suivi = null;
            const xf = fente.position.x, sf = fente.scale.x, cible = sens > 0 ? L / 2 : -L / 2, debut = xf - sens * sf * L / 2;
            tween(0.12, (t) => { const fin = debut + (cible - debut) * 1; const bout = (xf + sens * sf * L / 2) + (cible - (xf + sens * sf * L / 2)) * t; fente.position.x = (debut + bout) / 2; fente.scale.x = Math.abs(bout - debut) / L; void fin; }).then(() => finir(sens));
          }
        };
        const haut = () => { if (suivi && !fini) lache(); };
        hote.addEventListener("pointerdown", bas); hote.addEventListener("pointermove", glisse);
        hote.addEventListener("pointerup", haut); hote.addEventListener("pointercancel", haut);
        // Clavier (Entrée ou Espace) : la déchirure se fait toute seule, de gauche à droite.
        o.attendreClic && o.attendreClic(() => {
          if (fini) return;
          tween(0.45, (t) => { fente.position.x = -L / 2 + L * t / 2; fente.scale.x = Math.max(0.001, t); fente.material.opacity = 1; }).then(() => finir(1));
        });
      });
    }

    // ---------- Séquence ----------
    (async () => {
      const origine = new THREE.Vector3();
      o.son("arrivee");
      sachet.position.set(0, 0, 0);
      racine.position.set(0, -4.5, -8); sachet.rotation.y = -Math.PI * 4;
      await tween(1.7, (t) => {
        racine.position.set(0, -4.5 * (1 - t), -8 * (1 - t));
        sachet.rotation.y = -Math.PI * 4 * (1 - t);
        halo.material.opacity = 0.25 * t; soleil.material.uniforms.f.value = (niveau === "normal" ? 0.18 : 0.3) * t;
      }, ease.out5);

      // Tension : le booster vibre, la lumière monte. Présage tournoyant pour Showcase et Showcase signée.
      o.son(P.tours ? "presage" : "tension", niveau);
      if (P.tours) o.presage && o.presage();
      const rotDepart = sachet.rotation.y;
      await tween(P.tension, (t) => {
        secousse = P.secousse * t;
        sachet.rotation.y = rotDepart + Math.PI * 2 * P.tours * ease.inout3(t);
        racine.position.z = 0.9 * t; racine.position.y = (P.tours ? 0.25 : 0.05) * t;
        halo.material.opacity = 0.25 + 0.6 * t; halo.scale.setScalar(5 + 3 * t);
        soleil.material.uniforms.f.value = (niveau === "normal" ? 0.18 : 0.3) + (niveau === "normal" ? 0.2 : 0.9) * t;
        rim1.intensity = 18 + 40 * t; rim2.intensity = 14 + 30 * t;
        eclat.material.opacity = t; eclat.scale.setScalar(0.1 + 0.8 * t);
      }, ease.in2);

      secousse = P.secousse * 0.25;
      etape = "attente";
      o.pret && o.pret();
      const sens = await attendreGeste();
      etape = "ouverture";
      secousse = P.secousse;

      // Déchirure : la bande du haut s'envole, flash, rayon et gerbe d'étincelles.
      o.son("dechirure"); o.dechirure && o.dechirure();
      setTimeout(() => o.son("lumiere", niveau), 120);
      bandeVol.v.set(sens * (1.6 + Math.random()), 3.4, 1.6); bandeVol.w.set(4, 2 * sens, 7 * sens); bandeVol.libre = true;
      tween(0.35, (t) => { fente.material.opacity = 1 - t; });
      secousse = P.secousse * 2.2;
      origine.set(0, DECHIRURE, 0.05); sachet.localToWorld(origine);
      emettre(P.etincelles, origine, niveau === "normal" ? 1.6 : 2.4, niveau === "signee" ? "arc" : C.lueur);
      tween(0.5, (t) => { secousse = P.secousse * 2.2 * (1 - t); });
      tween(0.25, (t) => { faille.intensity = P.lumiere * t; eclat.scale.setScalar(0.9 + (niveau === "normal" ? 1.2 : 3) * t); });
      faille.position.copy(origine).add(new THREE.Vector3(0, 0.3, 0.4));
      await tween(0.9, (t) => { rayon.scale.y = Math.max(0.01, t); rayon.material.uniforms.f.value = P.rayon * t; }, ease.out3);
      tween(1.2, (t) => { faille.intensity = P.lumiere * (1 - 0.75 * t); eclat.scale.setScalar((niveau === "normal" ? 2.1 : 3.9) - (niveau === "normal" ? 1 : 2.5) * t); });
      if (niveau !== "normal") {
        const pluie = setInterval(() => { const p2 = origine.clone(); emettre(niveau === "signee" ? 18 : 8, p2, 1.2, niveau === "signee" ? "arc" : C.lueur); }, 80);
        setTimeout(() => clearInterval(pluie), { epique: 700, showcase: 1400, signee: 2200 }[niveau]);
        await pause({ epique: 0.3, showcase: 0.7, signee: 1.1 }[niveau]);
      }

      // Les cartes montent hors du booster et s'ouvrent en éventail.
      o.son("sortie");
      await tween(1.1, (t) => {
        cartes.forEach((m, i) => {
          const k = Math.min(1, Math.max(0, t * 1.4 - i * 0.06));
          const e = ease.outBack(k);
          m.position.y = -0.12 + 1.35 * e;
          m.position.x = (i - 3) * 0.2 * e;
          m.position.z = -0.02 + i * 0.008 + 0.12 * e;
          m.rotation.z = -(i - 3) * 0.12 * e;
        });
      }, (t) => t);
      await pause(0.25);

      // Le booster vide retombe, les cartes viennent au premier plan puis la scène s'efface.
      const z0 = racine.position.z;
      tween(0.9, (t) => { corps.position.y = -6 * t; corps.rotation.x = 0.9 * t; rayon.material.uniforms.f.value = P.rayon * (1 - t); halo.material.opacity = 0.85 * (1 - t); });
      cartes.forEach((m) => { corps.remove(m); m.position.add(new THREE.Vector3(0, 0, 0)); sachet.add(m); });
      await tween(0.9, (t) => {
        cartes.forEach((m, i) => { m.position.y = 1.23 - 1.23 * t; m.position.z = 0.1 + i * 0.008 + 1.6 * t; m.rotation.z = -(i - 3) * 0.12 * (1 - t); m.position.x = (i - 3) * 0.2 * (1 - t); });
        racine.position.z = z0 * (1 - t);
      }, ease.inout3);
      fini({ fermer: () => { tween(0.4, (t) => { rendu.domElement.style.opacity = String(1 - t); }).then(nettoyer); } });
    })();

  }

  window.Booster3D = { supporte, ouvrir, prechauffer: () => chargerThree().catch(() => {}) };
})();
