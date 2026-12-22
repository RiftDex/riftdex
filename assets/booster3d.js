/* Riftdex : ouverture de booster en vraie 3D (three.js, WebGL).
   Le booster est un volume gonflé aux bords sertis, avec les plis d'un vrai film, éclairé comme en studio.
   Le même sachet sert au carrousel du Pack Vault (carrousel()) et à l'ouverture (ouvrir()).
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
    normal: { tension: 0.7, tours: 0, etincelles: 140, secousse: 0.02, lumiere: 7, rayon: 0.45 },
    epique: { tension: 1.0, tours: 0, etincelles: 260, secousse: 0.05, lumiere: 35, rayon: 0.9 },
    showcase: { tension: 1.6, tours: 1, etincelles: 420, secousse: 0.09, lumiere: 55, rayon: 1.2 },
    signee: { tension: 2.2, tours: 3, etincelles: 600, secousse: 0.12, lumiere: 70, rayon: 1.4 },
  };

  const L = 1.2, H = 2.0, SERTI = 0.12, DECHIRURE = H / 2 - 0.17; // y de la ligne de déchirure, juste sous le sertissage
  const PIVOT = DECHIRURE + 0.085; // milieu de la bande arrachée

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
  // Dos du sachet, à la couleur de l'extension : couture verticale au milieu, comme sur un vrai booster.
  const texDosBooster = (teinte) => canvasTex(512, 854, (g, w, h) => {
    const c = new (T().Color)(teinte || 0x2b2457), sombre = c.clone().multiplyScalar(0.45), css = (k) => "#" + k.getHexString();
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, css(c)); gr.addColorStop(0.5, css(sombre)); gr.addColorStop(1, css(c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const co = g.createLinearGradient(w * 0.44, 0, w * 0.56, 0);
    co.addColorStop(0, "rgba(255,255,255,.22)"); co.addColorStop(0.12, "rgba(255,255,255,.05)"); co.addColorStop(0.86, "rgba(0,0,0,.05)"); co.addColorStop(1, "rgba(0,0,0,.4)");
    g.fillStyle = co; g.fillRect(w * 0.44, 0, w * 0.12, h);
    g.strokeStyle = "rgba(217,180,106,.45)"; g.lineWidth = 5; g.strokeRect(34, 84, w - 68, h - 168);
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
  // Masques : bande du haut, corps, ou sachet entier. Les bords sertis sont coupés en fines dents, comme les vrais.
  function texMasque(partie) {
    const t = canvasTex(1024, 1024, (g, w, h) => {
      g.fillStyle = "#000"; g.fillRect(0, 0, w, h);
      const y0 = (H / 2 - DECHIRURE) / H * h, dents = 46, coupe = 64;
      const bordHaut = () => { for (let i = 0; i <= coupe; i++) g.lineTo((i / coupe) * w, i % 2 ? 7 : 0); };
      const bordBas = () => { for (let i = coupe; i >= 0; i--) g.lineTo((i / coupe) * w, i % 2 ? h - 7 : h); };
      const zig = (i) => y0 + (i % 2 ? -3.5 : 3.5) + 2.5 * Math.sin(i * 0.9) + 1.5 * Math.sin(i * 2.3);
      g.fillStyle = "#fff"; g.beginPath();
      if (partie === "haut") { bordHaut(); for (let i = dents; i >= 0; i--) g.lineTo((i / dents) * w, zig(i)); }
      else if (partie === "bas") { for (let i = 0; i <= dents; i++) g.lineTo((i / dents) * w, zig(i)); bordBas(); }
      else { bordHaut(); bordBas(); }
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
  // Lumière douce qui filtre par la fente, plus vive au centre du trait.
  const texFente = () => canvasTex(128, 32, (g, w, h) => {
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, "rgba(255,255,255,0)"); v.addColorStop(0.42, "rgba(255,255,255,.35)"); v.addColorStop(0.5, "rgba(255,255,255,.95)"); v.addColorStop(0.58, "rgba(255,255,255,.35)"); v.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "destination-in";
    const u = g.createLinearGradient(0, 0, w, 0); u.addColorStop(0, "rgba(0,0,0,0)"); u.addColorStop(0.12, "#000"); u.addColorStop(0.88, "#000"); u.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = u; g.fillRect(0, 0, w, h);
  });
  const texPoint = () => canvasTex(64, 64, (g, w) => {
    const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,.8)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, w, w);
  });

  // ---------- Géométrie : sachet gonflé ----------
  // Bruit doux, toujours le même : tous les boosters partagent les mêmes plis.
  const alea = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
  function bruit(x, y) {
    const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
    return (alea(i, j) * (1 - u) + alea(i + 1, j) * u) * (1 - v) + (alea(i, j + 1) * (1 - u) + alea(i + 1, j + 1) * u) * v;
  }
  // Coussin de film : plat au centre (les cartes), arrondi aux flancs, froncé près des sertis, taille légèrement pincée.
  function geoSachet(signe, nx = 72, ny = 120) {
    const g = new (T().PlaneGeometry)(L, H, nx, ny);
    const p = g.attributes.position, hi = H / 2 - SERTI;
    for (let i = 0; i < p.count; i++) {
      const u = 2 * p.getX(i) / L, y = p.getY(i), v = y / hi, av = Math.min(1, Math.abs(v)), au = Math.min(1, Math.abs(u));
      const x = u * L / 2 * (1 - 0.03 * (1 - Math.pow(av, 4)));
      // Ondulation commune aux deux faces : un sachet n'est jamais parfaitement plat.
      const onde = 0.012 * Math.sin(u * 2.6 + 0.6) * Math.pow(Math.abs(y) / (H / 2), 6) * Math.sign(y);
      let z = onde + signe * 0.002;
      if (Math.abs(v) < 1) {
        const fx = Math.pow(1 - Math.pow(au, 2.8), 0.62), fy = 1 - Math.pow(av, 6), pres = Math.exp(-(1 - av) * 7);
        const fronces = 0.016 * (bruit(u * 5 + 9, (v > 0 ? 3 : 8)) - 0.5) * pres * 2;
        const bosses = 0.012 * (bruit(u * 1.7 + 4, v * 2.3 + 6) - 0.5);
        z += signe * fx * fy * (0.105 + fronces + bosses);
      }
      p.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }
  // Relief fin du film (plis, fronces, stries des sertis), calculé une fois puis réutilisé.
  let relief = null;
  function texRelief() {
    if (relief) return relief;
    const w = 384, h = 640, z = new Float32Array(w * h);
    // Quelques plis francs, surtout vers les coins et les bords, jamais en travers du visage de l'illustration.
    const plis = [[0.02, 0.1, 0.2, 0.22, 1], [0.98, 0.09, 0.8, 0.2, 1], [0.03, 0.93, 0.22, 0.8, 1], [0.97, 0.92, 0.76, 0.81, 0.9], [0.3, 0.07, 0.34, 0.17, 0.7], [0.62, 0.07, 0.6, 0.15, 0.7],
      [0.4, 0.93, 0.37, 0.84, 0.7], [0.68, 0.93, 0.71, 0.83, 0.7], [0, 0.4, 0.13, 0.35, 0.8], [1, 0.55, 0.88, 0.6, 0.8], [0, 0.68, 0.1, 0.72, 0.6], [1, 0.3, 0.9, 0.27, 0.6], [0.14, 0.07, 0.17, 0.14, 0.7], [0.84, 0.93, 0.82, 0.85, 0.7]];
    const serti = SERTI / H;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i / w, y = j / h; let e;
      if (y < serti || y > 1 - serti) e = 0.55 * Math.sin(x * Math.PI * 2 * 62) + 0.3 * (bruit(x * 9, y * 40) - 0.5);
      else {
        const bord = Math.min(1, Math.min(y - serti, 1 - serti - y) / 0.13), cote = Math.min(1, Math.min(x, 1 - x) / 0.2);
        e = 5 * (bruit(x * 4 + 2, y * 6 + 1) - 0.5) + 2.2 * (1 - Math.abs(2 * bruit(x * 7 + y * 4, y * 9 - x * 3) - 1)) * (0.35 + 0.65 * (1 - cote));
        e += 5 * (bruit(x * 26, y * 3.2) - 0.5) * (1 - bord) * (1 - bord);
        for (const [x0, y0, x1, y1, f] of plis) {
          const dx = x1 - x0, dy = (y1 - y0) * 1.667, px = x - x0, py = (y - y0) * 1.667, l2 = dx * dx + dy * dy;
          const t = (px * dx + py * dy) / l2; if (t < 0 || t > 1) continue;
          const d = (px * dy - py * dx) / Math.sqrt(l2);
          if (Math.abs(d) < 0.05) e += 4.5 * f * Math.exp(-d * d / 0.00022) * (1 - t) * Math.min(1, t * 8);
        }
      }
      z[j * w + i] = e;
    }
    const px = new Uint8Array(w * h * 4);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const gx = z[j * w + Math.min(w - 1, i + 1)] - z[j * w + Math.max(0, i - 1)], gy = z[Math.min(h - 1, j + 1) * w + i] - z[Math.max(0, j - 1) * w + i];
      const nx = -gx * 0.9, ny = gy * 0.9, n = 1 / Math.sqrt(nx * nx + ny * ny + 1), k = ((h - 1 - j) * w + i) * 4;
      px[k] = (nx * n * 0.5 + 0.5) * 255; px[k + 1] = (ny * n * 0.5 + 0.5) * 255; px[k + 2] = (n * 0.5 + 0.5) * 255; px[k + 3] = 255;
    }
    relief = new (T().DataTexture)(px, w, h);
    relief.magFilter = T().LinearFilter; relief.minFilter = T().LinearMipmapLinearFilter; relief.generateMipmaps = true; relief.anisotropy = 8; relief.needsUpdate = true;
    return relief;
  }

  // ---------- Studio : tons fidèles et boîtes à lumière ----------
  // Courbe « neutre » (Khronos PBR Neutral) : les couleurs des illustrations restent celles d'origine, seuls les éclats s'adoucissent.
  function tonsNeutres(rendu) {
    const THREE = T(), k = "tonemapping_pars_fragment", vide = "vec3 CustomToneMapping( vec3 color ) { return color; }";
    THREE.ShaderChunk[k] = THREE.ShaderChunk[k].replace(vide, `vec3 CustomToneMapping( vec3 color ) {
      color *= toneMappingExposure; float x = min(color.r, min(color.g, color.b)); float o = x < .08 ? x - 6.25 * x * x : .04; color -= o;
      float m = max(color.r, max(color.g, color.b)); if (m < .76) return color;
      float d = .24, n = 1. - d * d / (m + d - .76); color *= n / m; return mix(color, vec3(n), 1. - 1. / (.15 * (m - n) + 1.)); }`);
    rendu.toneMapping = THREE.CustomToneMapping; rendu.toneMappingExposure = 1;
  }
  function studio(rendu, sc) {
    const THREE = T(), pm = new THREE.PMREMGenerator(rendu), env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1b1930, side: THREE.BackSide })));
    const boite = (c, f, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(f), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    boite(0xffffff, 5, 0, 8, 5, 9, 2.4);        // plafonnier
    boite(0xf2f4ff, 6, -7, 1.5, 5, 1.1, 10);    // longue boîte à gauche
    boite(0xfff3e2, 5, 7.5, 0, 4, 1.4, 9);      // longue boîte à droite
    boite(0xffffff, 0.5, 0, 0, 12, 14, 9);      // grand voile doux derrière la caméra
    boite(0x9a8cff, 3, -4, -7, 3, 7, 1.6);      // contre-jour violet au sol
    const tex = pm.fromScene(env, 0.02).texture; sc.environment = tex;
    env.traverse((x) => { if (x.geometry) { x.geometry.dispose(); x.material.dispose(); } });
    sc.add(new THREE.AmbientLight(0xffffff, 0.42));
    const cle = new THREE.DirectionalLight(0xffffff, 1.25); cle.position.set(-2, 3.2, 5); sc.add(cle);
    return { cle, dispose: () => { tex.dispose(); pm.dispose(); } };
  }

  // ---------- Le sachet : corps et bande à arracher ----------
  // Couleur dominante de l'image (pixels saturés d'abord), pour teinter le dos et l'ambiance.
  function couleurDe(img, cadre) {
    try {
      const c = document.createElement("canvas"); c.width = c.height = 24;
      const g = c.getContext("2d", { willReadFrequently: true }), [x0, y0, x1, y1] = cadre || [0, 0, 100, 100], w = img.naturalWidth / 100, h = img.naturalHeight / 100;
      g.drawImage(img, x0 * w, y0 * h, (x1 - x0) * w, (y1 - y0) * h, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data; let r = 0, v = 0, b = 0, p = 0;
      for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
        if (x > 3 && x < 20 && y > 2 && y < 21) continue; // le bord du sachet, pas l'illustration
        const i = (y * 24 + x) * 4; if (Math.min(d[i], d[i + 1], d[i + 2]) > 222) continue; // fond blanc de la photo
        const k = 0.05 + (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255;
        r += d[i] * k; v += d[i + 1] * k; b += d[i + 2] * k; p += k;
      }
      if (!p) return null;
      return new (T().Color)().setRGB(r / p / 255, v / p / 255, b / p / 255, T().SRGBColorSpace);
    } catch (e) { return null; }
  }
  // Image du booster, recadrée, avec le dos à sa couleur. Une même image peut habiller plusieurs sachets.
  function chargerVisuel(o) {
    const THREE = T();
    // Adresse distincte : l'image déjà affichée sans CORS dans la page ne doit pas être reprise du cache.
    const url = o.image + (o.image.includes("?") ? "&" : "?") + "webgl=1";
    return new Promise((ok) => new THREE.TextureLoader().setCrossOrigin("anonymous").load(url, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = o.max || 8;
      // Un demi pour cent de marge : le fond blanc de la photo ne doit pas dépasser au bord du film.
      const [x0, y0, x1, y1] = (o.cadre || [0, 0, 100, 100]).map((v, k) => v + (k < 2 ? 0.6 : -0.6));
      tex.repeat.set((x1 - x0) / 100, (y1 - y0) / 100); tex.offset.set(x0 / 100, 1 - y1 / 100);
      const couleur = couleurDe(tex.image, o.cadre); ok({ tex, dos: texDosBooster(couleur), couleur, ok: true });
    }, undefined, () => ok({ tex: texDosBooster(), dos: texDosBooster(), couleur: null, ok: false })));
  }
  function creerSachet(o) {
    const THREE = T();
    // pli : déformation de la bande (front de déchirure, sens, force) et ouverture de la bouche du sachet.
    const pli = { front: { value: -L / 2 }, sens: { value: 1 }, force: { value: 0 }, bouche: { value: 0 } };
    const deformer = (m, bande, signe) => {
      const u = { uFront: pli.front, uSens: pli.sens, uForce: pli.force, uBouche: pli.bouche, uBande: { value: bande ? 1 : 0 }, uSigne: { value: signe } };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = "uniform float uFront, uSens, uForce, uBouche, uBande, uSigne;\n" + sh.vertexShader
          .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
            float retard = max(0., (uFront - position.x) * uSens), ang = uBande * uForce * 1.55 * smoothstep(0., .5, retard), ca = cos(ang), sa = sin(ang);
            objectNormal = vec3(objectNormal.x, objectNormal.y * ca - objectNormal.z * sa, objectNormal.y * sa + objectNormal.z * ca);`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            float yb = position.y - ${DECHIRURE.toFixed(4)};
            if (uBande > .5) { transformed.y = ${DECHIRURE.toFixed(4)} + yb * ca - position.z * sa; transformed.z = yb * sa + position.z * ca + uForce * .10 * smoothstep(0., .5, retard); }
            else transformed.z += uSigne * uBouche * exp(min(0., yb) * 5.) * (1. - pow(abs(position.x) / ${(L / 2).toFixed(4)}, 3.));`);
        // L'intérieur du film est argenté et mat.
        sh.fragmentShader = "uniform float uSigne;\n" + sh.fragmentShader
          .replace("#include <map_fragment>", "bool dedans = gl_FrontFacing != (uSigne > 0.);\n#include <map_fragment>\nif (dedans) diffuseColor.rgb = vec3(.62, .63, .68);")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nif (dedans) totalEmissiveRadiance = vec3(0.);");
      };
      return m;
    };
    const film = (masque, bande, signe) => deformer(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, metalness: 0.22, roughness: 0.33, normalMap: texRelief(), normalScale: new THREE.Vector2(0.5, 0.5),
      clearcoat: 1, clearcoatRoughness: 0.16, clearcoatNormalMap: texRelief(), clearcoatNormalScale: new THREE.Vector2(0.55, 0.55),
      iridescence: 0.3, iridescenceIOR: 1.35, envMapIntensity: 0.95, emissive: 0xffffff, emissiveIntensity: 0,
      alphaMap: masque, alphaTest: 0.5, side: THREE.DoubleSide }), bande, signe);
    const geoAvant = o.geos ? o.geos[0] : geoSachet(1), geoArriere = o.geos ? o.geos[1] : geoSachet(-1);
    const corps = new THREE.Group(), bande = new THREE.Group(), avants = [], arrieres = [];
    const face = (groupe, masque, estBande, dy) => {
      const a = film(masque, estBande, 1), r = film(masque, estBande, -1);
      const ma = new THREE.Mesh(geoAvant, a), mr = new THREE.Mesh(geoArriere, r);
      ma.position.y = mr.position.y = dy; groupe.add(ma, mr); avants.push(a); arrieres.push(r);
    };
    if (o.entier) face(corps, o.masque || texMasque("entier"), false, 0);
    else { face(corps, o.masques ? o.masques.bas : texMasque("bas"), false, 0); bande.position.y = PIVOT; face(bande, o.masques ? o.masques.haut : texMasque("haut"), true, -PIVOT); }
    let charge = false;
    const teinte = (o.visuel || chargerVisuel(o)).then((v) => {
      avants.forEach((m) => { m.map = m.emissiveMap = v.tex; m.emissiveIntensity = 0.16; m.needsUpdate = true; });
      arrieres.forEach((m) => { m.map = v.dos; m.needsUpdate = true; });
      charge = v.ok; return v.couleur;
    });
    return { corps, bande, pli, teinte, avants, arrieres, estCharge: () => charge };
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
    tonsNeutres(rendu);
    rendu.domElement.className = "toile-3d";
    hote.appendChild(rendu.domElement);

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    cam.position.set(0, 0, 6.2);

    const lumieres = studio(rendu, sc);
    const rim1 = new THREE.PointLight(C.rim1, 9, 12); rim1.position.set(-2.6, 1.6, -1.5); sc.add(rim1);
    const rim2 = new THREE.PointLight(C.rim2, 7, 12); rim2.position.set(2.6, -1.4, -1.2); sc.add(rim2);
    const faille = new THREE.PointLight(C.lueur, 0, 8); sc.add(faille);

    // Soleil de rayons derrière le booster.
    const soleil = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), matSoleil(C.rayons, niveau === "signee"));
    soleil.position.z = -4; sc.add(soleil);

    // ---------- Le booster ----------
    const racine = new THREE.Group(); sc.add(racine);
    const sachet = new THREE.Group(); racine.add(sachet);
    const pack = creerSachet({ image: o.image, cadre: o.cadre, max: rendu.capabilities.getMaxAnisotropy() });
    const corps = pack.corps, bande = pack.bande, pli = pack.pli; sachet.add(corps, bande);
    // La lumière d'ambiance prend la couleur de l'extension (jamais celle du contenu : aucune surprise gâchée).
    pack.teinte.then((c) => { if (!c || !actif || niveau !== "normal") return; soleil.material.uniforms.c.value.set(c.r, c.g, c.b).lerp(new THREE.Vector3(0.6, 0.6, 1), 0.25); halo.material.color.copy(c).lerp(new THREE.Color(0x8a7bff), 0.35); rim1.color.copy(c).lerp(new THREE.Color(0xffffff), 0.35); });

    // Halo derrière le booster.
    const tPoint = texPoint();
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tPoint, color: C.lueur, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(5, 5, 1); halo.position.z = -0.6; racine.add(halo);
    const eclat = new THREE.Sprite(halo.material.clone()); eclat.material.opacity = 0; eclat.scale.set(0.1, 0.1, 1); eclat.position.set(0, DECHIRURE, 0.1); sachet.add(eclat);

    // Ligne de déchirure : un guide qui pulse en attente, puis la fente lumineuse qui suit le doigt.
    const geoLigne = new THREE.PlaneGeometry(L, 0.09);
    const fente = new THREE.Mesh(geoLigne, new THREE.MeshBasicMaterial({ map: texFente(), color: C.lueur, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    fente.position.set(0, DECHIRURE, 0.075); fente.scale.x = 0.001; sachet.add(fente);
    const guide = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.96, 0.011), new THREE.MeshBasicMaterial({ map: texPointilles(), color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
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
    const cartes = [], Y0 = -0.06;
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(geoCarte, [matTranche, matTranche, matTranche, matTranche, matDos, matDos]);
      m.position.set(0, Y0, -0.02 + i * 0.006); corps.add(m); cartes.push(m);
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
      sc.traverse((x) => { if (x.geometry) x.geometry.dispose(); const m = x.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((k) => { ["map", "alphaMap", "normalMap"].forEach((t) => k[t] && k[t].dispose()); k.dispose(); }); });
      lumieres.dispose(); rendu.dispose(); rendu.forceContextLoss(); rendu.domElement.remove();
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
          const s0 = fente.scale.x, x0 = fente.position.x, r0 = bande.rotation.z, p0 = bande.position.y, f0 = pli.force.value;
          tween(0.35, (t) => { fente.scale.x = Math.max(0.001, s0 * (1 - t)); fente.position.x = x0 * (1 - t); fente.material.opacity = 1 - t; bande.rotation.z = r0 * (1 - t); bande.position.y = p0 + (PIVOT - p0) * t; pli.force.value = f0 * (1 - t); });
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
          // La bande se décolle derrière le doigt et s'enroule vers l'avant.
          pli.front.value = lx1; pli.sens.value = suivi.sens; pli.force.value = Math.min(1, suivi.prog / 0.18);
          bande.rotation.z = -suivi.sens * 0.03 * suivi.prog; bande.position.y = PIVOT + 0.015 * suivi.prog;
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
            tween(0.12, (t) => { const fin = debut + (cible - debut) * 1; const bout = (xf + sens * sf * L / 2) + (cible - (xf + sens * sf * L / 2)) * t; fente.position.x = (debut + bout) / 2; fente.scale.x = Math.abs(bout - debut) / L; pli.front.value = bout + sens * 0.5 * t; void fin; }).then(() => finir(sens));
          }
        };
        const haut = () => { if (suivi && !fini) lache(); };
        hote.addEventListener("pointerdown", bas); hote.addEventListener("pointermove", glisse);
        hote.addEventListener("pointerup", haut); hote.addEventListener("pointercancel", haut);
        // Clavier (Entrée ou Espace) : la déchirure se fait toute seule, de gauche à droite.
        o.attendreClic && o.attendreClic(() => {
          if (fini) return;
          pli.sens.value = 1;
          tween(0.7, (t) => { pli.front.value = -L / 2 + (L + 0.5) * t; pli.force.value = Math.min(1, t * 4); fente.position.x = -L / 2 + L * t / 2; fente.scale.x = Math.max(0.001, t); fente.material.opacity = 1; }).then(() => finir(1));
        });
      });
    }

    // ---------- Séquence ----------
    (async () => {
      const origine = new THREE.Vector3();
      // On attend l'image du booster (déjà en cache après le carrousel) pour ne jamais voir passer un sachet blanc.
      await Promise.race([pack.teinte, pause(1500)]);
      if (!actif) return;
      o.son("arrivee");
      sachet.position.set(0, 0, 0);
      racine.position.set(0, -4.5, -8); sachet.rotation.y = -Math.PI * 4;
      await tween(1.7, (t) => {
        racine.position.set(0, -4.5 * (1 - t), -8 * (1 - t));
        sachet.rotation.y = -Math.PI * 4 * (1 - t);
        halo.material.opacity = 0.16 * t; soleil.material.uniforms.f.value = (niveau === "normal" ? 0.12 : 0.3) * t;
      }, ease.out5);

      // Tension : le booster vibre, la lumière monte. Présage tournoyant pour Showcase et Showcase signée.
      o.son(P.tours ? "presage" : "tension", niveau);
      if (P.tours) o.presage && o.presage();
      const rotDepart = sachet.rotation.y;
      await tween(P.tension, (t) => {
        secousse = P.secousse * t;
        sachet.rotation.y = rotDepart + Math.PI * 2 * P.tours * ease.inout3(t);
        racine.position.z = 0.9 * t; racine.position.y = (P.tours ? 0.25 : 0.05) * t;
        halo.material.opacity = 0.16 + 0.2 * t; halo.scale.setScalar(5 + 2 * t);
        soleil.material.uniforms.f.value = (niveau === "normal" ? 0.12 : 0.3) + (niveau === "normal" ? 0.12 : 0.9) * t;
        rim1.intensity = 9 + 10 * t; rim2.intensity = 7 + 8 * t;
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
      tween(0.5, (t) => { pli.bouche.value = 0.07 * t; }, ease.outBack);
      secousse = P.secousse * 2.2;
      origine.set(0, DECHIRURE, 0.05); sachet.localToWorld(origine);
      emettre(P.etincelles, origine, niveau === "normal" ? 1.6 : 2.4, niveau === "signee" ? "arc" : C.lueur);
      tween(0.5, (t) => { secousse = P.secousse * 2.2 * (1 - t); });
      tween(0.25, (t) => { eclat.material.opacity = 0.4 * t; faille.intensity = P.lumiere * t; eclat.scale.setScalar(0.9 + (niveau === "normal" ? 1.2 : 3) * t); });
      faille.position.copy(origine).add(new THREE.Vector3(0, 0.3, 0.4));
      await tween(0.9, (t) => { rayon.scale.y = Math.max(0.01, t); rayon.material.uniforms.f.value = P.rayon * t; }, ease.out3);
      tween(1.2, (t) => { faille.intensity = P.lumiere * (1 - 0.75 * t); eclat.scale.setScalar((niveau === "normal" ? 2.1 : 3.9) - (niveau === "normal" ? 1 : 2.5) * t); eclat.material.opacity = 0.4 * (1 - 0.8 * t); });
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
          m.position.y = Y0 + 1.35 * e;
          m.position.x = (i - 3) * 0.2 * e;
          m.position.z = -0.02 + i * 0.006 + 0.12 * e;
          m.rotation.z = -(i - 3) * 0.12 * e;
        });
      }, (t) => t);
      await pause(0.25);

      // Le booster vide retombe, les cartes viennent au premier plan puis la scène s'efface.
      const z0 = racine.position.z;
      tween(0.9, (t) => { corps.position.y = -6 * t; corps.rotation.x = 0.9 * t; rayon.material.uniforms.f.value = P.rayon * (1 - t); halo.material.opacity = 0.36 * (1 - t); });
      cartes.forEach((m) => { corps.remove(m); m.position.add(new THREE.Vector3(0, 0, 0)); sachet.add(m); });
      await tween(0.9, (t) => {
        cartes.forEach((m, i) => { m.position.y = (Y0 + 1.35) * (1 - t); m.position.z = 0.1 + i * 0.008 + 1.6 * t; m.rotation.z = -(i - 3) * 0.12 * (1 - t); m.position.x = (i - 3) * 0.2 * (1 - t); });
        racine.position.z = z0 * (1 - t);
      }, ease.inout3);
      fini({ fermer: () => { tween(0.4, (t) => { rendu.domElement.style.opacity = String(1 - t); }).then(nettoyer); } });
    })();

  }

  // ---------- Carrousel du Pack Vault ----------
  // Une seule toile posée sur le carrousel de la page : mêmes positions, au pixel près. La page garde la main
  // sur les clics, le clavier et les lecteurs d'écran ; si la 3D manque ou rame, l'affichage simple revient.
  async function carrousel(o) {
    await chargerThree();
    const THREE = T(), hote = o.conteneur, DIST = 1300, calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    rendu.setPixelRatio(Math.min(devicePixelRatio, 2)); rendu.outputColorSpace = THREE.SRGBColorSpace; tonsNeutres(rendu);
    const toile = rendu.domElement; toile.className = "toile-carrousel"; toile.setAttribute("aria-hidden", "true");
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 100, 4000); cam.position.z = DIST;
    const lum = studio(rendu, sc);
    const geos = [geoSachet(1), geoSachet(-1)], masque = texMasque("entier"), max = rendu.capabilities.getMaxAnisotropy();
    const texOmbre = canvasTex(128, 32, (g, w, h) => { g.scale(1, h / w); const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, "rgba(0,0,0,.75)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const packs = o.boosters.map((b, k) => {
      const s = creerSachet({ image: b.image, cadre: b.cadre, entier: true, geos, masque, max }), pivot = new THREE.Group(); pivot.add(s.corps); sc.add(pivot);
      const ombre = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texOmbre, transparent: true, depthWrite: false })); sc.add(ombre);
      return Object.assign(s, { pivot, ombre, d: 0, cible: 0, phase: k * 1.7 });
    });
    let actif = true, hb = 400, visible = true, rx = 0, ry = 0, vx = 0, vy = 0, dernier = 0, dessine = 0, agite = 0, lents = 0, images = 0, demande = 0;
    const tailler = () => {
      const r = hote.getBoundingClientRect(); if (!r.width || !r.height) return;
      rendu.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.fov = 2 * Math.atan(r.height / 2 / DIST) * 180 / Math.PI; cam.updateProjectionMatrix();
      const b = o.repere(); hb = b.haut; agite = performance.now() + 300;
    };
    const ro = new ResizeObserver(tailler); ro.observe(hote);
    const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) lancer(); }); io.observe(hote);
    const reprise = () => { if (!document.hidden) lancer(); }; document.addEventListener("visibilitychange", reprise);

    function fermer() {
      if (!actif) return; actif = false;
      ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", reprise); toile.remove(); o.surFin && o.surFin();
      sc.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material) { ["map", "alphaMap", "normalMap"].forEach((t) => x.material[t] && x.material[t].dispose()); x.material.dispose(); } });
      lum.dispose(); rendu.dispose(); rendu.forceContextLoss();
    }
    toile.addEventListener("webglcontextlost", (e) => { e.preventDefault(); fermer(); });

    function placer(dt, temps) {
      const f = calme ? 1 : 1 - Math.exp(-dt * 7); let bouge = false;
      vx += (rx - vx) * (calme ? 1 : 1 - Math.exp(-dt * 6)); vy += (ry - vy) * (calme ? 1 : 1 - Math.exp(-dt * 6));
      for (const p of packs) {
        if (Math.abs(p.cible - p.d) > 2) p.d = p.cible; // passe d'un bord à l'autre sans traverser la scène
        p.d += (p.cible - p.d) * f; if (Math.abs(p.cible - p.d) > 0.002) bouge = true;
        const d = p.d, a = Math.abs(d), centre = Math.max(0, 1 - a), t = temps + p.phase;
        p.pivot.visible = p.ombre.visible = a < 2.6;
        const y = calme ? 0 : Math.sin(t * 1.25) * 5 * centre;
        p.pivot.position.set(d * hb * o.pas(), y, -a * 260);
        p.pivot.scale.setScalar(hb / 2);
        p.pivot.rotation.set(vx * centre + (calme ? 0 : Math.sin(t * 0.7) * 0.03 * centre), -d * 0.3 + vy * centre + (calme ? 0 : Math.sin(t * 0.55) * 0.15 * centre), calme ? 0 : Math.sin(t * 0.8) * 0.008 * centre);
        const n = Math.max(0.12, 1 - a * 0.34);
        for (const m of p.avants) { m.color.setScalar(n); m.envMapIntensity = 0.95 * n; m.clearcoat = 0.35 + 0.65 * n; m.emissiveIntensity = p.estCharge() ? 0.16 * n : 0; }
        for (const m of p.arrieres) { m.color.setScalar(n); m.envMapIntensity = 0.95 * n; }
        p.ombre.position.set(d * hb * o.pas(), -hb / 2 - 16, -a * 260 - 40); p.ombre.scale.set(hb * 0.62 * (1 - y * 0.01), 24, 1); p.ombre.material.opacity = 0.85 * n;
      }
      return bouge;
    }
    function boucle(now) {
      demande = 0; if (!actif) return;
      if (!hote.isConnected) { fermer(); return; }
      if (!visible || document.hidden) return;
      demande = requestAnimationFrame(boucle);
      if (document.body.classList.contains("scene-ouverte")) return;     // l'ouverture occupe l'écran
      if (now > agite && now - dessine < 30) return;                     // au repos : 30 images par seconde suffisent
      const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now; dessine = now;
      if (placer(dt, now / 1000)) agite = now + 200;
      const mesure = Booster3D.repli !== false && images < 30, t0 = performance.now(); rendu.render(sc, cam);
      // Lire un pixel oblige la carte graphique à finir l'image : on mesure ainsi son vrai temps de dessin.
      if (mesure) { const gl = rendu.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
      const cout = performance.now() - t0;
      if (calme && now > agite) { cancelAnimationFrame(demande); demande = 0; }
      // Appareil trop lent : on revient à l'affichage simple plutôt que de saccader.
      if (mesure && ++images > 5) { lents += cout > 250 ? 4 : cout > 70 ? 1 : 0; if (lents > 8) fermer(); }
    }
    function lancer() { if (!demande && actif) { dernier = performance.now(); demande = requestAnimationFrame(boucle); } }

    const api = {
      aller(ecarts) { packs.forEach((p, k) => { p.cible = ecarts[k]; }); agite = performance.now() + 900; lancer(); },
      souris(x, y) { rx = y * 0.2; ry = x * 0.42; agite = performance.now() + 700; lancer(); },
      fermer,
    };
    // La toile n'apparaît que lorsque le booster du centre est prêt.
    api.aller(o.ecarts()); packs.forEach((p) => { p.d = p.cible; });
    await Promise.race([packs.find((p) => p.cible === 0).teinte, new Promise((ok) => setTimeout(ok, 6000))]);
    if (!hote.isConnected || !packs.find((p) => p.cible === 0).estCharge()) { fermer(); return null; }
    hote.prepend(toile); tailler(); lancer();
    return api;
  }

  // ---------- Plusieurs boosters à la fois (10, ou une boîte de 24) ----------
  // Même principe que le carrousel : la page garde les zones à toucher, une seule toile dessine tous les sachets
  // par-dessus, chacun à la place exacte de sa zone. Forme, image et masques sont partagés entre les sachets.
  async function rangee(o) {
    await chargerThree();
    const THREE = T(), hote = o.conteneur, DIST = 1300, n = o.places.length;
    const rendu = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    rendu.setPixelRatio(Math.min(devicePixelRatio, 2)); rendu.outputColorSpace = THREE.SRGBColorSpace; tonsNeutres(rendu);
    const toile = rendu.domElement; toile.className = "toile-rangee"; toile.setAttribute("aria-hidden", "true");
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 100, 4000); cam.position.z = DIST;
    const lum = studio(rendu, sc), max = rendu.capabilities.getMaxAnisotropy();
    const geos = [geoSachet(1, 40, 66), geoSachet(-1, 40, 66)], masques = { bas: texMasque("bas"), haut: texMasque("haut") };
    const visuel = chargerVisuel({ image: o.image, cadre: o.cadre, max }), tPoint = texPoint();
    const geoCarte = new THREE.BoxGeometry(0.98, 1.37, 0.006), tranche = new THREE.MeshStandardMaterial({ color: 0xe9e0c8, roughness: 0.8 });
    const dos = new THREE.MeshStandardMaterial({ map: texDosCarte(), metalness: 0.1, roughness: 0.5 });
    if (window.RIFTDEX_DOS) new THREE.TextureLoader().setCrossOrigin("anonymous").load(window.RIFTDEX_DOS, (t) => {
      if (!actif) { t.dispose(); return; }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = max; const avant = dos.map; dos.map = t; avant.dispose();
    }, undefined, () => { /* on garde le dos dessiné */ });

    const packs = o.places.map((_, i) => {
      const s = creerSachet({ visuel, geos, masques }), g = new THREE.Group(); g.add(s.corps, s.bande); g.visible = false; sc.add(g);
      // En petit, un relief trop marqué scintille : reflets un peu plus doux que sur le grand sachet.
      [...s.avants, ...s.arrieres].forEach((m) => { m.roughness = 0.42; m.clearcoatRoughness = 0.24; m.normalScale.set(0.32, 0.32); m.clearcoatNormalScale.set(0.3, 0.3); });
      const cartes = [0, 1, 2].map((k) => { const m = new THREE.Mesh(geoCarte, [tranche, tranche, tranche, tranche, dos, dos]); m.position.set(0, -0.06, -0.012 + k * 0.012); m.visible = false; g.add(m); return m; });
      const eclat = new THREE.Sprite(new THREE.SpriteMaterial({ map: tPoint, color: 0xcfdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      eclat.position.set(0, DECHIRURE, 0.12); g.add(eclat);
      return Object.assign(s, { g, cartes, eclat, x: 0, y: 0, e: 100, phase: i * 1.37, vise: 0, prog: 0, cible: 0, sens: 1, ouvert: 0, force: 0, hasard: Math.random() });
    });
    let actif = true, debut = 0, dernier = 0, images = 0, lents = 0, sx = 0, sy = 0, survol = -1, prise = -1;
    const tailler = () => {
      const r = hote.getBoundingClientRect(); if (!r.width || !r.height) return;
      rendu.setSize(r.width, r.height, false); cam.aspect = r.width / r.height; cam.fov = 2 * Math.atan(r.height / 2 / DIST) * 180 / Math.PI; cam.updateProjectionMatrix();
      o.places.forEach((p, i) => { const b = p.getBoundingClientRect(); packs[i].x = b.left + b.width / 2 - r.left - r.width / 2; packs[i].y = r.top + r.height / 2 - b.top - b.height / 2; packs[i].e = b.width / L; });
    };
    const borne = (v) => Math.min(1, Math.max(0, v)), retard = n > 10 ? 35 : 70;

    function placer(now, dt) {
      const t = now / 1000, vite = 1 - Math.exp(-dt * 12);
      for (let i = 0; i < n; i++) {
        const p = packs[i], a = ease.out5(borne((now - debut - i * retard) / 950));
        p.g.visible = now - debut > i * retard;
        if (!p.g.visible) continue;
        p.vise += ((i === survol || i === prise ? 1 : 0) - p.vise) * vite;
        const o1 = p.ouvert ? (now - p.ouvert) / 1000 : 0;               // secondes depuis l'ouverture
        const chute = Math.max(0, o1 - 0.62), k = 1 - a, calme = p.ouvert ? Math.max(0, 1 - o1 * 5) : 1;
        // Arrivée : les sachets partent d'une pile au bas de l'écran et se posent un à un en tournant.
        p.g.position.set(p.x * a, p.y * a - 420 * k * k + (Math.sin(t * 1.5 + p.phase) * p.e * 0.03) * calme, -500 * k + p.vise * 70 * (p.ouvert ? 0 : 1));
        p.g.scale.setScalar(p.e * (0.6 + 0.4 * a));
        const frisson = p.ouvert && o1 < 0.3 ? Math.sin(o1 * 90) * 0.05 * (1 - o1 / 0.3) : 0;
        p.g.rotation.set(Math.sin(t * 0.8 + p.phase) * 0.05 * calme + p.vise * sy * 0.3, -3.4 * k + Math.sin(t * 0.65 + p.phase * 1.3) * 0.2 * calme * (1 - p.vise) + p.vise * sx * 0.45, Math.sin(t * 0.9 + p.phase) * 0.02 * calme + 0.5 * k * (i % 2 ? 1 : -1) + frisson);

        // Déchirure : suit le doigt, puis file toute seule jusqu'au bout.
        if (!p.ouvert) { p.prog += (p.cible - p.prog) * (1 - Math.exp(-dt * 26)); p.pli.force.value = Math.min(1, p.prog / 0.12); p.pli.sens.value = p.sens; p.pli.front.value = p.sens * (-L / 2 + L * p.prog); }
        else {
          const f = borne(o1 / 0.26), v = Math.max(0, o1 - 0.2);
          p.pli.force.value = 1; p.pli.sens.value = p.sens; p.pli.front.value = p.sens * (-L / 2 + L * p.depart + (L * (1 - p.depart) + 0.5) * f);
          p.pli.bouche.value = 0.07 * ease.out3(borne((o1 - 0.15) / 0.3));
          p.bande.position.set(p.sens * (0.9 + p.hasard) * v, PIVOT + 2.6 * v - 3.4 * v * v, 1.5 * v); p.bande.rotation.set(4 * v, 2 * p.sens * v, 6 * p.sens * v);
          const l = o1 < 0.32 ? borne(o1 / 0.32) : Math.max(0, 1 - (o1 - 0.32) / 0.55); p.eclat.material.opacity = 0.75 * l; p.eclat.scale.setScalar(0.3 + 1.5 * l);
          // Trois cartes sortent en éventail pendant que le sachet vide tombe.
          const c = ease.out3(borne((o1 - 0.28) / 0.55));
          p.cartes.forEach((m, q) => { m.visible = o1 > 0.2; m.position.set((q - 1) * 0.24 * c, -0.06 + 0.95 * c, -0.012 + q * 0.012 + 0.05 * c); m.rotation.z = -(q - 1) * 0.16 * c; });
          p.corps.position.y = -5.5 * chute * chute; p.corps.rotation.x = 1.3 * chute; p.corps.rotation.z = p.sens * 0.5 * chute;
        }
      }
      lum.cle.position.x = -2 + Math.sin(t * 0.5) * 2.2;
    }
    function boucle(now) {
      if (!actif) return;
      if (!hote.isConnected) { fermer(); return; }
      requestAnimationFrame(boucle);
      const dt = Math.min(0.05, (now - dernier) / 1000); dernier = now;
      placer(now, dt);
      const mesure = Booster3D.repli !== false && images < 30, t0 = performance.now(); rendu.render(sc, cam);
      if (mesure) { const gl = rendu.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
      // Appareil trop lent : retour aux sachets simples, sauf si l'ouverture est déjà lancée.
      if (mesure && ++images > 5) { const c = performance.now() - t0; lents += c > 250 ? 4 : c > 70 ? 1 : 0; if (lents > 8 && !packs.some((p) => p.ouvert)) { fermer(); o.repli && o.repli(); } }
    }
    const bouger = (e) => {
      if (e.pointerType !== "mouse") return;
      survol = o.places.findIndex((p) => p.contains(e.target)); if (survol < 0) return;
      const b = o.places[survol].getBoundingClientRect(); sx = (e.clientX - b.left) / b.width * 2 - 1; sy = (e.clientY - b.top) / b.height * 2 - 1;
    };
    hote.addEventListener("pointermove", bouger); addEventListener("resize", tailler);
    function fermer(fondu) {
      if (!actif) return;
      const fin = () => {
        if (!actif) return; actif = false; hote.removeEventListener("pointermove", bouger); removeEventListener("resize", tailler); toile.remove();
        sc.traverse((x) => { if (x.geometry) x.geometry.dispose(); (Array.isArray(x.material) ? x.material : x.material ? [x.material] : []).forEach((m) => { ["map", "alphaMap", "normalMap"].forEach((t) => m[t] && m[t].dispose()); m.dispose(); }); });
        lum.dispose(); rendu.dispose(); rendu.forceContextLoss();
      };
      if (fondu) { toile.style.opacity = "0"; setTimeout(fin, 320); } else fin();
    }
    toile.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (!actif) return; const ouvert = packs.some((p) => p.ouvert); fermer(); if (!ouvert && o.repli) o.repli(); });

    const v = await visuel;
    if (!v.ok || !hote.isConnected || (o.annule && o.annule())) { fermer(); return null; }
    if (v.couleur) packs.forEach((p) => p.eclat.material.color.copy(v.couleur).lerp(new THREE.Color(0xffffff), 0.6));
    // Les matériaux sont préparés avant la première image, pour une arrivée sans à-coup.
    tailler(); packs.forEach((p) => { p.g.visible = true; p.cartes.forEach((m) => { m.visible = true; }); }); rendu.compile(sc, cam); packs.forEach((p) => { p.g.visible = false; p.cartes.forEach((m) => { m.visible = false; }); });
    hote.prepend(toile);
    return {
      // À appeler quand la page a figé ses zones : place les sachets et lance l'arrivée.
      lancer() { tailler(); debut = dernier = performance.now(); requestAnimationFrame(boucle); },
      tirer(i, prog, sens) { const p = packs[i]; prise = i; p.sens = sens; p.cible = borne(prog); },
      lacher(i) { packs[i].cible = 0; prise = -1; },
      ouvrir(i, sens) { const p = packs[i]; if (p.ouvert) return; p.depart = p.sens === sens ? p.prog : 0; p.sens = sens; p.ouvert = performance.now(); prise = survol = -1; },
      fermer,
    };
  }

  window.Booster3D = { supporte, ouvrir, carrousel, rangee, prechauffer: () => chargerThree().catch(() => {}) };
})();
