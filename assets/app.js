/* Riftdex : affichage des cartes Riftbound à partir de data/data.js */
(function () {
  "use strict";
  const D = window.RIFTBOUND;
  const app = document.getElementById("app");
  if (!D) {
    app.innerHTML = '<p class="vide">Données introuvables. Lancez <code>python scripts/mettre-a-jour.py</code>.</p>';
    return;
  }

  // data.js est allégé par le script (compacter() dans mettre-a-jour.py) : on remet chaque champ en place.
  if (D.compact) {
    const VIDES = ["type", "super_type", "domaines", "domaines_id", "illustrateurs", "tags"];
    const NULS = ["sous_titre", "rarete", "rarete_id", "energie", "puissance", "power", "bonus_puissance", "texte", "effet", "image"];
    const DEFAUTS = { orientation: "portrait", variante: "standard", source: "galerie officielle" };
    const PRIX = ["tendance", "moyenne_30j", "prix_bas", "moyenne_7j", "moyenne_1j", "tendance_foil", "moyenne_30j_foil", "moyenne_7j_foil", "moyenne_1j_foil", "prix_bas_foil"];
    const img = (v) => (typeof v === "string" && v[0] === "~" ? "https://cmsassets.rgpub.io/sanity/images/dsfx7636/" + v.slice(1) + "?accountingTag=RB" : v);
    for (const c of D.cartes) {
      for (const k of VIDES) if (c[k] === undefined) c[k] = [];
      for (const k of NULS) if (c[k] === undefined) c[k] = null;
      for (const k in DEFAUTS) if (c[k] === undefined) c[k] = DEFAUTS[k];
      c.image = img(c.image);
      if (c.image_standard) c.image_standard = img(c.image_standard);
      const p = c.prix;
      if (p) {
        for (const k of PRIX) if (p[k] === undefined) p[k] = null;
        if (!p.url) p.url = "https://www.cardmarket.com/fr/Riftbound/Products?idProduct=" + p.id_produit;
      }
    }
  }
  /* ---------- Langue ---------- */
  // Ce fichier est la version française. scripts/traduire.js en tire app.en.js, où LANGUE vaut "en" et les phrases sont traduites.
  const LANGUE = "fr";
  const PCT = LANGUE === "en" ? "%" : "\u00a0%";
  const decimale = (s) => (LANGUE === "en" ? s : s.replace(".", ","));
  // Les données viennent de la galerie française : leurs libellés sont remplacés ici.
  if (LANGUE === "en") {
    const EN_LIBELLES = { "Unité": "Unit", Sort: "Spell", Rune: "Rune", "Équipement": "Gear", "Légende": "Legend", "Champ de bataille": "Battlefield",
      Commun: "Common", "Peu commun": "Uncommon", Rare: "Rare", "Épique": "Epic", Showcase: "Showcase", Promo: "Promo", "Sans couleur": "Colorless" };
    const EN_SERIES = { "P-OGN": "Origins promos: Nexus Night, Arcane, Worlds 2025", "P-PRK": "Project K promos", "P-SFD": "Spiritforged promos: Nexus Night, Lunar Revel",
      "P-UNL": "Unleashed promos: Nexus Night", "P-VEN": "Vendetta promos: Nexus Night, Gift of the Rift", "P-RAD": "Radiance promos: Nexus Night",
      SGB: "Secret Garden box set", KDA: "K/DA Couture Collection box set", LEG: "Promo legends", TOK: "Promo tokens" };
    const en = (x) => EN_LIBELLES[x] || x;
    for (const s of D.sets) s.nom = s.nom_en || EN_SERIES[s.id] || s.nom;
    for (const c of D.cartes) {
      c.type = c.type.map(en); c.domaines = c.domaines.map(en); c.rarete = en(c.rarete);
      if (c.prix && c.prix.url) c.prix.url = c.prix.url.replace("cardmarket.com/fr/", "cardmarket.com/en/");
    }
  }
  // La galerie française traduit un seul nom de champion, et pas partout : sans cela, sa légende ne trouve pas ses cartes.
  for (const c of D.cartes) c.tags = c.tags.map((t) => (t === "Maître Yi" ? "Master Yi" : t));
  const SETS = new Map(D.sets.map((s) => [s.id, s]));
  const CARTES = D.cartes;
  const PAR_ID = new Map(CARTES.map((c) => [c.id, c]));
  // Anciens identifiants de fiches en double, fusionnées depuis : « ogn-299*-298 » est « ogn-299-star-298 »,
  // et une fiche « cm-… » peut avoir rejoint la carte officielle qui porte le même produit Cardmarket.
  const PAR_PRODUIT = new Map(CARTES.filter((c) => c.prix).map((c) => ["cm-" + c.prix.id_produit, c.id]));
  function idActuel(id) {
    if (PAR_ID.has(id)) return id;
    const n = /^[a-z0-9]+-[a-z0-9]+\*-\d+$/.test(id) ? id.replace("*", "-star") : PAR_PRODUIT.get(id);
    return n && PAR_ID.has(n) ? n : id;
  }
  // Collection, decks, souhaits et Pack Vault enregistrés avec un ancien identifiant : on les raccroche à la bonne fiche.
  (function migrerIds() {
    const convertir = (v) => {
      if (typeof v === "string") { // l'historique du Pack Vault note les foils « id* »
        const foil = /\d\*$/.test(v), id = foil ? v.slice(0, -1) : v;
        return idActuel(id) + (foil ? "*" : "");
      }
      if (Array.isArray(v)) return v.map(convertir);
      if (!v || typeof v !== "object") return v;
      const o = {};
      for (const k of Object.keys(v)) {
        const k2 = idActuel(k), x = convertir(v[k]);
        if (!(k2 in o)) o[k2] = x;
        else if (typeof x === "number") o[k2] += x;
        else if (x && typeof x === "object" && typeof o[k2] === "object") for (const q of ["n", "f"]) if (x[q]) o[k2][q] = (o[k2][q] || 0) + (typeof x[q] === "number" ? x[q] : 0);
      }
      return o;
    };
    for (const cle of ["riftdex-collection-v1", "riftdex-decks-v1", "riftdex-souhaits-v1", "riftdex-gacha-v1"]) {
      try {
        const brut = localStorage.getItem(cle);
        if (!brut || !/\*-\d|"cm-/.test(brut)) continue;
        const neuf = convertir(JSON.parse(brut));
        for (const a of neuf.albums || []) a.cartes = [...new Set(a.cartes)];
        const texte = JSON.stringify(neuf);
        if (texte !== brut) localStorage.setItem(cle, texte);
      } catch (e) { /* données illisibles : on n'y touche pas */ }
    }
  })();
  const PAR_SET = new Map();
  for (const c of CARTES) {
    if (!PAR_SET.has(c.set)) PAR_SET.set(c.set, []);
    PAR_SET.get(c.set).push(c);
  }
  const ORDRE_DOMAINES = ["fury", "calm", "mind", "body", "chaos", "order"];
  const ORDRE_RARETE = ["common", "uncommon", "rare", "epic", "showcase", "promo"];
  const LIBELLE_VARIANTE = { "hors-série": "Hors-série", signature: "Signature", "alt-art": "Alt-art", promo: "Promo", "autre version": "Autre version" };
  if (LANGUE === "en") LIBELLE_VARIANTE["hors-série"] = "Alternate art";
  const PAGE = 120;
  const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  const eur = (v) => (v === null || v === undefined ? "–" : EUR.format(v));
  // Prix de référence affiché sur les vignettes : tendance normale, sinon foil, sinon moyenne 30 jours.
  const prixRef = (c) => (c.prix ? c.prix.tendance ?? c.prix.tendance_foil ?? c.prix.moyenne_30j ?? c.prix.moyenne_30j_foil ?? null : null);
  // Aucune vente récente, mais au moins une offre : son prix le plus bas.
  const prixOffre = (c) => (c.prix && prixRef(c) === null ? c.prix.prix_bas ?? c.prix.prix_bas_foil ?? null : null);
  // Texte d'un prix : « dès 12 € » quand il n'y a que des offres, « – » sans rien. Jamais « 0,00 € » par défaut.
  const textePrix = (c, v) => (v ? eur(v) : prixOffre(c) !== null ? "dès " + eur(prixOffre(c)) : "–");

  /* ---------- Ma collection (enregistrée dans ce navigateur) ---------- */
  const CLE = "riftdex-collection-v1";
  const COL = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(CLE));
      if (d && d.cartes) return { cartes: d.cartes, albums: d.albums || [] };
    } catch (e) { /* collection absente ou illisible : on repart de zéro */ }
    return { cartes: {}, albums: [] };
  })();
  const RAPIDE = { actif: false, finition: "n", album: "" };
  function sauver() {
    localStorage.setItem(CLE, JSON.stringify(COL));
    majNav();
    sauvegardeAuto();
  }
  const possede = (id) => COL.cartes[id] || { n: 0, f: 0 };
  function ajouter(id, finition, delta) {
    const e = COL.cartes[id] || (COL.cartes[id] = { n: 0, f: 0, depuis: new Date().toISOString().slice(0, 10) });
    e[finition] = Math.max(0, (e[finition] || 0) + delta);
    if (!e.n && !e.f) delete COL.cartes[id];
    sauver();
  }
  // Prix unitaire d'une finition : tendance (ou moyenne 30 j), avec repli sur l'autre mesure.
  function prixUnitaire(c, finition, mesure) {
    const p = c.prix;
    if (!p) return 0;
    // Rares et au-dessus n'ont qu'un prix : un exemplaire noté « foil » vaut ce prix.
    const sfx = finition === "f" && !p.prix_unique ? "_foil" : "";
    const a = p[(mesure === "moyenne" ? "moyenne_30j" : "tendance") + sfx];
    const b = p[(mesure === "moyenne" ? "tendance" : "moyenne_30j") + sfx];
    // Finition sans prix (promo vendue seulement en foil, par exemple) : le prix de l'autre finition.
    return a ?? b ?? prixRef(c) ?? 0;
  }
  const valeurDe = (c, mesure) => { const e = possede(c.id); return e.n * prixUnitaire(c, "n", mesure) + e.f * prixUnitaire(c, "f", mesure); };
  function totaux(ids) {
    let t = 0, m = 0, n = 0, f = 0, k = 0;
    for (const id of ids) {
      const c = PAR_ID.get(id), e = COL.cartes[id];
      if (!c || !e) continue;
      t += valeurDe(c, "tendance"); m += valeurDe(c, "moyenne"); n += e.n; f += e.f; k++;
    }
    return { tendance: t, moyenne: m, normales: n, foils: f, differentes: k };
  }
  function majNav() {
    const nb = Object.values(COL.cartes).reduce((t, e) => t + e.n + e.f, 0);
    document.getElementById("nbCol").textContent = nb ? nb.toLocaleString("fr-FR") : "";
    const nbA = typeof SOUH === "undefined" ? 0 : alertesSouhaits().length;
    const ba = document.getElementById("nbAlertes");
    if (ba) { ba.textContent = nbA || ""; ba.title = nbA ? nbA + " carte(s) sous votre prix d'alerte" : ""; }
  }
  let minuteurToast;
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("visible");
    clearTimeout(minuteurToast);
    minuteurToast = setTimeout(() => t.classList.remove("visible"), 1800);
  }
  const texteQte = (e) => [e.n ? e.n + (e.n > 1 ? " normales" : " normale") : "", e.f ? e.f + " foil" : ""].filter(Boolean).join(", ");
  function majBlocs(id) {
    const e = possede(id);
    document.querySelectorAll(`[data-carte="${CSS.escape(id)}"]`).forEach((b) => {
      const badge = b.querySelector(".possede-badge");
      if (badge) { badge.textContent = e.n + e.f ? "×" + (e.n + e.f) : ""; badge.hidden = !(e.n + e.f); }
    });
    const fiche = document.getElementById("maCol");
    if (fiche && fiche.dataset.id === id) {
      fiche.querySelector('[data-q="n"]').textContent = e.n;
      fiche.querySelector('[data-q="f"]').textContent = e.f;
    }
  }
  // Certaines promos n'existent qu'en foil : Cardmarket n'a aucun prix normal pour elles.
  const foilSeul = (c) => !!c.prix && c.prix.tendance == null && c.prix.moyenne_30j == null &&
    (c.prix.tendance_foil != null || c.prix.moyenne_30j_foil != null || (c.prix.prix_bas == null && c.prix.prix_bas_foil != null));
  function ajoutRapide(id, finition) {
    if (foilSeul(PAR_ID.get(id))) finition = "f";
    ajouter(id, finition, 1);
    if (RAPIDE.actif && RAPIDE.album) {
      const a = COL.albums.find((x) => x.id === RAPIDE.album);
      if (a && !a.cartes.includes(id)) { a.cartes.push(id); sauver(); }
    }
    majBlocs(id);
    const c = PAR_ID.get(id);
    toast(`${c.nom} ajoutée (${finition === "f" ? "foil" : "normale"}) : ${texteQte(possede(id))}`);
  }
  document.addEventListener("click", (e) => {
    const bouton = e.target.closest("[data-ajout]");
    if (bouton) {
      e.preventDefault();
      ajoutRapide(bouton.closest("[data-carte]").dataset.carte, bouton.dataset.ajout);
      return;
    }
    if (RAPIDE.actif) {
      const v = e.target.closest(".vignette");
      if (v && v.closest("[data-carte]") && !v.closest(".hors-rapide")) {
        e.preventDefault();
        ajoutRapide(v.closest("[data-carte]").dataset.carte, RAPIDE.finition);
      }
    }
  });
  const NOM_DOM = {};
  for (const c of CARTES) c.domaines_id.forEach((d, i) => { NOM_DOM[d] = c.domaines[i]; });

  // Index de recherche : nom + texte + illustrateur + tags, sans accents.
  const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const INDEX = new Map(CARTES.map((c) => [c.id, norm([c.nom, c.sous_titre, c.code, (c.texte || "").replace(/<[^>]+>/g, " "),
    c.effet, c.illustrateurs.join(" "), c.tags.join(" "), c.type.join(" "), c.super_type.join(" ")].join(" "))]));

  document.getElementById("majLe").textContent = "Données du " + new Date(D.genere_le).toLocaleDateString("fr-FR") + ".";

  /* ---------- Outils ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  const ico = (groupe, id, alt) => {
    const url = D.icones[groupe] && D.icones[groupe][id];
    return url ? `<img class="ico" src="${esc(url)}" alt="${esc(alt || id)}" title="${esc(alt || id)}" loading="lazy">` : "";
  };
  // Le serveur d'images de Riot sait redimensionner : vignettes légères, image pleine sur la fiche.
  const taille = (url, w) => (url && url.includes("cmsassets.rgpub.io") ? url + (url.includes("?") ? "&" : "?") + "w=" + w + "&fm=webp" : url);
  const DOM_VAR = (d) => `var(--${["fury","calm","mind","body","chaos","order"].includes(d) ? d : "colorless"})`;
  const lienCarte = (c) => "#/carte/" + encodeURIComponent(c.id);
  const lienSet = (id) => "#/set/" + encodeURIComponent(id);
  // Certains champs de bataille sont publiés en image verticale : on la tourne pour les montrer à l'horizontale.
  const tourne = (c, url) => (c.orientation === "landscape" && /744x10(39|40)|static\.dotgg\.gg\//.test(url || c.image || "") ? ' class="tourne"' : "");
  // Promos sans visuel publié : on montre l'illustration de la version standard, toujours étiquetée comme telle.
  const IMAGE_PAR_NOM = new Map();
  for (const c of CARTES) if (c.image && c.source === "galerie officielle" && !IMAGE_PAR_NOM.has(norm(c.nom))) IMAGE_PAR_NOM.set(norm(c.nom), c.image);
  const imageStandard = (c) => c.image_standard || IMAGE_PAR_NOM.get(norm(c.nom)) || IMAGE_PAR_NOM.get(norm(c.nom.split(" // ")[0])) || null;

  // Texte de carte : on ne garde que les balises simples, puis on remplace symboles et mots-clés.
  function texteCarte(html) {
    if (!html) return "";
    let s = String(html).replace(/<(?!\/?(p|br|em|strong|i|b)\b)[^>]*>/gi, "");
    s = s.replace(/<(p|br|em|strong|i|b)\b[^>]*>/gi, "<$1>");
    s = s.replace(/:rb_energy_(\d+):/g, '<span class="sym energie" title="Énergie $1">$1</span>');
    s = s.replace(/:rb_might:/g, '<span class="sym puissance" title="Puissance">⚔</span>');
    s = s.replace(/:rb_exhaust:/g, '<span class="sym epuiser" title="Épuiser">↻</span>');
    s = s.replace(/:rb_rune_(\w+):/g, (_, r) => `<span class="sym rune ${r}" title="Rune ${r}"><i></i></span>`);
    s = s.replace(/\[([A-Za-z ]{2,20})\]/g, '<span class="mot-cle">$1</span>');
    return s;
  }

  function vignette(c) {
    const pays = c.orientation === "landscape" ? " paysage" : "";
    const badge = c.variante !== "standard" ? `<span class="pastille">${esc(LIBELLE_VARIANTE[c.variante] || c.variante)}</span>` : "";
    const e = possede(c.id), nb = e.n + e.f;
    return `<div class="bloc-carte" data-carte="${esc(c.id)}"><a class="vignette${pays}" href="${lienCarte(c)}">
      <div class="img"><span class="possede-badge" ${nb ? "" : "hidden"}>${nb ? "×" + nb : ""}</span>${c.image ? `<img${tourne(c)} src="${esc(taille(c.image, 360))}" alt="${esc(c.nom)}" loading="lazy" decoding="async">` : imageStandard(c) ? `<img${tourne(c, imageStandard(c))} src="${esc(taille(imageStandard(c), 360))}" alt="${esc(c.nom)}, illustration de la version standard" loading="lazy" decoding="async"><span class="bandeau-standard">Visuel standard</span>` : `<span class="sans-image"><b>${esc(c.nom)}</b><small>Visuel non publié</small></span>`}${badge}</div>
      <div class="legende"><span class="num">${esc(String(c.numero).padStart(3, "0"))}</span><span class="nom">${esc(c.nom)}</span>${prixRef(c) !== null || prixOffre(c) !== null ? `<span class="prix-mini">${textePrix(c, prixRef(c))}</span>` : ""}</div></a>
      <div class="ajout" role="group" aria-label="Ajouter ${esc(c.nom)} à ma collection">${foilSeul(c) ? "" : '<button type="button" data-ajout="n">+ Normale</button>'}<button type="button" data-ajout="f">+ Foil</button></div></div>`;
  }

  function tableau(liste) {
    const col = location.hash.startsWith("#/collection");
    return `<div class="liste-tableau"><table class="liste"><thead><tr><th>N°</th><th>Nom</th><th>Type</th><th>Domaine</th><th>Rareté</th><th>Énergie</th><th>Puissance</th><th>Tendance</th><th>Moy. 30 j</th><th>Foil</th>${col ? "<th>Possédées</th><th>Valeur</th>" : ""}<th>Set</th></tr></thead><tbody>
      ${liste.map((c) => `<tr><td class="num-tab">${esc(c.code)}</td><td class="nom-carte"><a href="${lienCarte(c)}">${esc(c.nom)}</a>${c.variante !== "standard" ? ` <span class="mot-cle">${esc(LIBELLE_VARIANTE[c.variante])}</span>` : ""}</td>
        <td>${esc([...c.type, ...c.super_type].join(", "))}</td>
        <td>${c.domaines_id.map((d, i) => ico("domaines", d, c.domaines[i]) || esc(c.domaines[i])).join(" ")}</td>
        <td>${ico("raretes", c.rarete_id, c.rarete)} ${esc(c.rarete || "")}</td>
        <td>${c.energie ?? ""}</td><td>${c.puissance ?? ""}</td>
        <td class="prix-tab">${c.prix ? eur(c.prix.tendance) : ""}</td><td class="prix-tab">${c.prix ? eur(c.prix.moyenne_30j) : ""}</td><td class="prix-tab">${c.prix ? eur(c.prix.tendance_foil) : ""}</td>
        ${col ? `<td>${esc(texteQte(possede(c.id)))}</td><td class="prix-tab">${eur(valeurDe(c, "tendance"))}</td>` : ""}
        <td>${esc(SETS.get(c.set)?.nom || c.set)}</td></tr>`).join("")}
    </tbody></table></div>`;
  }

  function menuActif(route) {
    document.querySelectorAll(".menu a").forEach((a) => a.classList.toggle("actif", a.getAttribute("href") === "#/" + route));
  }

  /* ---------- Pages ---------- */
  // La grande ouverture est écrite dans index.html : elle s'affiche avant même l'arrivée des données.
  const UNE = document.getElementById("une");
  const etagere = (id, libelle, contenu) => `<div class="etagere" id="${id}" role="group" aria-label="${libelle}" tabindex="0">${contenu}</div>
        <div class="fleches"><button type="button" data-etagere="${id}" data-sens="-1" aria-label="Précédent"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button><button type="button" data-etagere="${id}" data-sens="1" aria-label="Suivant"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button></div>`;

  // Plus fortes variations depuis environ 7 jours, sur les cartes dont le prix est sûr et vaut au moins 3 €.
  function mouvements() {
    const H = window.RIFTBOUND_HISTO;
    if (!H || H.dates.length < 2) return null;
    const fin = H.dates.length - 1, cible = new Date(H.dates[fin]) - 7 * 864e5;
    let deb = 0;
    H.dates.forEach((d, i) => { if (+new Date(d) <= cible) deb = i; });
    const l = [];
    for (const c of CARTES) {
      if (!c.image || !c.prix || c.prix.appariement || SETS.get(c.set)?.categorie !== "extension") continue;
      const s = H.prix[c.id], a = s && s[deb] && s[deb][0], b = s && s[fin] && s[fin][0];
      if (!a || !b || a < 3 || b < 3) continue;
      l.push({ c, prix: b, v: (b - a) / a, pts: s.slice(deb, fin + 1).map((x) => x && x[0]).filter((x) => x != null) });
    }
    l.sort((x, y) => y.v - x.v);
    return { depuis: H.dates[deb], hausses: l.filter((x) => x.v > 0.005).slice(0, 4), baisses: l.filter((x) => x.v < -0.005).slice(-4).reverse() };
  }
  function ligneMouvement(x) {
    const min = Math.min(...x.pts), max = Math.max(...x.pts), n = x.pts.length - 1 || 1;
    const trace = x.pts.map((v, i) => `${((i / n) * 100).toFixed(1)},${(max === min ? 14 : 26 - ((v - min) / (max - min)) * 24).toFixed(1)}`).join(" ");
    const pct = `${x.v > 0 ? "+" : "−"}${Math.abs(x.v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })}${PCT}`;
    return `<li><a href="${lienCarte(x.c)}"><span class="mini${x.c.orientation === "landscape" ? " paysage" : ""}"><img${tourne(x.c)} src="${esc(taille(x.c.image, 160))}" alt="" loading="lazy"></span>
        <span class="qui"><b>${esc(x.c.nom)}</b><small>${esc(SETS.get(x.c.set).nom)}<span class="code-carte">, ${esc(x.c.code)}</span></small></span>
        <svg class="trace" viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><polyline points="${trace}"/></svg>
        <span class="combien"><b>${eur(x.prix)}</b><small>${pct}</small></span></a></li>`;
  }

  function accueil() {
    menuActif("");
    const ext = D.sets.filter((s) => s.categorie === "extension");
    const pro = D.sets.filter((s) => s.categorie === "promo").sort((a, b) => a.ordre - b.ordre);
    const nb = (id) => (PAR_SET.get(id) || []).length;
    // Extensions de la plus récente à la plus ancienne : la première s'ouvre par défaut.
    const ordre = ["RAD", "VEN", "UNL", "SFD", "OGN", "OGS"];
    ext.sort((a, b) => (ordre.indexOf(a.id) + 99) % 99 - (ordre.indexOf(b.id) + 99) % 99);
    const image = (id, w) => { const c = PAR_ID.get(id); return c && c.image ? taille(c.image, w) : ""; };
    // Page de classeur : les cartes possédées si la collection en contient, sinon un exemple avec des trous.
    const miennes = Object.keys(COL.cartes).map((id) => PAR_ID.get(id)).filter((c) => c && c.image && c.orientation !== "landscape")
      .sort((a, b) => (prixRef(b) || 0) - (prixRef(a) || 0)).slice(0, 6);
    const exemple = ["ven-sp1-006", "ven-sp2-006", "ven-sp3-006", "ven-sp4-006", "ven-sp5-006", "ven-sp6-006"].map((id) => PAR_ID.get(id)).filter((c) => c && c.image);
    const pochettes = miennes.length ? miennes : exemple;
    const total = totaux(Object.keys(COL.cartes));
    const suite = document.createElement("div");
    suite.className = "suite";
    suite.innerHTML = `<section class="conteneur bloc-accueil">
        <h2>Choisissez votre extension.</h2>
        <p class="accroche">${CARTES.length.toLocaleString("fr-FR")} cartes et variantes, d'Origines à Radiance.</p>
        <div class="faille">${ext.map((s, i) => `<a class="portail" href="${lienSet(s.id)}">
            <img src="${esc(taille(s.image, 1200))}" alt="" ${i > 1 ? 'loading="lazy"' : ""}>
            <span class="nom"><h3>${esc(s.nom)}</h3><p>${s.nb_officiel ? s.nb_officiel + " cartes, " : ""}${nb(s.id)} versions au total</p></span>
          </a>`).join("")}</div>
      </section>
      <section class="bloc-accueil marche">
        <div class="conteneur">
          <h2>Les prix qui bougent.</h2>
          <p class="accroche" id="marcheDepuis">Prix de référence Cardmarket, relevés chaque jour.</p>
          <div class="marche-listes" id="marcheListes"></div>
        </div>
      </section>
      <section class="bloc-accueil coffre">
        <div class="conteneur">
          <h2>Déchirez un booster.</h2>
          <p class="accroche">Le Pack Vault tire vos cartes avec des chances proches des vrais boosters. C'est gratuit, et vos tirages restent à part de votre vraie collection.</p>
          <a class="pilule pleine" href="#/pack-vault">Ouvrir un booster</a>
        </div>
        <div class="rang-boosters" aria-hidden="true">${ext.slice().reverse().filter((s) => s.booster).map((s) => `<span class="booster-plat">${visuelBooster(s, 500)}</span>`).join("")}</div>
      </section>
      <section class="conteneur bloc-accueil">
        <h2>Suivez ce que vous possédez.</h2>
        <div class="outils">
          <a class="outil classeur" href="#/collection">
            <span class="outil-texte"><h3>Ma collection</h3><p>${total.differentes ? `${(total.normales + total.foils).toLocaleString("fr-FR")} cartes, ${eur(total.tendance)} au prix de référence.` : "Notez vos cartes : leur valeur se met à jour chaque jour."}</p></span>
            <span class="pochettes" aria-hidden="true">${pochettes.map((c, i) => `<i class="${!miennes.length && (i === 2 || i === 4) ? "vide-poche" : ""}"><img src="${esc(taille(c.image, 260))}" alt="" loading="lazy"></i>`).join("")}</span></a>
          <a class="outil decks" href="#/deck">
            <span class="outil-texte"><h3>Mes decks</h3><p>Règles vérifiées pendant la construction, avec le prix des cartes qui vous manquent.</p></span>
            <span class="eventail" aria-hidden="true">${["ogn-066a-298", "ogn-076a-298", "sfd-082a-221"].filter((id) => image(id, 1)).map((id) => `<img src="${esc(image(id, 300))}" alt="" loading="lazy">`).join("")}</span></a>
          <a class="outil souhaits" href="#/souhaits">
            <span class="outil-texte"><h3>Liste de souhaits</h3><p>Fixez un prix, le site vous prévient quand la carte passe en dessous.</p></span>
            <svg class="seuil" viewBox="0 0 300 120" aria-hidden="true"><path class="ligne-seuil" d="M0 78H300"/><path class="cours" d="M0 28C40 22 62 46 96 42S150 20 178 44 214 92 246 94"/><circle cx="246" cy="94" r="6"/></svg></a>
        </div>
      </section>
      <section class="bloc-accueil">
        <div class="conteneur"><h2>Promos et coffrets.</h2>
          <p class="accroche">Nexus Night, K/DA, T1, Secret Garden et légendes métal. <a href="#/promos">Voir toutes les promos</a></p></div>
        ${etagere("rayonPromos", "Promos et coffrets", pro.map((s) => `<a class="affiche" href="${lienSet(s.id)}">
            <img src="${esc(taille(s.image, 700))}" alt="" loading="lazy">
            <span><h3>${esc(s.nom.split(/ ?: /)[0])}</h3><p>${nb(s.id)} carte${nb(s.id) > 1 ? "s" : ""}</p></span></a>`).join(""))}
      </section>`;
    app.replaceChildren(UNE, suite);
    suite.querySelectorAll("[data-etagere]").forEach((b) => b.addEventListener("click", () => {
      const e = document.getElementById(b.dataset.etagere);
      e.scrollBy({ left: b.dataset.sens * e.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }));
    const rayon = document.getElementById("rayonPromos");
    const etatFleches = () => {
      const [g, d] = suite.querySelectorAll("[data-etagere]");
      g.disabled = rayon.scrollLeft < 8;
      d.disabled = rayon.scrollLeft > rayon.scrollWidth - rayon.clientWidth - 8;
    };
    rayon.addEventListener("scroll", etatFleches, { passive: true });
    etatFleches();
    // L'historique des prix n'est chargé que si le visiteur descend jusque-là.
    const zone = document.getElementById("marcheListes");
    const remplir = () => chargerHisto().then(() => {
      if (!zone.isConnected) return;
      const m = mouvements();
      if (!m || (!m.hausses.length && !m.baisses.length)) { zone.closest("section").hidden = true; return; }
      document.getElementById("marcheDepuis").textContent = `Prix de référence Cardmarket, évolution depuis le ${new Date(m.depuis).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. Cartes à 3 € ou plus.`;
      zone.innerHTML = [["hausse", "En hausse", m.hausses], ["baisse", "En baisse", m.baisses]].filter((x) => x[2].length)
        .map(([k, t, l]) => `<div class="${k}"><h3>${t}</h3><ol>${l.map(ligneMouvement).join("")}</ol></div>`).join("");
    });
    const guet = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { guet.disconnect(); remplir(); } }, { rootMargin: "600px" });
    guet.observe(zone);
  }
  // La main de cartes s'ouvre un peu plus quand la souris passe d'un bord à l'autre.
  if (UNE && matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) {
    UNE.addEventListener("pointermove", (e) => UNE.style.setProperty("--souris", ((e.clientX / innerWidth) * 2 - 1).toFixed(3)));
    UNE.addEventListener("pointerleave", () => UNE.style.removeProperty("--souris"));
  }
  // Menu du téléphone : un bouton ouvre la liste complète en plein écran.
  const boutonMenu = document.getElementById("boutonMenu");
  const ouvrirMenu = (oui) => {
    document.documentElement.classList.toggle("menu-ouvert", oui);
    boutonMenu.setAttribute("aria-expanded", oui ? "true" : "false");
    boutonMenu.setAttribute("aria-label", oui ? "Fermer le menu" : "Menu");
  };
  boutonMenu.addEventListener("click", () => ouvrirMenu(boutonMenu.getAttribute("aria-expanded") !== "true"));
  document.getElementById("menu").addEventListener("click", (e) => { if (e.target.closest("a")) ouvrirMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && boutonMenu.getAttribute("aria-expanded") === "true") { ouvrirMenu(false); boutonMenu.focus(); } });

  // Barre de filtres commune (extensions, promos, recherche, collection, Pack Vault) :
  // une ligne d'outils toujours visible, un panneau de critères replié et des puces pour les filtres en cours.
  let FILTRES_OUVERTS = false;
  const icoTrait = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>`;
  const ICO_LOUPE = "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20", ICO_FILTRES = "M4 6h16M7 12h10M10 18h4",
    ICO_GRILLE = "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", ICO_LISTE = "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01";
  const champ = (libelle, id, options) => `<label class="champ"><span>${libelle}</span><select id="${id}">${options}</select></label>`;
  function barreFiltres({ nom, idQ, q, attrDom, doms, dom, tri, vue, champs, actions }) {
    return `<div class="outils-liste" role="group" aria-label="${nom}">
        <label class="champ-recherche">${icoTrait(ICO_LOUPE)}<input type="search" id="${idQ}" placeholder="Nom, texte, tag, illustrateur" value="${esc(q)}" aria-label="Chercher dans ces cartes" autocomplete="off"></label>
        <div class="domaines-filtre" role="group" aria-label="Domaines">${doms.map((d) => `<button type="button" data-${attrDom}="${d}" style="--dom:${DOM_VAR(d)}" aria-pressed="${dom.includes(d)}" aria-label="Domaine ${esc(NOM_DOM[d] || d)}" title="${esc(NOM_DOM[d] || d)}">${ico("domaines", d)}</button>`).join("")}</div>
        <button type="button" class="bouton-filtres" aria-expanded="${FILTRES_OUVERTS}" aria-controls="panneauFiltres">${icoTrait(ICO_FILTRES)}Filtres<span class="nb-filtres" hidden></span></button>
        <label class="champ-tri"><span>Trier</span>${tri}</label>
        ${vue ? `<div class="vue" role="group" aria-label="Affichage"><button type="button" data-vue="grille" aria-pressed="${vue === "grille"}" aria-label="Grille" title="Grille">${icoTrait(ICO_GRILLE)}</button><button type="button" data-vue="liste" aria-pressed="${vue === "liste"}" aria-label="Liste" title="Liste">${icoTrait(ICO_LISTE)}</button></div>` : ""}
      </div>
      <div class="panneau-filtres" id="panneauFiltres" role="group" aria-label="Critères">${champs}</div>
      <div class="bilan-filtres"><p class="compteur" id="compteur" aria-live="polite"></p><div class="puces"></div>${actions || ""}</div>`;
  }
  // Ouvre et ferme le panneau, compte les filtres et tient les puces à jour (une puce retirée vide son champ).
  function brancherFiltres(zone) {
    const barre = zone.querySelector(".outils-liste"), panneau = zone.querySelector(".panneau-filtres");
    const bouton = barre.querySelector(".bouton-filtres"), nb = bouton.querySelector(".nb-filtres"), puces = zone.querySelector(".puces");
    const ouvrir = (oui) => { FILTRES_OUVERTS = oui; zone.classList.toggle("filtres-ouverts", oui); bouton.setAttribute("aria-expanded", oui); };
    ouvrir(FILTRES_OUVERTS);
    new IntersectionObserver(([x]) => barre.classList.toggle("collee", x.boundingClientRect.top < 70 && x.intersectionRatio < 1), { threshold: 1, rootMargin: "-69px 0px 0px 0px" }).observe(barre);
    bouton.addEventListener("click", () => {
      // Barre collée en haut pendant le défilement : le panneau est plus haut dans la page, on y remonte.
      const cache = FILTRES_OUVERTS && panneau.getBoundingClientRect().bottom < barre.getBoundingClientRect().bottom + 20;
      ouvrir(cache || !FILTRES_OUVERTS);
      if (FILTRES_OUVERTS && panneau.getBoundingClientRect().top < barre.getBoundingClientRect().bottom - 2)
        scrollTo({ top: zone.parentElement.getBoundingClientRect().top + scrollY - 70, behavior: "smooth" });
    });
    const vider = (el) => { el.value = ""; el.dispatchEvent(new Event(el.tagName === "INPUT" ? "input" : "change")); };
    function actifs() {
      const l = [...barre.querySelectorAll(".domaines-filtre [aria-pressed=true]")].map((b) => ({ texte: b.title, dom: true, retirer: () => b.click() }));
      for (const c of panneau.querySelectorAll(".champ")) {
        const sel = c.querySelector("select"), prix = [...c.querySelectorAll("input[type=number]")];
        let texte = "";
        if (sel && sel.value) texte = sel.selectedOptions[0].textContent;
        const [de, a] = prix.map((x) => decimale(x.value));
        if (de && a) texte = `${de} à ${a} €`; else if (de) texte = `Dès ${de} €`; else if (a) texte = `Jusqu’à ${a} €`;
        c.classList.toggle("actif", !!texte);
        if (texte) l.push({ texte, retirer: () => (sel ? [sel] : prix.filter((x) => x.value)).forEach(vider) });
      }
      return l;
    }
    function maj() {
      const l = actifs();
      nb.textContent = l.length; nb.hidden = !l.length;
      puces.innerHTML = l.map((x, i) => `<button type="button" class="puce-filtre${x.dom ? " puce-dom" : ""}" data-puce="${i}" aria-label="Retirer le filtre ${esc(x.texte)}">${esc(x.texte)}${icoTrait("M7 7l10 10M17 7 7 17")}</button>`).join("") +
        (l.length > 1 ? '<button type="button" class="tout-effacer" data-puce="tout">Tout effacer</button>' : "");
    }
    puces.addEventListener("click", (e) => {
      const b = e.target.closest("[data-puce]");
      if (!b) return;
      const l = actifs();
      (b.dataset.puce === "tout" ? l : [l[+b.dataset.puce]]).forEach((x) => x && x.retirer());
      bouton.focus({ preventScroll: true });
    });
    maj();
    return maj;
  }

  // Liste filtrable, utilisée par les pages Set, Promos, Recherche et Ma collection.
  function listeFiltrable(titreHtml, base, params, route, options) {
    if (innerWidth <= 860) FILTRES_OUVERTS = false; // sur téléphone, chaque page commence avec les filtres repliés
    document.body.classList.toggle("mode-rapide", RAPIDE.actif);
    const etat = {
      q: params.get("q") || "",
      dom: (params.get("dom") || "").split(",").filter(Boolean),
      type: params.get("type") || "",
      rar: params.get("rar") || "",
      set: params.get("set") || "",
      var: params.get("var") || (options.toutesVariantes ? "" : ""),
      vue: params.get("vue") || "grille",
      tri: params.get("tri") || "",
      ill: params.get("ill") || "",
      tag: params.get("tag") || "",
      pmin: params.get("pmin") || "",
      pmax: params.get("pmax") || "",
      poss: params.get("poss") || "",
      n: PAGE,
    };
    const types = [...new Set(base.flatMap((c) => c.type))].sort();
    const rars = [...new Map(base.filter((c) => c.rarete_id).map((c) => [c.rarete_id, c.rarete])).entries()]
      .sort((a, b) => ORDRE_RARETE.indexOf(a[0]) - ORDRE_RARETE.indexOf(b[0]));
    const doms = ORDRE_DOMAINES.filter((d) => D.icones.domaines[d]);
    const vars = [...new Set(base.map((c) => c.variante))];
    const trier = (l) => l.sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
    const ills = trier([...new Set(base.flatMap((c) => c.illustrateurs))]);
    const tags = trier([...new Set(base.flatMap((c) => c.tags))]);

    app.innerHTML = `${titreHtml}
      <div class="conteneur">
      <div class="zone-filtres">${barreFiltres({
        nom: "Filtres", idQ: "fQ", q: etat.q, attrDom: "dom", doms, dom: etat.dom, vue: etat.vue,
        tri: `<select id="fTri"><option value="">Par numéro</option><option value="prix-desc" ${etat.tri === "prix-desc" ? "selected" : ""}>Prix décroissant</option><option value="prix-asc" ${etat.tri === "prix-asc" ? "selected" : ""}>Prix croissant</option><option value="nom" ${etat.tri === "nom" ? "selected" : ""}>Nom</option>${options.collection ? `<option value="valeur" ${etat.tri === "valeur" ? "selected" : ""}>Valeur possédée</option>` : ""}</select>`,
        champs: (options.choixSet ? champ("Extension", "fSet", `<option value="">Toutes</option>${[["Extensions", (s) => s.categorie !== "promo"], ["Promos et coffrets", (s) => s.categorie === "promo"]].map(([g, f]) => `<optgroup label="${g}">${D.sets.filter(f).map((s) => `<option value="${s.id}" ${s.id === etat.set ? "selected" : ""}>${esc(s.nom)}</option>`).join("")}</optgroup>`).join("")}`) : "") +
          champ("Type", "fType", `<option value="">Tous</option>${types.map((t) => `<option ${t === etat.type ? "selected" : ""}>${esc(t)}</option>`).join("")}`) +
          champ("Rareté", "fRar", `<option value="">Toutes</option>${rars.map(([id, l]) => `<option value="${id}" ${id === etat.rar ? "selected" : ""}>${esc(l)}</option>`).join("")}`) +
          (vars.length > 1 ? champ("Version", "fVar", `<option value="">Toutes</option>${vars.map((v) => `<option value="${v}" ${v === etat.var ? "selected" : ""}>${esc(LIBELLE_VARIANTE[v] || "Standard")}</option>`).join("")}`) : "") +
          (tags.length > 1 ? champ("Tag", "fTag", `<option value="">Tous</option>${tags.map((t) => `<option ${t === etat.tag ? "selected" : ""}>${esc(t)}</option>`).join("")}`) : "") +
          (ills.length > 1 ? champ("Illustrateur", "fIll", `<option value="">Tous</option>${ills.map((t) => `<option ${t === etat.ill ? "selected" : ""}>${esc(t)}</option>`).join("")}`) : "") +
          (options.collection ? "" : champ("Ma collection", "fPoss", `<option value="">Toutes les cartes</option><option value="oui" ${etat.poss === "oui" ? "selected" : ""}>Possédées</option><option value="manque" ${etat.poss === "manque" ? "selected" : ""}>Manquantes</option>`)) +
          `<div class="champ" role="group" aria-label="Prix de référence"><span>Prix en euros</span><div class="fourchette"><input type="number" id="fPmin" min="0" step="0.5" inputmode="decimal" placeholder="Min" aria-label="Prix minimum" value="${esc(etat.pmin)}"><i aria-hidden="true">à</i><input type="number" id="fPmax" min="0" step="0.5" inputmode="decimal" placeholder="Max" aria-label="Prix maximum" value="${esc(etat.pmax)}"></div></div>`,
        actions: `<div class="rapide">
          <span class="rapide-options" ${RAPIDE.actif ? "" : "hidden"}>
            <select id="fFinition" aria-label="Finition ajoutée"><option value="n">Normale</option><option value="f" ${RAPIDE.finition === "f" ? "selected" : ""}>Foil</option></select>
            <select id="fAlbum" aria-label="Album"><option value="">Sans album</option>${COL.albums.map((a) => `<option value="${esc(a.id)}" ${a.id === RAPIDE.album ? "selected" : ""}>${esc(a.nom)}</option>`).join("")}</select>
          </span>
          <button type="button" id="fRapide" aria-pressed="${RAPIDE.actif}">Ajout rapide</button>
        </div>`,
      })}</div>
      <div id="resultats"></div></div>`;

    const res = document.getElementById("resultats");
    const compteur = document.getElementById("compteur");
    const majNbFiltres = brancherFiltres(app.querySelector(".zone-filtres"));

    function majUrl() {
      const p = new URLSearchParams();
      if (options.album) p.set("album", options.album);
      if (etat.q) p.set("q", etat.q);
      if (etat.dom.length) p.set("dom", etat.dom.join(","));
      if (etat.type) p.set("type", etat.type);
      if (etat.rar) p.set("rar", etat.rar);
      if (etat.set) p.set("set", etat.set);
      if (etat.var) p.set("var", etat.var);
      if (etat.vue !== "grille") p.set("vue", etat.vue);
      if (etat.tri) p.set("tri", etat.tri);
      for (const k of ["tag", "ill", "pmin", "pmax", "poss"]) if (etat[k]) p.set(k, etat[k]);
      const h = "#/" + route + (p.toString() ? "?" + p : "");
      history.replaceState(null, "", h);
    }

    function rendu() {
      const mots = norm(etat.q).split(/\s+/).filter(Boolean);
      const pmin = parseFloat(String(etat.pmin).replace(",", ".")) || 0, pmax = parseFloat(String(etat.pmax).replace(",", ".")) || 0;
      const liste = base.filter((c) =>
        (!mots.length || mots.every((m) => INDEX.get(c.id).includes(m))) &&
        (!etat.dom.length || etat.dom.every((d) => c.domaines_id.includes(d))) &&
        (!etat.type || c.type.includes(etat.type)) &&
        (!etat.rar || c.rarete_id === etat.rar) &&
        (!etat.set || c.set === etat.set) &&
        (!etat.var || c.variante === etat.var) &&
        (!etat.tag || c.tags.includes(etat.tag)) &&
        (!etat.ill || c.illustrateurs.includes(etat.ill)) &&
        (!pmin || (prixRef(c) ?? -1) >= pmin) &&
        (!pmax || (prixRef(c) !== null && prixRef(c) <= pmax)) &&
        (!etat.poss || (etat.poss === "oui") === !!COL.cartes[c.id]));
      if (etat.tri === "valeur") liste.sort((a, b) => valeurDe(b, "tendance") - valeurDe(a, "tendance"));
      else if (etat.tri === "nom") liste.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
      else if (etat.tri) {
        const sens = etat.tri === "prix-desc" ? -1 : 1;
        liste.sort((a, b) => {
          const pa = prixRef(a), pb = prixRef(b);
          if (pa === null) return 1;
          if (pb === null) return -1;
          return sens * (pa - pb);
        });
      }
      compteur.textContent = liste.length.toLocaleString("fr-FR") + " carte" + (liste.length > 1 ? "s" : "");
      if (!liste.length) { res.innerHTML = '<p class="vide">Aucune carte ne correspond. Retirez un filtre ou changez votre recherche.</p>'; return; }
      const vis = liste.slice(0, etat.n);
      res.innerHTML = (etat.vue === "liste" ? tableau(vis) : `<div class="grille">${vis.map(vignette).join("")}</div>`) +
        (liste.length > etat.n ? `<button type="button" class="plus" id="plus">Afficher plus (${(liste.length - etat.n).toLocaleString("fr-FR")} restantes)</button>` : "");
      const plus = document.getElementById("plus");
      if (plus) plus.onclick = () => { etat.n += PAGE; rendu(); };
    }

    const maj = () => { etat.n = PAGE; majUrl(); majNbFiltres(); rendu(); };
    document.getElementById("fQ").addEventListener("input", (e) => { etat.q = e.target.value; maj(); });
    document.getElementById("fType").addEventListener("change", (e) => { etat.type = e.target.value; maj(); });
    document.getElementById("fRar").addEventListener("change", (e) => { etat.rar = e.target.value; maj(); });
    document.getElementById("fTri").addEventListener("change", (e) => { etat.tri = e.target.value; maj(); });
    const bRapide = document.getElementById("fRapide");
    bRapide.addEventListener("click", () => {
      RAPIDE.actif = !RAPIDE.actif;
      bRapide.setAttribute("aria-pressed", RAPIDE.actif);
      app.querySelector(".rapide-options").hidden = !RAPIDE.actif;
      document.body.classList.toggle("mode-rapide", RAPIDE.actif);
      toast(RAPIDE.actif ? "Ajout rapide activé : un clic sur une carte l'ajoute à votre collection" : "Ajout rapide désactivé");
    });
    document.getElementById("fFinition").addEventListener("change", (e) => { RAPIDE.finition = e.target.value; });
    document.getElementById("fAlbum").addEventListener("change", (e) => { RAPIDE.album = e.target.value; });
    const fSet = document.getElementById("fSet"); if (fSet) fSet.addEventListener("change", (e) => { etat.set = e.target.value; maj(); });
    const fVar = document.getElementById("fVar"); if (fVar) fVar.addEventListener("change", (e) => { etat.var = e.target.value; maj(); });
    for (const [id, k] of [["fTag", "tag"], ["fIll", "ill"], ["fPoss", "poss"]]) { const el = document.getElementById(id); if (el) el.addEventListener("change", (e) => { etat[k] = e.target.value; maj(); }); }
    for (const [id, k] of [["fPmin", "pmin"], ["fPmax", "pmax"]]) document.getElementById(id).addEventListener("input", (e) => { etat[k] = e.target.value; maj(); });
    app.querySelectorAll("[data-dom]").forEach((b) => b.addEventListener("click", () => {
      const d = b.dataset.dom;
      etat.dom = etat.dom.includes(d) ? etat.dom.filter((x) => x !== d) : [...etat.dom, d];
      b.setAttribute("aria-pressed", etat.dom.includes(d));
      maj();
    }));
    app.querySelectorAll("[data-vue]").forEach((b) => b.addEventListener("click", () => {
      etat.vue = b.dataset.vue;
      app.querySelectorAll("[data-vue]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      maj();
    }));
    rendu();
  }

  function banniere(s, filAriane, texte, encart) {
    return `<section class="banniere${s.image_est_carte ? " carte-seule" : ""}${encart ? " avec-encart" : ""}"><img src="${esc(taille(s.image, 1800))}" alt="">
      <div class="conteneur"><nav class="ariane" aria-label="Fil d'Ariane">${filAriane}</nav><h1>${esc(s.nom)}</h1><p>${texte}</p>${encart || ""}</div></section>`;
  }

  function pageSet(id, params) {
    const s = SETS.get(id);
    if (!s) return introuvable();
    const promo = s.categorie === "promo";
    menuActif(promo ? "promos" : "");
    const l = PAR_SET.get(id) || [];
    const texte = promo
      ? `${l.length} cartes promotionnelles.`
      : `${s.nb_officiel} cartes dans la série, ${l.length} versions en comptant les hors-séries et signatures.${s.nom_en && s.nom_en !== s.nom ? ` Nom anglais : ${esc(s.nom_en)}.` : ""}`;
    const fil = `<a href="#/">Accueil</a> / ${promo ? '<a href="#/promos">Promos</a> / ' : ""}${esc(s.nom)}`;
    // Master set : chaque version de chaque carte, en normale et en foil quand elle existe (prix de référence Cardmarket).
    let master = 0, base = 0, sansPrix = 0, exemplaires = 0;
    for (const c of l) {
      const pn = c.prix ? (c.prix.tendance ?? c.prix.moyenne_30j) : null, pf = c.prix ? (c.prix.tendance_foil ?? c.prix.moyenne_30j_foil) : null;
      if (pn == null && pf == null) { sansPrix++; continue; }
      if (pn != null) { master += pn; exemplaires++; }
      if (pf != null) { master += pf; exemplaires++; }
      if (c.variante === "standard") base += pn ?? pf;
    }
    // Cartes manquantes du set de base (version standard), d'après Ma collection.
    const std = l.filter((c) => c.variante === "standard");
    const manquent = std.filter((c) => !COL.cartes[c.id]);
    const coutManque = manquent.reduce((t, c) => t + prixUnitaire(c, foilSeul(c) ? "f" : "n", "tendance"), 0);
    const aDesCartes = l.some((c) => COL.cartes[c.id]);
    const blocManque = !aDesCartes || !std.length ? "" : manquent.length
      ? `<div class="manque-set"><dt>Il vous manque</dt><dd>${manquent.length} / ${std.length}</dd><dd class="detail">cartes du set de base, environ ${eur(coutManque)} au prix de référence. <a href="${lienSet(id)}?var=standard&amp;poss=manque">Voir les cartes manquantes</a></dd></div>`
      : `<div class="manque-set complet"><dt>Set de base</dt><dd>Complet ✓</dd><dd class="detail">vous avez une version standard de chaque carte</dd></div>`;
    const encart = `<dl class="master-set">
        <div><dt>Master set</dt><dd>${eur(master)}</dd><dd class="detail">${exemplaires.toLocaleString("fr-FR")} exemplaires : toutes les versions, en normale et en foil</dd></div>
        ${!promo ? `<div><dt>Set de base</dt><dd>${eur(base)}</dd><dd class="detail">une version standard de chaque carte</dd></div>` : ""}
        ${blocManque}
      </dl>${sansPrix ? `<p class="master-note">${sansPrix} carte${sansPrix > 1 ? "s" : ""} sans vente récente sur Cardmarket, non comptée${sansPrix > 1 ? "s" : ""}. Prix de référence (tendance) Cardmarket.</p>` : `<p class="master-note">Prix de référence (tendance) Cardmarket.</p>`}`;
    listeFiltrable(banniere(s, fil, texte, encart), l, params, "set/" + encodeURIComponent(id), {});
  }

  function pagePromos(params) {
    menuActif("promos");
    const l = CARTES.filter((c) => SETS.get(c.set)?.categorie === "promo");
    const s = { nom: "Promos et coffrets", image: SETS.get("P-UNL")?.image };
    listeFiltrable(banniere(s, '<a href="#/">Accueil</a> / Promos',
      `${l.length} cartes de Proving Grounds, Nexus Night, coffrets et événements.`), l, params, "promos", { choixSet: false });
  }

  function pageRecherche(params) {
    menuActif("recherche");
    listeFiltrable(`<section class="entete-simple conteneur"><h1>Recherche</h1></section>`,
      CARTES, params, "recherche", { choixSet: true });
    if (matchMedia("(hover: hover)").matches) document.getElementById("fQ").focus({ preventScroll: true });
  }

  function pageCarte(id) {
    const c = PAR_ID.get(id);
    if (!c) return introuvable();
    const s = SETS.get(c.set) || { id: c.set, nom: c.set };
    menuActif(s.categorie === "promo" ? "promos" : "");
    const l = PAR_SET.get(c.set);
    const i = l.indexOf(c);
    const prec = l[i - 1], suiv = l[i + 1];
    const autres = CARTES.filter((x) => x.nom === c.nom && x.id !== c.id);
    const pays = c.orientation === "landscape" ? " paysage" : "";
    const chiffre = (v, t) => (v === null || v === undefined ? "" : `<div class="chiffre"><b>${esc(v)}</b><span>${t}</span></div>`);
    const info = (t, v) => (v ? `<dt>${t}</dt><dd>${v}</dd>` : "");
    const num = (x) => esc(String(x.numero).padStart(3, "0"));
    document.title = `${c.nom} (${c.code}) : Riftdex`;
    app.innerHTML = `<div class="scene"><div class="fond" style="background-image:url('${esc(taille(c.image, 600))}')"></div>
      <div class="conteneur">
        <nav class="voisines" aria-label="Cartes voisines">
          ${prec ? `<a href="${lienCarte(prec)}" data-sens="prec" title="Carte précédente (flèche gauche)">← ${num(prec)} ${esc(prec.nom)}</a>` : "<span></span>"}
          ${suiv ? `<a href="${lienCarte(suiv)}" data-sens="suiv" title="Carte suivante (flèche droite)">${num(suiv)} ${esc(suiv.nom)} →</a>` : "<span></span>"}
        </nav>
        <article class="fiche">
          <div class="visuel${pays}">${c.image ? (tourne(c) ? `<div class="cadre-paysage"><img${tourne(c)} src="${esc(c.image)}" alt="${esc(c.nom)}"></div>` : `<img src="${esc(c.image)}" alt="${esc(c.nom)}">`) : imageStandard(c) ? `<div class="avec-bandeau"><img src="${esc(imageStandard(c))}" alt="${esc(c.nom)}, illustration de la version standard"><span class="bandeau-standard">Visuel de la version standard, pas de cette promo</span></div>` : `<div class="sans-image grand"><b>${esc(c.nom)}</b><small>Visuel de cette version non publié</small></div>`}
            ${!c.image && imageStandard(c) ? `<p class="note-langue">Aucune source publique ne montre encore le visuel de cette promo : l'image ci-dessus est celle de la version standard.</p>` : ""}
            <p class="liens-visuel">${c.image ? `<a href="${esc(c.image)}" target="_blank" rel="noopener">Ouvrir l'image en taille réelle</a>` : ""}
              <button type="button" class="bouton-second partager" id="partager"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Partager</button></p></div>
          <div>
            <nav class="ariane" aria-label="Fil d'Ariane"><a href="#/">Accueil</a> / <a href="${lienSet(s.id)}">${esc(s.nom)}</a></nav>
            <div class="code-carte">${esc(c.code)}</div>
            <h1>${esc(c.nom)}</h1>
            <p class="sous">${esc([...c.type, ...c.super_type].join(", "))}${c.sous_titre ? ", " + esc(c.sous_titre) : ""}</p>
            ${c.domaines.length ? `<div class="domaines-carte">${c.domaines.map((d, k) => `<span class="domaine" style="--dom:${DOM_VAR(c.domaines_id[k])}">${ico("domaines", c.domaines_id[k], d)}${esc(d)}</span>`).join("")}</div>` : ""}
            <div class="chiffres">${chiffre(c.energie, "Énergie")}${chiffre(c.puissance, "Puissance")}${chiffre(c.power, "Coût en runes")}${chiffre(c.bonus_puissance, "Bonus de puissance")}</div>
            ${blocCollection(c)}
            ${blocSouhait(c)}
            ${blocPrix(c)}
            ${c.prix ? `<section class="courbe-prix" id="courbePrix" data-id="${esc(c.id)}" aria-label="Évolution du prix"></section>` : ""}
            ${c.texte ? `<div class="texte-carte">${texteCarte(c.texte)}</div>` : ""}
            ${c.effet ? `<div class="texte-carte"><strong>Effet : </strong>${texteCarte(c.effet)}</div>` : ""}
            ${LANGUE === "fr" && (c.texte || c.effet) ? '<p class="note-langue">Texte en anglais, comme sur la galerie officielle française.</p>' : ""}
            <dl class="infos">
              ${info("Extension", `<a href="${lienSet(s.id)}">${esc(s.nom)}</a>`)}
              ${info("Numéro", esc(c.numero) + (s.nb_officiel ? " sur " + s.nb_officiel : ""))}
              ${info("Rareté", c.rarete ? ico("raretes", c.rarete_id, c.rarete) + esc(c.rarete) : "")}
              ${info("Version", c.variante !== "standard" ? esc(LIBELLE_VARIANTE[c.variante]) : "")}
              ${info("Tags", esc(c.tags.join(", ")))}
              ${info("Illustration", esc(c.illustrateurs.join(", ")))}
            </dl>
          </div>
        </article>
        ${autres.length ? `<h2>Autres versions de cette carte</h2><div class="versions">${autres.map(vignette).join("")}</div>` : ""}
      </div></div>`;
    brancherCollection(c);
    brancherSouhait(c);
    chargerHisto().then(() => courbePrix(c));
    document.getElementById("partager").addEventListener("click", () => partagerCarte(c));
  }

  // Lien de partage : une petite page par carte (data/partage/, faite par le script) donne l'aperçu
  // nom + image dans Discord, WhatsApp ou un SMS, puis ouvre la fiche. Même règle de nom que fichier_partage().
  const SITE_EN_LIGNE = "https://riftdex.github.io/riftdex/";
  const fichierPartage = (id) => id.replace(/[^a-z0-9-]/g, (m) => "_" + m.charCodeAt(0).toString(16).padStart(2, "0")) + ".html";
  function partagerCarte(c) {
    const base = /^https?:$/.test(location.protocol) ? location.href.split("#")[0].replace(/[^/]*$/, "") : SITE_EN_LIGNE;
    const url = base + "data/partage/" + fichierPartage(c.id);
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      navigator.share({ title: `${c.nom} : Riftdex`, url }).catch(() => {});
      return;
    }
    navigator.clipboard.writeText(url).then(() => toast("Lien copié : collez-le dans Discord, WhatsApp ou un message"), () => prompt("Copiez ce lien :", url));
  }

  function blocCollection(c) {
    const e = possede(c.id);
    const ligne = (f, nom) => `<div class="compteur-col"><span>${nom}</span>
      <button type="button" data-moins="${f}" aria-label="Retirer une ${nom.toLowerCase()}">−</button>
      <output data-q="${f}">${e[f]}</output>
      <button type="button" data-plus="${f}" aria-label="Ajouter une ${nom.toLowerCase()}">+</button></div>`;
    const dans = COL.albums.filter((a) => a.cartes.includes(c.id));
    return `<section class="ma-col" id="maCol" data-id="${esc(c.id)}" aria-label="Ma collection">
      <div class="compteurs">${foilSeul(c) && !e.n ? "" : ligne("n", "Normale")}${ligne("f", "Foil")}</div>
      <div class="albums-carte">
        ${COL.albums.length ? `<select id="choixAlbum" aria-label="Album">${COL.albums.map((a) => `<option value="${esc(a.id)}">${esc(a.nom)}</option>`).join("")}</select>
        <button type="button" id="ajoutAlbum">Ajouter à l'album</button>` : `<a href="#/collection">Créer un album</a>`}
        ${dans.length ? `<p>Dans : ${dans.map((a) => `<a href="#/collection?album=${encodeURIComponent(a.id)}">${esc(a.nom)}</a>`).join(", ")}</p>` : ""}
      </div></section>`;
  }

  function brancherCollection(c) {
    const bloc = document.getElementById("maCol");
    bloc.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-plus],[data-moins]");
      if (!b) return;
      const f = b.dataset.plus || b.dataset.moins;
      ajouter(c.id, f, b.dataset.plus ? 1 : -1);
      majBlocs(c.id);
    });
    const ba = document.getElementById("ajoutAlbum");
    if (ba) ba.addEventListener("click", () => {
      const a = COL.albums.find((x) => x.id === document.getElementById("choixAlbum").value);
      if (!a.cartes.includes(c.id)) a.cartes.push(c.id);
      sauver();
      toast(`Ajoutée à l'album ${a.nom}`);
      pageCarte(c.id);
    });
  }

  function blocPrix(c) {
    const p = c.prix;
    if (!p) return '<p class="prix-absent">Pas encore de prix Cardmarket pour cette version.</p>';
    const ligne = (nom, t, m, b) => (t === null && m === null && b === null ? "" :
      `<tr><th scope="row">${nom}</th><td>${eur(t)}</td><td>${eur(m)}</td><td>${eur(b)}</td></tr>`);
    const lignes = p.prix_unique ? ligne("Prix", p.tendance, p.moyenne_30j, p.prix_bas)
      : ligne("Normale", p.tendance, p.moyenne_30j, p.prix_bas) + ligne("Foil", p.tendance_foil, p.moyenne_30j_foil, p.prix_bas_foil);
    return `<section class="prix" aria-label="Prix Cardmarket">
      <table><thead><tr><th><span class="lecteur">Finition</span></th><th>Tendance</th><th>Moyenne 30 jours</th><th>Prix le plus bas</th></tr></thead>
      <tbody>${lignes || '<tr><td colspan="4">Aucune vente récente.</td></tr>'}</tbody></table>
      <p>Prix Cardmarket du ${D.prix_du ? new Date(D.prix_du).toLocaleDateString("fr-FR") : "jour"}, toutes langues confondues${p.appariement ? ", version estimée parmi plusieurs impressions" : ""}. <a href="${esc(p.url)}" target="_blank" rel="noopener">Voir les offres sur Cardmarket</a> · <a href="${esc(p.url + (p.url.includes("?") ? "&" : "?") + "sellerCountry=12&language=2")}" target="_blank" rel="noopener">Premier prix France (vendeurs FR, cartes FR)</a></p>
    </section>`;
  }

  /* ---------- Historique des prix (chargé seulement quand une page en a besoin) ---------- */
  let promesseHisto = null;
  function chargerHisto() {
    if (window.RIFTBOUND_HISTO !== undefined) return Promise.resolve(window.RIFTBOUND_HISTO);
    if (!promesseHisto) promesseHisto = new Promise((ok) => {
      const s = document.createElement("script");
      s.src = "data/historique.js?v=" + encodeURIComponent(D.genere_le || "");
      s.onload = () => { if (window.RIFTBOUND_HISTO === undefined) window.RIFTBOUND_HISTO = null; ok(window.RIFTBOUND_HISTO); };
      s.onerror = () => { window.RIFTBOUND_HISTO = null; ok(null); };
      document.head.appendChild(s);
    });
    return promesseHisto;
  }

  // Prix d'une carte jour après jour. Avant le premier relevé, trois points estimés
  // d'après les moyennes Cardmarket sur 30 jours, 7 jours et 1 jour.
  function seriePrix(c, finition) {
    const p = c.prix, H = window.RIFTBOUND_HISTO, sfx = finition === "f" && !p.prix_unique ? "_foil" : "";
    const k = finition === "f" && !p.prix_unique ? 1 : 0;
    const jour = (d) => new Date(d + "T12:00:00");
    const ref = jour((D.prix_du || D.genere_le).slice(0, 10));
    const reels = [];
    const s = H && H.prix[c.id];
    if (s) H.dates.forEach((d, i) => { const v = s[i] && s[i][k]; if (v != null) reels.push({ date: jour(d), valeur: v, estime: false }); });
    const auj = p["tendance" + sfx];
    if (!reels.length && auj != null) reels.push({ date: ref, valeur: auj, estime: false });
    const premiere = reels.length ? reels[0].date : ref;
    const pts = [];
    for (const [dec, cle] of [[30, "moyenne_30j"], [7, "moyenne_7j"], [1, "moyenne_1j"]]) {
      const v = p[cle + sfx], d = new Date(ref); d.setDate(d.getDate() - dec);
      if (v != null && d < premiere) pts.push({ date: d, valeur: v, estime: true });
    }
    return pts.concat(reels);
  }
  // Variation entre le point le plus proche d'il y a N jours et le dernier point.
  function variation(pts, jours) {
    if (pts.length < 2) return null;
    const fin = pts[pts.length - 1], cible = +fin.date - jours * 864e5;
    let ancien = null;
    for (const p of pts) if (+p.date <= cible + 864e5 / 2) ancien = p;
    if (!ancien || !ancien.valeur || ancien === fin) return null;
    return (fin.valeur - ancien.valeur) / ancien.valeur;
  }
  function courbePrix(c, finition) {
    const zone = document.getElementById("courbePrix");
    if (!zone || zone.dataset.id !== c.id) return;
    const p = c.prix, double = !p.prix_unique && (p.tendance != null || p.moyenne_30j != null) && (p.tendance_foil != null || p.moyenne_30j_foil != null);
    if (!finition) finition = p.tendance == null && p.moyenne_30j == null && !p.prix_unique ? "f" : "n";
    const pts = seriePrix(c, finition);
    if (pts.length < 2) { zone.hidden = true; return; }
    const v7 = variation(pts, 7), v30 = variation(pts, 30);
    const pct = (v, t) => v == null ? "" : `<span class="variation ${v > 0.005 ? "hausse" : v < -0.005 ? "baisse" : ""}"><b>${v > 0 ? "+" : ""}${(v * 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })}${PCT}</b> ${t}</span>`;
    zone.innerHTML = `<div class="courbe-tete"><h2>Évolution du prix</h2>
        ${double ? `<div class="vue" role="group" aria-label="Finition"><button type="button" data-fin="n" aria-pressed="${finition === "n"}">Normale</button><button type="button" data-fin="f" aria-pressed="${finition === "f"}">Foil</button></div>` : ""}</div>
      <div class="variations">${pct(v7, "sur 7 jours")}${pct(v30, "sur 30 jours")}</div>
      ${graphique(pts, "Évolution du prix de " + c.nom, true)}
      <p class="note-graphe">Prix de référence Cardmarket relevé chaque jour. Les points en pointillés, avant le premier relevé, sont estimés d'après les moyennes sur 30, 7 et 1 jour.</p>`;
    brancherGraphique(pts);
    zone.querySelectorAll("[data-fin]").forEach((b) => b.addEventListener("click", () => courbePrix(c, b.dataset.fin)));
  }

  /* ---------- Gacha : ouverture de boosters virtuels ---------- */
  // Composition officielle (galerie Riot, « Collectability in Riftbound: Origins ») :
  // 7 communes, 3 peu communes, 2 rares ou mieux, 1 foil, 1 rune. Épique : 1 booster sur 4 environ ;
  // alt-art : 2 par boîte de 24 ; hors-série : 1 pour 3 boîtes ; signature : 1 hors-série sur 10.
  // Les cartes « SP » (K/DA, Crystal Rose) sortent aussi souvent que les alt-arts (annonces Riot de Vendetta et Radiance).
  const CLE_GACHA = "riftdex-gacha-v1";
  const GACHA = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(CLE_GACHA));
      if (d && d.cartes) return Object.assign({ ouverts: {}, meilleure: null, histo: [], chance: null }, d);
    } catch (e) { /* rien d'enregistré */ }
    return { cartes: {}, ouverts: {}, meilleure: null, histo: [], chance: null };
  })();
  const sauverGacha = () => { localStorage.setItem(CLE_GACHA, JSON.stringify(GACHA)); sauvegardeAuto(); };
  const P_EPIQUE = 1 - Math.sqrt(0.75), P_ALT = 2 / 24, P_HORS = 1 / 72, P_SIGN = 0.1, P_RUNE_ALT = 1 / 36;
  // Carte « Ultimate » de Radiance : 0,025 % des boosters, chiffre donné par Riot.
  const ULTIME = "rad-184-167", P_ULTIME = 0.00025;
  // Emplacement foil : toujours une commune ou une peu commune (Julien) ; rares et épiques ne sortent que des 2 emplacements rares.
  const FOIL_RARETE = [["common", 0.66], ["uncommon", 0.34]];
  const reserves = {};
  function reserve(sid) {
    if (reserves[sid]) return reserves[sid];
    const s = SETS.get(sid), l = (PAR_SET.get(sid) || []).filter((c) => c.source !== "cardmarket" && c.image);
    const rune = (c) => c.type.includes("Rune");
    const jeton = (c) => /-t\d+/.test(c.id); // jetons numérotés à part (Bird, Buff, Gold…) : jamais une carte spéciale
    const std = (r) => l.filter((c) => c.variante === "standard" && c.rarete_id === r && !rune(c));
    const r = {
      common: std("common"), uncommon: std("uncommon"), rare: std("rare"), epic: std("epic"),
      alt: l.filter((c) => c.variante === "hors-série" && c.numero <= s.nb_officiel && !rune(c) && !jeton(c)),
      hors: l.filter((c) => c.variante === "hors-série" && c.numero > s.nb_officiel && !rune(c) && !jeton(c) && c.id !== ULTIME),
      signature: l.filter((c) => c.variante === "signature"),
    };
    // Runes : la version commune va dans l'emplacement rune, les showcases restent très rares (P_RUNE_ALT).
    // Jamais de rune promo (Nexus Night…) : le script range chaque version d'après le catalogue TCGplayer.
    const runes = (PAR_SET.get(sid) || []).filter((c) => rune(c) && c.image);
    // Rune commune sans visuel publié (Spiritforged, Unleashed) : on prend la même rune d'Origines.
    const ogn = (PAR_SET.get("OGN") || []).filter((c) => rune(c) && c.rarete_id === "common");
    r.rune = ogn.map((o) => runes.find((c) => c.rarete_id === "common" && c.nom === o.nom) || o);
    r.runeAlt = runes.filter((c) => c.rarete_id === "showcase");
    r.ultime = l.filter((c) => c.id === ULTIME);
    return (reserves[sid] = r);
  }
  const NOM_GACHA = "Pack Vault";
  // Boosters dans l'ordre de sortie des extensions (une extension inconnue se range à la fin).
  const ORDRE_SORTIE = ["OGN", "SFD", "UNL", "VEN", "RAD"];
  const SETS_GACHA = D.sets.filter((s) => s.categorie === "extension" && reserve(s.id).common.length && reserve(s.id).rare.length)
    .sort((a, b) => (ORDRE_SORTIE.indexOf(a.id) + 99) % 99 - (ORDRE_SORTIE.indexOf(b.id) + 99) % 99);
  // Tire une carte au hasard ; « pris » retient les cartes déjà sorties du booster pour ne jamais donner deux fois la même.
  function tirer(l, pris) {
    const reste = l.filter((c) => !pris.has(c.id)), choix = reste.length ? reste : l;
    const c = choix[Math.floor(Math.random() * choix.length)];
    if (c) pris.add(c.id);
    return c;
  }
  function booster(sid) {
    const r = reserve(sid), cartes = [], pris = new Set();
    // Une carte spéciale remplace parfois le second emplacement rare.
    const x = Math.random();
    let speciale = null;
    if (x < P_ULTIME && r.ultime.length) speciale = tirer(r.ultime, pris);
    else if (x < P_HORS) speciale = Math.random() < P_SIGN && r.signature.length ? tirer(r.signature, pris) : tirer(r.hors, pris);
    else if (x < P_HORS + P_ALT) speciale = tirer(r.alt, pris);
    for (let i = 0; i < 7; i++) cartes.push({ c: tirer(r.common, pris), foil: false, rang: 0 });
    for (let i = 0; i < 3; i++) cartes.push({ c: tirer(r.uncommon, pris), foil: false, rang: 1 });
    for (let i = speciale ? 1 : 0; i < 2; i++) cartes.push({ c: tirer(Math.random() < P_EPIQUE && r.epic.length ? r.epic : r.rare, pris), foil: false, rang: 2 });
    if (speciale) cartes.push({ c: speciale, foil: false, rang: 4 });
    let t = Math.random(), rar = "common";
    for (const [k, p] of FOIL_RARETE) { if (t < p) { rar = k; break; } t -= p; }
    // Ordre d'un vrai booster (Julien) : communes, peu communes, puis la foil (commune ou peu commune),
    // puis rares, épiques et au-dessus. Cartes spéciales, puis la rune.
    const foil = { c: tirer(r[rar].length ? r[rar] : r.common, pris), foil: true, rang: 3 };
    const runeTiree = { c: tirer(Math.random() < P_RUNE_ALT && r.runeAlt.length ? r.runeAlt : r.rune, pris), foil: false, rang: 0 };
    const rg = (y) => { const k = ORDRE_RARETE.indexOf(y.c.rarete_id), v = k < 0 ? ORDRE_RARETE.length : k; return y.foil ? Math.max(v, 1) : v; };
    const tri = [...cartes, foil].filter((y) => y.c).map((y, i) => [y, i])
      .sort(([a, i], [b, j]) => (a.rang === 4) - (b.rang === 4) || rg(a) - rg(b) || a.foil - b.foil || i - j).map(([y]) => y);
    return [...tri, runeTiree].filter((y) => y.c);
  }
  const prixTirage = (x) => prixUnitaire(x.c, x.foil ? "f" : "n", "tendance") || prixUnitaire(x.c, x.foil ? "n" : "f", "tendance");
  function enregistrerTirage(sid, cartes) {
    GACHA.ouverts[sid] = (GACHA.ouverts[sid] || 0) + 1;
    for (const x of cartes) {
      const e = GACHA.cartes[x.c.id] || (GACHA.cartes[x.c.id] = { n: 0, f: 0 });
      x.nouvelle = !e.n && !e.f;
      e[x.foil ? "f" : "n"]++;
      const v = prixTirage(x);
      if (!GACHA.meilleure || v > GACHA.meilleure.valeur) GACHA.meilleure = { id: x.c.id, foil: x.foil, valeur: v };
    }
    // Compteurs de chance : depuis leur mise en place seulement, les anciens tirages suivaient d'autres règles.
    const ch = GACHA.chance || (GACHA.chance = { depuis: new Date().toISOString().slice(0, 10), b: {}, epique: 0, alt: 0, hors: 0, signee: 0, rune: 0, valeur: 0 });
    ch.b[sid] = (ch.b[sid] || 0) + 1;
    for (const x of cartes) {
      ch.valeur += prixTirage(x);
      if (x.rang === 4) ch[x.c.variante === "signature" ? "signee" : reserve(sid).alt.includes(x.c) ? "alt" : "hors"]++;
      else if (x.c.rarete_id === "epic") ch.epique++;
      else if (x.c.rarete_id === "showcase") ch.rune++;
    }
  }
  // Ce qu'un booster de l'extension donne en moyenne : nombre de grosses cartes et valeur.
  const attendus = {};
  function attendu(sid) {
    if (attendus[sid]) return attendus[sid];
    const r = reserve(sid), moy = (l, foil) => l.length ? l.reduce((t, c) => t + prixTirage({ c, foil }), 0) / l.length : 0;
    const sign = r.signature.length ? P_SIGN : 0, rune = r.runeAlt.length ? P_RUNE_ALT : 0, rares = 2 - P_ALT - P_HORS;
    return (attendus[sid] = {
      epique: P_EPIQUE * rares, alt: P_ALT, hors: P_HORS * (1 - sign), signee: P_HORS * sign, rune,
      valeur: 7 * moy(r.common) + 3 * moy(r.uncommon) + rares * (P_EPIQUE * moy(r.epic) + (1 - P_EPIQUE) * moy(r.rare)) +
        P_ALT * moy(r.alt) + P_HORS * ((1 - sign) * moy(r.hors) + sign * moy(r.signature)) +
        FOIL_RARETE.reduce((t, [k, p]) => t + p * moy(r[k], true), 0) + (1 - rune) * moy(r.rune) + rune * moy(r.runeAlt),
    });
  }
  // Part des tirages possibles que l'on dépasse avec k grosses cartes quand on en attend m (loi de Poisson).
  function mieuxQue(k, m) {
    if (m > 200) { const z = (k - m) / Math.sqrt(m); return 1 / (1 + Math.exp(-1.7 * z)); }
    let p = Math.exp(-m), somme = 0;
    for (let i = 0; i < k; i++) { somme += p; p *= m / (i + 1); }
    return Math.min(1, somme + p / 2);
  }
  function totauxGacha(ids) {
    let v = 0, n = 0, f = 0, k = 0;
    for (const id of ids) {
      const c = PAR_ID.get(id), e = GACHA.cartes[id];
      if (!c || !e) continue;
      v += e.n * prixUnitaire(c, "n", "tendance") + e.f * (prixUnitaire(c, "f", "tendance") || prixUnitaire(c, "n", "tendance"));
      n += e.n; f += e.f; k++;
    }
    return { valeur: v, cartes: n + f, foils: f, differentes: k };
  }

  let majVault = null, finGlisse = null;
  function pageGacha(params) {
    menuActif("pack-vault");
    let sid = SETS.has(params.get("set")) && SETS_GACHA.some((s) => s.id === params.get("set")) ? params.get("set") : SETS_GACHA[0].id;
    let actif = SETS_GACHA.findIndex((x) => x.id === sid);
    GFILTRE.tout = false;
    app.innerHTML = `<section class="vitrine" aria-label="Choisir un booster">
        <div class="vitrine-fond" id="vitrineFond"></div>
        <h1>${NOM_GACHA}</h1>
        <div class="scene-carrousel">
          <div class="carrousel" id="carrousel" role="listbox" aria-label="Boosters" tabindex="0">
            ${SETS_GACHA.map((x, k) => `<div class="booster-c" role="option" data-i="${k}" aria-label="Booster ${esc(x.nom)}">
              <div class="b3d"><div class="b-face avant">${visuelBooster(x, 700)}<i class="reflet"></i><i class="serti haut"></i><i class="serti bas"></i></div>
                <div class="b-face dos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 16 16 30 3 16Z" fill="none" stroke="#d9b46a" stroke-width="1.2"/><path d="M16 8 23 16 16 24 9 16Z" fill="#8a7bff"/></svg></div>
                <div class="b-tranche gauche"></div><div class="b-tranche droite"></div></div>
              <div class="ombre-b"></div></div>`).join("")}
          </div>
          <button type="button" class="fleche prec" id="cPrec" aria-label="Booster précédent">‹</button>
          <button type="button" class="fleche suiv" id="cSuiv" aria-label="Booster suivant">›</button>
        </div>
        <div class="points-c" role="tablist" aria-label="Extensions">${SETS_GACHA.map((x, k) => `<button type="button" role="tab" data-point="${k}" aria-label="${esc(x.nom)}"></button>`).join("")}</div>
        <div class="conteneur infos-booster">
          <h2 id="nomBooster" aria-live="polite"></h2>
          <div class="boutons-gacha">
            <button type="button" class="bouton-principal" data-ouvrir="1">Ouvrir un booster</button>
            <button type="button" class="bouton-second" data-ouvrir="10">10 boosters</button>
            <button type="button" class="bouton-second" data-ouvrir="24">Boîte de 24</button>
          </div>
          <p class="liens-vitrine"><button type="button" class="bouton-son" id="voirChances">Chances de tirage</button>${boutonSon()}</p>
        </div>
      </section>
      <div class="conteneur">
        <div id="tirage"></div>
        <section id="mesTirages"></section>
        <h2 id="col">Classeur</h2>
        <p class="chapeau">Les cartes de vos boosters virtuels, à part de votre vraie collection. Celles qui vous manquent sont en gris.</p>
        <div class="completion" id="completion"></div>
        <div id="colGacha"></div>
        <p class="sauvegarde"><button type="button" id="resetGacha" class="danger">Réinitialiser cette collection</button></p>
      </div>
      <dialog class="chances" id="chances" aria-labelledby="titreChances"></dialog>`;
    const car = document.getElementById("carrousel");
    const items = [...car.querySelectorAll(".booster-c")];
    const n = items.length;
    const ecart = (k) => { let d = k - actif; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return d; };
    function infos() {
      const s = SETS.get(sid);
      document.getElementById("nomBooster").textContent = s.nom;
      document.getElementById("vitrineFond").style.backgroundImage = `url('${taille(s.image, 1600)}')`;
    }
    app.querySelectorAll("[data-ouvrir]").forEach((b) => b.addEventListener("click", () => ouvrir(sid, +b.dataset.ouvrir)));
    document.getElementById("voirChances").addEventListener("click", () => montrerChances(sid));
    let precedents = items.map((_, k) => ecart(k));
    let vitrine3d = null;
    function placer() {
      items.forEach((el, k) => {
        const d = ecart(k), a = Math.abs(d);
        // Un booster qui passe d'un bord à l'autre réapparaît sans traverser la scène.
        const saut = Math.abs(d - precedents[k]) > 2;
        el.classList.toggle("sans-transition", saut);
        precedents[k] = d;
        // Le booster qui quitte le centre revient doucement de face.
        if (d !== 0) { const b = el.querySelector(".b3d"); b.style.removeProperty("--rx"); b.style.removeProperty("--ry"); }
        el.style.setProperty("--d", d); el.style.setProperty("--a", a);
        el.classList.toggle("centre", d === 0);
        el.setAttribute("aria-selected", d === 0 ? "true" : "false");
        el.hidden = a > 2;
      });
      document.querySelectorAll("[data-point]").forEach((b, k) => b.setAttribute("aria-selected", k === actif ? "true" : "false"));
      if (vitrine3d) vitrine3d.aller(precedents);
    }
    function choisir(k) {
      actif = ((k % n) + n) % n;
      const nouveau = SETS_GACHA[actif].id;
      placer();
      if (nouveau === sid && !GFILTRE.tout) return;
      sid = nouveau;
      GFILTRE.tout = false;
      history.replaceState(null, "", "#/pack-vault?set=" + sid);
      infos();
      afficherColGacha(sid);
      SON.jouer("froissement");
    }
    // Safari iOS ne redessine pas toujours une image chargée dans une scène 3D : elle restait
    // coupée à sa partie haute. On la montre seulement une fois entièrement chargée et décodée.
    car.querySelectorAll(".booster-img").forEach((img) => {
      const montrer = () => { (img.decode ? img.decode() : Promise.resolve()).catch(() => {}).then(() => img.classList.add("chargee")); };
      if (img.complete && img.naturalWidth) montrer();
      else img.addEventListener("load", montrer, { once: true });
    });
    // Après une ouverture, les chiffres, l'historique et le classeur se remettent à jour sans recharger la page.
    majVault = () => { mesTirages(); afficherColGacha(sid); };
    placer(); infos(); majVault();
    // Les boosters passent en vraie 3D dès que le moteur est chargé ; sinon le carrousel simple reste en place.
    if (window.Booster3D && Booster3D.supporte() && SETS_GACHA.every((x) => x.booster)) {
      Booster3D.carrousel({
        conteneur: car.parentElement, boosters: SETS_GACHA.map((x) => x.booster), ecarts: () => precedents,
        repere: () => ({ haut: items[0].offsetHeight }), pas: () => (matchMedia("(max-width: 640px)").matches ? 0.6 : 0.7),
        surFin: () => { vitrine3d = null; car.classList.remove("en-3d"); },
      }).then((v) => { if (!v) return; vitrine3d = v; v.aller(precedents); car.classList.add("en-3d"); }).catch(() => {});
    }
    document.getElementById("completion").addEventListener("click", (e) => {
      const b = e.target.closest("[data-serie]");
      if (!b) return;
      if (b.dataset.serie) choisir(SETS_GACHA.findIndex((x) => x.id === b.dataset.serie));
      else { GFILTRE.tout = true; afficherColGacha(sid); }
      document.querySelector(`#completion [data-serie="${b.dataset.serie}"]`).focus({ preventScroll: true });
    });
    document.getElementById("cPrec").addEventListener("click", () => choisir(actif - 1));
    document.getElementById("cSuiv").addEventListener("click", () => choisir(actif + 1));
    document.querySelectorAll("[data-point]").forEach((b) => b.addEventListener("click", () => choisir(+b.dataset.point)));
    car.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); choisir(actif - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); choisir(actif + 1); }
      if (e.key === "Enter" && e.target === car) ouvrir(sid, 1);
    });
    // Glisser pour faire tourner ; clic sur un booster de côté pour l'amener au centre, sur celui du centre pour l'ouvrir.
    let depart = null, glisse = false;
    car.addEventListener("pointerdown", (e) => { depart = { x: e.clientX, k: actif }; glisse = false; });
    car.addEventListener("pointermove", (e) => {
      const c = car.querySelector(".booster-c.centre .b3d");
      if (c && e.pointerType === "mouse") {
        // Le booster du centre se tourne légèrement vers la souris, sans jamais pivoter sur lui-même.
        const r = c.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (r.width * 1.6)));
        const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (r.height * 1.2)));
        c.style.setProperty("--rx", (ny * -7).toFixed(2) + "deg");
        c.style.setProperty("--ry", (nx * 10).toFixed(2) + "deg");
        if (vitrine3d) vitrine3d.souris(nx, ny);
      }
      if (!depart) return;
      const dx = e.clientX - depart.x;
      if (Math.abs(dx) > 50) { glisse = true; choisir(depart.k - Math.round(dx / 140) || depart.k - Math.sign(dx)); }
    });
    car.addEventListener("pointerleave", () => { if (vitrine3d) vitrine3d.souris(0, 0); const c = car.querySelector(".booster-c.centre .b3d"); if (c) { c.style.removeProperty("--rx"); c.style.removeProperty("--ry"); } });
    // Un seul écouteur sur la fenêtre, remplacé à chaque visite de la page.
    if (finGlisse) finGlisse.abort();
    finGlisse = new AbortController();
    addEventListener("pointerup", () => { depart = null; }, { signal: finGlisse.signal });
    car.addEventListener("click", (e) => {
      if (glisse) { glisse = false; return; }
      const it = e.target.closest(".booster-c");
      if (!it) return;
      const k = +it.dataset.i;
      if (k === actif) ouvrir(sid, 1); else choisir(k);
    });
    const r = document.getElementById("resetGacha");
    r.addEventListener("click", () => {
      if (!r.dataset.confirme) { r.dataset.confirme = "1"; r.textContent = "Confirmer : effacer toutes les cartes de cette collection"; return; }
      GACHA.cartes = {}; GACHA.ouverts = {}; GACHA.meilleure = null; GACHA.histo = []; GACHA.chance = null; sauverGacha(); route();
    });
  }

  // Chances de tirage, dans une fenêtre à part pour garder la page légère.
  function montrerChances(sid) {
    const r = reserve(sid), sur = (p) => `1 sur ${Math.round(1 / p).toLocaleString("fr-FR")}`;
    const lignes = [
      ["Épique", "1 sur 4", r.epic], ["Illustration alternative", sur(P_ALT), r.alt], ["Hors-série", sur(P_HORS), r.hors],
      ["Hors-série signée", sur(P_HORS * P_SIGN), r.signature], ["Rune Showcase", sur(P_RUNE_ALT), r.runeAlt], ["Ultimate", sur(P_ULTIME), r.ultime],
    ].filter((x) => x[2].length);
    const d = document.getElementById("chances");
    d.innerHTML = `<h2 id="titreChances">Booster ${esc(SETS.get(sid).nom)}</h2>
      <p>14 cartes, jamais deux fois la même : 7 communes, 3 peu communes, 1 foil commune ou peu commune, 2 rares ou mieux, 1 rune.</p>
      <table><thead><tr><th scope="col">Carte</th><th scope="col">Boosters</th></tr></thead><tbody>${lignes.map(([nom, p]) => `<tr><th scope="row">${nom}</th><td>${p}</td></tr>`).join("")}</tbody></table>
      <p class="petit">Moyennes d'après les chiffres publiés par Riot, sauf la rune Showcase, estimée. Chaque booster est tiré au sort : une boîte de 24 ne garantit rien.</p>
      <button type="button" class="bouton-principal">Fermer</button>`;
    d.querySelector("button").addEventListener("click", () => d.close());
    d.onclick = (e) => { if (e.target === d) d.close(); };
    d.showModal();
  }

  // Une carte de l'historique ou du palmarès, à agrandir d'un clic.
  const mini = (x, k) => `<button type="button" class="mini-carte${x.foil ? " foil" : ""}" data-k="${k}" aria-label="${esc(x.c.nom)}, ${textePrix(x.c, prixTirage(x))}, agrandir"><span class="cadre"><img${tourne(x.c)} src="${esc(taille(x.c.image, 240))}" alt="" loading="lazy"></span><b>${textePrix(x.c, prixTirage(x))}</b></button>`;
  function mesTirages() {
    const zone = document.getElementById("mesTirages");
    const nb = Object.values(GACHA.ouverts).reduce((a, b) => a + b, 0);
    zone.hidden = !nb;
    if (!nb) return;
    const t = totauxGacha(Object.keys(GACHA.cartes));
    const belles = Object.entries(GACHA.cartes).map(([id, e]) => ({ c: PAR_ID.get(id), foil: !!e.f && !e.n })).filter((x) => x.c && x.c.image)
      .sort((a, b) => prixTirage(b) - prixTirage(a)).slice(0, 8);
    const ch = GACHA.chance, nbCh = ch ? Object.values(ch.b).reduce((a, b) => a + b, 0) : 0;
    let blocChance = '<p class="chapeau">Ouvrez un booster pour commencer le compte.</p>';
    if (nbCh) {
      const att = {};
      for (const [sid, n] of Object.entries(ch.b)) if (SETS.has(sid)) for (const [k, v] of Object.entries(attendu(sid))) att[k] = (att[k] || 0) + n * v;
      const cles = ["epique", "alt", "hors", "signee", "rune"], somme = (o) => cles.reduce((a, k) => a + (o[k] || 0), 0);
      const pct = Math.max(1, Math.min(99, Math.round(mieuxQue(somme(ch), somme(att)) * 100)));
      const nombre = (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: v < 0.1 ? 2 : 1 });
      const verdict = nbCh < 10 ? `Encore ${10 - nbCh} booster${nbCh < 9 ? "s" : ""} à ouvrir pour juger votre chance.`
        : `Vos grosses cartes font mieux que <b>${pct}${PCT}</b> des tirages possibles sur ${nbCh.toLocaleString("fr-FR")} boosters.`;
      const ligne = (nom, a, b, f) => `<tr class="${a > b ? "dessus" : ""}"><th scope="row">${nom}</th><td>${f(a)}</td><td>${f(b)}</td></tr>`;
      blocChance = `<p class="verdict">${verdict}</p>
        <table><thead><tr><th scope="col">Depuis le ${new Date(ch.depuis + "T12:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</th><th scope="col">Obtenu</th><th scope="col">En moyenne</th></tr></thead><tbody>
        ${[["Épiques", "epique"], ["Illustrations alternatives", "alt"], ["Hors-série", "hors"], ["Signées", "signee"], ["Runes Showcase", "rune"]].filter(([, k]) => att[k]).map(([nom, k]) => ligne(nom, ch[k], att[k], nombre)).join("")}
        ${ligne("Valeur par booster", ch.valeur / nbCh, att.valeur / nbCh, eur)}</tbody></table>`;
    }
    const histo = GACHA.histo.slice(0, 40);
    const date = (ms) => new Date(ms).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) + ", " + new Date(ms).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    const titreNb = (n) => n === 1 ? "1 booster" : n === 24 ? "Boîte de 24" : n + " boosters";
    const ligneHisto = (h, i) => `<details data-h="${i}"><summary><span><b>${titreNb(h.nb)} ${esc(SETS.get(h.s)?.nom || h.s)}</b><small>${date(h.t)}</small></span><span class="valeur">${eur(h.v)}</span></summary><div class="minis"></div></details>`;
    zone.innerHTML = `<h2>Mes tirages</h2>
      <dl class="chiffres-col">
        <div><dt>Valeur virtuelle</dt><dd>${eur(t.valeur)}</dd></div>
        <div><dt>Boosters ouverts</dt><dd>${nb.toLocaleString("fr-FR")}</dd></div>
        <div><dt>Cartes</dt><dd>${t.cartes.toLocaleString("fr-FR")}</dd></div>
        <div><dt>Dont foil</dt><dd>${t.foils.toLocaleString("fr-FR")}</dd></div>
      </dl>
      <h3>Vos plus belles cartes</h3>
      <div class="minis belles" id="belles">${belles.map(mini).join("")}</div>
      <div class="bilan-tirages">
        <div class="bloc-chance"><h3>Votre chance</h3>${blocChance}</div>
        <div class="bloc-histo"><h3>Dernières ouvertures</h3>${histo.length ? histo.slice(0, 6).map(ligneHisto).join("") + (histo.length > 6 ? `<button type="button" class="tout-effacer" id="plusHisto">Voir les ${histo.length} dernières</button>` : "") : '<p class="chapeau">Vos prochaines ouvertures apparaîtront ici.</p>'}</div>
      </div>`;
    document.getElementById("belles").addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) loupe(belles, +b.dataset.k); });
    const bloc = zone.querySelector(".bloc-histo");
    const cartesDe = (h) => h.c.map((id) => ({ c: PAR_ID.get(id.replace(/\*$/, "")), foil: id.endsWith("*") })).filter((x) => x.c);
    // Les vignettes d'une ouverture ne se chargent qu'au moment où on la déplie.
    bloc.addEventListener("toggle", (e) => {
      const m = e.target.querySelector(".minis"), h = histo[+e.target.dataset.h];
      if (e.target.open && !m.children.length) m.innerHTML = cartesDe(h).map(mini).join("") + (h.nb > 1 ? `<p class="petit">Les ${h.c.length} plus belles cartes de cette ouverture.</p>` : "");
    }, true);
    bloc.addEventListener("click", (e) => {
      const b = e.target.closest("[data-k]");
      if (b) loupe(cartesDe(histo[+b.closest("[data-h]").dataset.h]), +b.dataset.k);
      if (e.target.id === "plusHisto") e.target.outerHTML = histo.slice(6).map((h, i) => ligneHisto(h, i + 6)).join("");
    });
  }
  // Avancement par extension ; sert aussi à choisir la série affichée dans le classeur.
  function completionGacha(sid) {
    const etat = (id) => { const base = (PAR_SET.get(id) || []).filter((c) => c.variante === "standard" && c.source !== "cardmarket"); return [base.filter((c) => GACHA.cartes[c.id]).length, base.length]; };
    const lignes = SETS_GACHA.map((x) => [x.id, x.nom, ...etat(x.id)]);
    lignes.push(["", "Toutes les extensions", lignes.reduce((t, l) => t + l[2], 0), lignes.reduce((t, l) => t + l[3], 0)]);
    document.getElementById("completion").innerHTML = lignes.map(([id, nom, eu, total]) => {
      const choisi = GFILTRE.tout ? !id : id === sid;
      return `<button type="button" data-serie="${id}" class="barre-set${choisi ? " active" : ""}" aria-pressed="${choisi}"><span>${esc(nom)}</span><span class="jauge"><i style="width:${total ? (eu / total) * 100 : 0}%"></i></span><span>${eu} / ${total}</span></button>`;
    }).join("");
  }
  // Toutes les cartes que l'on peut sortir d'un booster de l'extension, plus celles déjà obtenues.
  function classeur(sid) {
    const ids = new Set(Object.values(reserve(sid)).flat().map((c) => c.id));
    return (PAR_SET.get(sid) || []).filter((c) => ids.has(c.id) || GACHA.cartes[c.id]);
  }

  // Filtres de la collection Gacha (gardés pendant la visite).
  const GFILTRE = { q: "", dom: [], type: "", rar: "", var: "", fin: "", tri: "", poss: "", tout: false };
  function afficherColGacha(sid) {
    completionGacha(sid);
    const zone = document.getElementById("colGacha");
    const base = GFILTRE.tout ? SETS_GACHA.flatMap((x) => classeur(x.id)) : classeur(sid);
    const eu = (c) => GACHA.cartes[c.id] || { n: 0, f: 0 };
    let montrees = PAGE;
    const types = [...new Set(base.flatMap((c) => c.type))].sort();
    const rars = [...new Map(base.filter((c) => c.rarete_id).map((c) => [c.rarete_id, c.rarete])).entries()].sort((x, y) => ORDRE_RARETE.indexOf(x[0]) - ORDRE_RARETE.indexOf(y[0]));
    const vars = [...new Set(base.map((c) => c.variante))];
    const doms = ORDRE_DOMAINES.filter((d) => D.icones.domaines[d]);
    const sel = (v, x) => (v === x ? "selected" : "");
    if (innerWidth <= 860 && !zone.querySelector(".zone-filtres")) FILTRES_OUVERTS = false;
    zone.innerHTML = `<div class="zone-filtres">${barreFiltres({
        nom: "Filtrer ma collection Pack Vault", idQ: "gQ", q: GFILTRE.q, attrDom: "gdom", doms, dom: GFILTRE.dom,
        tri: `<select id="gTri"><option value="">Par numéro</option><option value="prix" ${sel("prix", GFILTRE.tri)}>Prix décroissant</option><option value="qte" ${sel("qte", GFILTRE.tri)}>Quantité</option><option value="nom" ${sel("nom", GFILTRE.tri)}>Nom</option></select>`,
        champs: champ("Type", "gType", `<option value="">Tous</option>${types.map((t) => `<option ${sel(t, GFILTRE.type)}>${esc(t)}</option>`).join("")}`) +
          champ("Rareté", "gRar", `<option value="">Toutes</option>${rars.map(([id, l]) => `<option value="${id}" ${sel(id, GFILTRE.rar)}>${esc(l)}</option>`).join("")}`) +
          (vars.length > 1 ? champ("Version", "gVar", `<option value="">Toutes</option>${vars.map((v) => `<option value="${v}" ${sel(v, GFILTRE.var)}>${esc(LIBELLE_VARIANTE[v] || "Standard")}</option>`).join("")}`) : "") +
          champ("Finition", "gFin", `<option value="">Toutes</option><option value="f" ${sel("f", GFILTRE.fin)}>Foil</option><option value="n" ${sel("n", GFILTRE.fin)}>Normale</option><option value="d" ${sel("d", GFILTRE.fin)}>Doublons</option>`),
        actions: `<div class="vue segments" role="group" aria-label="Cartes affichées">${[["", "Toutes"], ["oui", "Obtenues"], ["non", "Manquantes"]].map(([v, t]) => `<button type="button" data-poss="${v}" aria-pressed="${GFILTRE.poss === v}">${t}</button>`).join("")}</div>`,
      })}</div>
      <div id="gGrille"></div>`;
    const valeurG = (c) => { const e = eu(c); return e.n * prixUnitaire(c, "n", "tendance") + e.f * prixUnitaire(c, "f", "tendance"); };
    const majNbFiltres = brancherFiltres(zone.querySelector(".zone-filtres"));
    function rendu() {
      majNbFiltres();
      const q = norm(GFILTRE.q);
      let l = base.filter((c) => {
        const e = eu(c);
        if (GFILTRE.poss && (GFILTRE.poss === "oui") !== e.n + e.f > 0) return false;
        if (q && !INDEX.get(c.id).includes(q)) return false;
        if (GFILTRE.dom.length && !GFILTRE.dom.some((d) => c.domaines_id.includes(d))) return false;
        if (GFILTRE.type && !c.type.includes(GFILTRE.type)) return false;
        if (GFILTRE.rar && c.rarete_id !== GFILTRE.rar) return false;
        if (GFILTRE.var && c.variante !== GFILTRE.var) return false;
        if (GFILTRE.fin === "f" && !e.f) return false;
        if (GFILTRE.fin === "n" && !e.n) return false;
        if (GFILTRE.fin === "d" && e.n + e.f < 2) return false;
        return true;
      });
      if (GFILTRE.tri === "prix") l = l.slice().sort((x, y) => (prixRef(y) || 0) - (prixRef(x) || 0));
      else if (GFILTRE.tri === "qte") l = l.slice().sort((x, y) => eu(y).n + eu(y).f - eu(x).n - eu(x).f);
      else if (GFILTRE.tri === "nom") l = l.slice().sort((x, y) => x.nom.localeCompare(y.nom));
      const total = l.reduce((t, c) => t + valeurG(c), 0), obtenues = l.filter((c) => GACHA.cartes[c.id]).length;
      zone.querySelector(".compteur").textContent = GFILTRE.poss === "non" ? `${l.length.toLocaleString("fr-FR")} cartes manquantes, environ ${eur(l.reduce((t, c) => t + (prixRef(c) || 0), 0))}` : `${obtenues.toLocaleString("fr-FR")} sur ${l.length.toLocaleString("fr-FR")} cartes, valeur ${eur(total)}`;
      const reste = l.length - montrees;
      document.getElementById("gGrille").innerHTML = l.length ? `<div class="grille">${l.slice(0, montrees).map((c) => {
        const e = eu(c), n = e.n + e.f;
        return `<div class="bloc-carte hors-rapide"><a class="vignette${c.orientation === "landscape" ? " paysage" : ""}${n ? "" : " manque"}" href="${lienCarte(c)}"><div class="img">${n ? `<span class="possede-badge">×${n}${e.f ? " · " + e.f + " foil" : ""}</span>` : ""}<img${tourne(c)} src="${esc(taille(c.image, 360))}" alt="${esc(c.nom)}${n ? "" : ", manquante"}" loading="lazy"></div>
          <div class="legende"><span class="num">${esc(String(c.numero).padStart(3, "0"))}</span><span class="nom">${esc(c.nom)}</span>${prixRef(c) !== null || prixOffre(c) !== null ? `<span class="prix-mini">${textePrix(c, prixRef(c))}</span>` : ""}</div></a></div>`;
      }).join("")}</div>${reste > 0 ? `<button type="button" class="plus" id="gPlus">Afficher plus (${reste.toLocaleString("fr-FR")} restantes)</button>` : ""}` : '<p class="vide">Aucune carte du classeur ne correspond à ces filtres.</p>';
      const plus = document.getElementById("gPlus");
      if (plus) plus.onclick = () => { montrees += PAGE; rendu(); };
    }
    const brancher = (id, cle, ev = "change") => { const x = document.getElementById(id); if (x) x.addEventListener(ev, (e) => { GFILTRE[cle] = e.target.value; rendu(); }); };
    brancher("gQ", "q", "input"); brancher("gType", "type"); brancher("gRar", "rar"); brancher("gVar", "var"); brancher("gFin", "fin"); brancher("gTri", "tri");
    zone.querySelectorAll("[data-poss]").forEach((b) => b.addEventListener("click", () => {
      GFILTRE.poss = b.dataset.poss;
      zone.querySelectorAll("[data-poss]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      rendu();
    }));
    zone.querySelectorAll("[data-gdom]").forEach((b) => b.addEventListener("click", () => {
      const d = b.dataset.gdom;
      GFILTRE.dom = GFILTRE.dom.includes(d) ? GFILTRE.dom.filter((x) => x !== d) : [...GFILTRE.dom, d];
      b.setAttribute("aria-pressed", GFILTRE.dom.includes(d)); rendu();
    }));
    rendu();
  }

  /* ---------- Sons de l'ouverture (synthétisés avec Web Audio, aucun fichier) ---------- */
  const SON = (() => {
    let ctx = null, maitre = null, bruit = null;
    let actif = localStorage.getItem("riftdex-son") !== "off";
    const pret = () => {
      if (!actif) return false;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        maitre = ctx.createDynamicsCompressor();
        const vol = ctx.createGain(); vol.gain.value = 0.7;
        maitre.connect(vol); vol.connect(ctx.destination);
        bruit = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = bruit.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === "suspended") ctx.resume();
      return true;
    };
    const env = (g, t, a, v, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); };
    // Bruit filtré : souffle, froissement, déchirure.
    function souffle({ duree = 0.6, de = 400, a = 2000, q = 1, vol = 0.3, type = "bandpass", attaque = 0.05, retard = 0 }) {
      const t = ctx.currentTime + retard;
      const src = ctx.createBufferSource(); src.buffer = bruit;
      const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(de, t); f.frequency.exponentialRampToValueAtTime(a, t + duree);
      const g = ctx.createGain(); env(g, t, attaque, vol, duree);
      src.connect(f); f.connect(g); g.connect(maitre);
      src.start(t, Math.random()); src.stop(t + attaque + duree + 0.05);
    }
    function note(freq, { duree = 1, vol = 0.12, type = "sine", retard = 0, attaque = 0.01, glisse = 0 }) {
      const t = ctx.currentTime + retard;
      const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
      if (glisse) o.frequency.exponentialRampToValueAtTime(freq * glisse, t + duree);
      const g = ctx.createGain(); env(g, t, attaque, vol, duree);
      o.connect(g); g.connect(maitre); o.start(t); o.stop(t + attaque + duree + 0.05);
    }
    const sons = {
      arrivee() { souffle({ duree: 1.2, de: 200, a: 2400, q: 0.8, vol: 0.35, attaque: 0.5 }); note(110, { duree: 1.4, vol: 0.1, glisse: 2, attaque: 0.4 }); },
      froissement() { for (let i = 0; i < 4; i++) souffle({ duree: 0.05 + Math.random() * 0.05, de: 3000, a: 5000, q: 2, vol: 0.08, attaque: 0.005, retard: i * 0.04 }); },
      // Montée douce avant l'ouverture : nappe qui enfle et souffle léger (sans bourdonnement).
      tension() {
        [220, 277.18, 329.63].forEach((f) => note(f, { duree: 0.8, vol: 0.05, attaque: 0.5, glisse: 1.5 }));
        souffle({ duree: 0.8, de: 300, a: 1600, q: 0.7, vol: 0.1, attaque: 0.5 });
      },
      dechirure() {
        for (let i = 0; i < 9; i++) souffle({ duree: 0.04 + Math.random() * 0.05, de: 1500 + Math.random() * 2500, a: 6000, q: 1.5, vol: 0.35, attaque: 0.003, retard: i * 0.025 + Math.random() * 0.01, type: "highpass" });
        souffle({ duree: 0.35, de: 800, a: 4000, q: 0.7, vol: 0.25, attaque: 0.01 });
      },
      lumiere(niveau) {
        const base = niveau === "signee" ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093] : niveau === "showcase" ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : niveau === "epique" ? [440, 554.37, 659.25, 880] : [392, 493.88, 587.33];
        base.forEach((f, i) => { note(f, { duree: 1.8, vol: 0.07, type: "triangle", retard: i * 0.09 }); note(f * 2, { duree: 1.2, vol: 0.025, retard: i * 0.09 + 0.02 }); });
        note(niveau === "signee" || niveau === "showcase" ? 65.4 : 73.4, { duree: niveau === "signee" ? 3 : 2, vol: 0.18, attaque: 0.05 });
        if (niveau === "signee") [2637, 3136, 3520, 4186].forEach((f, i) => note(f, { duree: 0.5, vol: 0.03, retard: 0.5 + i * 0.12 }));
        souffle({ duree: 1.6, de: 6000, a: 9000, q: 4, vol: niveau === "normal" ? 0.05 : 0.1, attaque: 0.2 });
      },
      // Avant une grosse carte : nappe chaude qui enfle et carillon qui monte en accélérant.
      presage(niveau) {
        const d = niveau === "signee" ? 1.9 : niveau === "showcase" ? 1.4 : 0.9;
        const nappe = niveau === "signee" ? [261.63, 329.63, 392, 493.88] : [293.66, 369.99, 440];
        nappe.forEach((f) => { note(f, { duree: d, vol: 0.045, attaque: d * 0.85 }); note(f * 2.003, { duree: d, vol: 0.015, attaque: d * 0.85 }); });
        const gamme = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3, 10 / 3, 4];
        const n = niveau === "signee" ? 11 : niveau === "showcase" ? 9 : 6;
        for (let i = 0; i < n; i++) {
          const k = i / n, retard = d * (1 - Math.pow(1 - k, 1.6)) * 0.95;
          note(587.33 * gamme[i], { duree: 0.6, vol: 0.025 + 0.02 * k, type: "triangle", retard, attaque: 0.005 });
        }
        souffle({ duree: d, de: 500, a: 2200, q: 0.7, vol: 0.07, attaque: d * 0.8 });
      },
      vedette(niveau) {
        const accord = niveau === "signee" ? [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5] : [293.66, 369.99, 440, 587.33, 739.99];
        accord.forEach((f, i) => { note(f, { duree: 2.6, vol: 0.06, type: "triangle", retard: i * 0.06, attaque: 0.02 }); note(f * 1.005, { duree: 2.6, vol: 0.03, type: "sine", retard: i * 0.06 }); });
        note(55, { duree: 2.5, vol: 0.2, attaque: 0.01 });
        souffle({ duree: 0.8, de: 300, a: 6000, q: 0.6, vol: 0.3, attaque: 0.01 });
        souffle({ duree: 2.5, de: 7000, a: 10000, q: 5, vol: 0.08, attaque: 0.3, retard: 0.2 });
      },
      sortie() { for (let i = 0; i < 7; i++) souffle({ duree: 0.12, de: 1200, a: 3500, q: 1.2, vol: 0.12, attaque: 0.01, retard: i * 0.055 }); },
      distribution(nb) { for (let i = 0; i < Math.min(nb, 24); i++) souffle({ duree: 0.06, de: 2500, a: 4000, q: 2, vol: 0.06, attaque: 0.004, retard: 0.05 + i * 0.045 }); },
      retourner(rang) {
        souffle({ duree: 0.12, de: 900, a: 3000, q: 1, vol: 0.12, attaque: 0.01 });
        if (rang >= 2) [783.99, 987.77, 1174.66].forEach((f, i) => note(f * (rang === 4 ? 1.33 : 1), { duree: 0.9, vol: 0.06, type: "triangle", retard: 0.08 + i * 0.07 }));
        if (rang === 4) note(98, { duree: 1.5, vol: 0.15, retard: 0.05 });
      },
    };
    return {
      jouer(nom, ...args) { try { if (pret()) sons[nom](...args); } catch (e) { /* son indisponible : on continue sans */ } },
      get actif() { return actif; },
      basculer() { actif = !actif; localStorage.setItem("riftdex-son", actif ? "on" : "off"); if (!actif && ctx) ctx.suspend(); return actif; },
    };
  })();
  const boutonSon = () => `<button type="button" class="bouton-son" data-son aria-pressed="${SON.actif}" title="${SON.actif ? "Couper le son" : "Activer le son"}">${SON.actif ? "Son activé" : "Son coupé"}</button>`;
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-son]");
    if (!b) return;
    const on = SON.basculer();
    document.querySelectorAll("[data-son]").forEach((x) => { x.setAttribute("aria-pressed", on); x.textContent = on ? "Son activé" : "Son coupé"; x.title = on ? "Couper le son" : "Activer le son"; });
  });

  /* ---------- Ouverture de booster en 3D ---------- */
  // Visuel officiel du booster recadré (photo produit sur fond blanc), sinon l'illustration du set.
  function visuelBooster(s, w) {
    const b = s.booster;
    if (!b) return `<img class="booster-img" src="${esc(taille(s.image, w))}" alt="" style="left:0;top:0;width:100%;height:100%;object-fit:cover">`;
    const [x0, y0, x1, y1] = b.cadre, lw = x1 - x0, lh = y1 - y0;
    return `<img class="booster-img" src="${esc(b.image)}" alt="" draggable="false" style="width:${(10000 / lw).toFixed(2)}%;height:${(10000 / lh).toFixed(2)}%;left:${(-100 * x0 / lw).toFixed(2)}%;top:${(-100 * y0 / lh).toFixed(2)}%">`;
  }
  // Ligne de déchirure en dents de scie, à 13 % du haut du booster.
  const DENTS = (() => {
    const p = [];
    for (let i = 0; i <= 24; i++) p.push(`${((i / 24) * 100).toFixed(2)}% ${i % 2 ? 11.6 : 13.6}%`);
    return p;
  })();
  const CLIP_HAUT = `polygon(0 0, 100% 0, ${DENTS.slice().reverse().join(", ")})`;
  const CLIP_BAS = `polygon(${DENTS.join(", ")}, 100% 100%, 0 100%)`;
  const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

  // Palier de rareté d'une carte tirée, puis du booster entier (la meilleure carte décide).
  const PALIERS = ["normal", "epique", "showcase", "signee"];
  const NOM_PALIER = { epique: "Épique", showcase: "Showcase", signee: "Showcase signée" };
  const palierCarte = (x) => x.c.variante === "signature" ? "signee" : (x.rang === 4 || x.c.rarete_id === "showcase") ? "showcase" : x.c.rarete_id === "epic" ? "epique" : "normal";

  function sceneBooster(s) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    const el = document.createElement("div");
    el.className = "scene-booster niveau-normal";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Ouverture du booster " + s.nom);
    const piece = (cls, clip) => `<span class="${cls}" style="clip-path:${clip}">${visuelBooster(s, 900)}<i class="reflet"></i><i class="holo"></i></span>`;
    el.innerHTML = `<div class="soleil"></div><div class="halo"></div>
      <div class="flash"></div>
      <div class="pack-sol"><div class="ombre"></div>
        <div class="pack3d"><div class="pack-flotte"><button type="button" class="pack-incl" aria-label="Déchirer le booster">
          <span class="aura"></span>
          <span class="rayon"></span>
          <span class="cartes-sortantes">${Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</span>
          ${piece("pack-bas", CLIP_BAS)}${piece("pack-haut", CLIP_HAUT)}
          <span class="pack-dos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 16 16 30 3 16Z" fill="none" stroke="#d9b46a" stroke-width="1.2"/><path d="M16 8 23 16 16 24 9 16Z" fill="#8a7bff"/></svg></span>
          <span class="etincelles">${Array.from({ length: 40 }, () => {
            const a = Math.random() * Math.PI - Math.PI, d = 120 + Math.random() * 260;
            return `<i style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--t:${(500 + Math.random() * 700).toFixed(0)}ms;--z:${(Math.random() * 1.4 + .4).toFixed(2)}"></i>`;
          }).join("")}</span>
        </button></div></div></div>
      <p class="consigne">Cliquez sur le booster pour le déchirer</p>
      <div class="commandes-scene">${boutonSon()}<button type="button" class="passer">Passer l'animation</button></div>`;
    document.body.appendChild(el);
    document.body.classList.add("scene-ouverte");
    const pack = el.querySelector(".pack3d"), incl = el.querySelector(".pack-incl");
    const haut = el.querySelector(".pack-haut");

    return new Promise((fini) => {
      let etape = "entree", termine = false;
      const fermer = () => {
        if (termine) return; termine = true;
        el.classList.add("sortie");
        document.removeEventListener("keydown", clavier);
        retirerScene(el);
        fini();
      };
      const clavier = (e) => { if (e.key === "Escape") fermer(); };
      document.addEventListener("keydown", clavier);
      el.querySelector(".passer").addEventListener("click", fermer);

      // 1. Le booster arrive de la faille en tournoyant.
      SON.jouer("arrivee");
      pack.animate([
        { transform: "translate3d(0, 70vh, -900px) rotateY(-720deg) rotateX(40deg) rotateZ(-25deg)", opacity: 0 },
        { opacity: 1, offset: .25 },
        { transform: "translate3d(0, -4vh, 120px) rotateY(-30deg) rotateX(-8deg) rotateZ(3deg)", offset: .8 },
        { transform: "translate3d(0, 0, 0) rotateY(0) rotateX(0) rotateZ(0)", opacity: 1 },
      ], { duration: 1500, easing: "cubic-bezier(.2,.75,.25,1)", fill: "both" }).finished.then(() => {
        etape = "attente"; el.classList.add("pret"); incl.focus({ preventScroll: true });
        let dernier = 0;
        incl.addEventListener("pointerenter", () => { if (etape === "attente" && Date.now() - dernier > 600) { dernier = Date.now(); SON.jouer("froissement"); } });
      });

      // 2. Le booster suit la souris, avec un reflet métallisé.
      el.addEventListener("pointermove", (e) => {
        if (etape !== "attente") return;
        const r = incl.getBoundingClientRect();
        const ry = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width * 1.5)));
        const rx = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height * 1.2)));
        incl.style.setProperty("--ry", ry.toFixed(3));
        incl.style.setProperty("--rx", rx.toFixed(3));
      });

      // 3. Déchirure, rayon de lumière, cartes qui sortent, puis la table de tirage prend le relais.
      incl.addEventListener("click", async () => {
        if (etape !== "attente") return;
        etape = "ouverture";
        el.classList.remove("pret");
        incl.style.setProperty("--rx", 0); incl.style.setProperty("--ry", 0);
        el.classList.add("tension");
        SON.jouer("tension");
        await attendre(650);
        el.classList.add("dechire");
        SON.jouer("dechirure");
        setTimeout(() => SON.jouer("lumiere", "normal"), 120);
        haut.animate([
          { transform: "translate3d(0,0,0) rotateZ(0) rotateX(0)", opacity: 1 },
          { transform: "translate3d(46%, -150%, 140px) rotateZ(28deg) rotateX(50deg)", opacity: 1, offset: .55 },
          { transform: "translate3d(120%, -40%, 60px) rotateZ(70deg) rotateX(160deg)", opacity: 0 },
        ], { duration: 1100, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" });
        await attendre(900);
        el.classList.add("cartes-dehors");
        SON.jouer("sortie");
        await attendre(1100);
        el.classList.add("chute");
        await attendre(650);
        fermer();
      });
    });
  }

  // Recto/verso d'une carte tirée (partagé par la révélation et la table).
  // Dos officiels des cartes (fournis par Julien) : noir pour légendes et champs de bataille, blanc pour les runes, bleu pour les autres.
  // Servis par le site en ligne : la copie locale ne garde aucune image.
  const DOS_BASE = location.protocol.startsWith("http") ? "assets/dos/" : "https://riftdex.github.io/riftdex/assets/dos/";
  const dosCarte = (c) => DOS_BASE + (c.type.includes("Rune") ? "rune" : c.type.includes("Légende") || c.type.includes("Champ de bataille") ? "legende" : "classique") + ".webp";
  window.RIFTDEX_DOS = DOS_BASE + "classique.webp";
  const carteTiree = (x, i, cls) => `<button type="button" class="carte-tiree ${cls || ""} t-${palierCarte(x)} rang-${x.rang}${x.foil ? " foil" : ""}${x.c.orientation === "landscape" ? " paysage" : ""}" data-i="${i}" style="--i:${Math.min(i, 40)}" aria-label="Carte face cachée ${i + 1}">
        <span class="face dos"><img src="${esc(dosCarte(x.c))}" alt="" draggable="false"></span>
        <span class="face recto"><img${tourne(x.c)} src="${esc(taille(x.c.image, 400))}" alt="${esc(x.c.nom)}"${i >= 140 ? ' loading="lazy"' : ""}>${x.nouvelle ? '<em class="nouveau">Nouveau</em>' : ""}${x.foil ? '<em class="tag-foil">Foil</em>' : ""}</span>
        <span class="legende-tirage">${esc(x.c.nom)}<b>${textePrix(x.c, prixTirage(x))}</b></span></button>`;

  // Cartes d'un tirage ; avec plusieurs boosters, une rangée numérotée par booster.
  function grilleTirage(ordre, nb, cls) {
    if (nb === 1) return ordre.map((x, i) => carteTiree(x, i, cls)).join("");
    const rangees = [];
    ordre.forEach((x, i) => { (rangees[x.booster] = rangees[x.booster] || []).push(carteTiree(x, i, cls)); });
    return rangees.map((r, k) => `<div class="rangee-booster"><span class="num-booster" aria-label="Booster ${k + 1}">${k + 1}</span><div class="cartes-rangee">${r.join("")}</div></div>`).join("");
  }

  // Plusieurs boosters : ils arrivent côte à côte, un seul geste de déchirure les ouvre tous.
  function sceneMulti(s, nb) {
    const el = document.createElement("div");
    el.className = "scene-booster mode-multi niveau-normal" + (nb > 10 ? " boite" : "");
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `Ouverture de ${nb} boosters ${s.nom}`);
    const piece = (cls, clip) => `<span class="${cls}" style="clip-path:${clip};-webkit-clip-path:${clip}">${visuelBooster(s, 400)}<i class="reflet"></i></span>`;
    el.innerHTML = `<div class="soleil"></div><div class="flash"></div>
      <span class="pack-nb-3d">${nb === 24 ? "Boîte de 24" : nb + " boosters"}</span>
      <div class="rangee" style="--n:${nb}">${Array.from({ length: nb }, (_, i) => `<div class="mini-pack" style="--i:${i}"><div class="mini-flotte">
        ${piece("pack-bas", CLIP_BAS)}${piece("pack-haut", CLIP_HAUT)}<i class="coupe"></i></div></div>`).join("")}</div>
      <p class="consigne">Glissez le long du haut d’un seul booster pour les ouvrir tous</p>
      <div class="commandes-scene">${boutonSon()}<button type="button" class="passer">Passer l'animation</button></div>`;
    document.body.appendChild(el);
    document.body.classList.add("scene-ouverte");
    SON.jouer("arrivee");
    const packs = [...el.querySelectorAll(".mini-pack")];
    let rangee3d = null;
    return new Promise((fini) => {
      let fait = false, geste = null;
      const finir = () => {
        if (rangee3d) rangee3d.fermer(true);
        document.removeEventListener("keydown", clavier);
        el.querySelector(".rangee").remove(); el.querySelector(".consigne").remove(); el.querySelector(".passer").remove(); el.querySelector(".pack-nb-3d").remove();
        fini(el);
      };
      const toutOuvrir = async (depart, sens) => {
        if (fait) return; fait = true;
        el.classList.remove("pret"); el.classList.add("ouverture");
        // La déchirure part du booster choisi et se propage à ses voisins.
        const pas = nb > 10 ? 45 : 90;
        packs.forEach((p, i) => {
          const d = Math.abs(i - depart);
          setTimeout(() => { p.style.setProperty("--sens", sens); p.classList.add("ouvert"); if (rangee3d) rangee3d.ouvrir(i, sens); if (d % 3 === 0) SON.jouer("dechirure"); }, d * pas);
        });
        const duree = (Math.max(depart, nb - 1 - depart)) * pas;
        setTimeout(() => { el.classList.add("dechire"); SON.jouer("lumiere", "normal"); }, duree + 250);
        await attendre(duree + 1300);
        if (fait !== "fini") { fait = "fini"; finir(); }
      };
      const clavier = (e) => {
        if ((e.key === "Enter" || e.key === " ") && el.classList.contains("pret")) { e.preventDefault(); toutOuvrir(0, 1); }
        if (e.key === "Escape") el.querySelector(".passer")?.click();
      };
      document.addEventListener("keydown", clavier);
      el.querySelector(".passer").addEventListener("click", () => { if (fait === "fini") return; fait = "fini"; finir(); });
      const arrivee = () => setTimeout(() => { if (!fait) el.classList.add("pret"); }, 500 + nb * (nb > 10 ? 35 : 70));
      // Sachets en vraie 3D. S'ils ne sont pas prêts vite (moteur ou image absents), les sachets simples prennent la place.
      if (window.Booster3D && Booster3D.supporte() && s.booster) {
        let tropTard = false;
        el.classList.add("attend-3d");
        const simple = () => { rangee3d = null; el.classList.remove("attend-3d", "en-3d"); };
        Promise.race([
          Booster3D.rangee({ conteneur: el, places: packs, image: s.booster.image, cadre: s.booster.cadre, repli: () => { el.classList.add("deja-la"); simple(); }, annule: () => tropTard || !!fait }),
          attendre(3000),
        ]).catch(() => null).then((r) => {
          if (fait) { if (r) r.fermer(); return; }
          if (r) { rangee3d = r; el.classList.add("en-3d"); r.lancer(); } else { tropTard = true; simple(); }
          arrivee();
        });
      } else arrivee();
      packs.forEach((p, i) => {
        const coupe = p.querySelector(".coupe");
        p.addEventListener("pointerdown", (e) => {
          if (fait || el.classList.contains("attend-3d") && !rangee3d) return;
          const r = p.getBoundingClientRect();
          geste = { p, i, x0: e.clientX, l: r.width, max: 0, min: 0 };
          p.setPointerCapture?.(e.pointerId);
          p.classList.add("vise");
          e.preventDefault();
        });
        p.addEventListener("pointermove", (e) => {
          if (!geste || geste.p !== p || fait) return;
          const dx = e.clientX - geste.x0;
          geste.max = Math.max(geste.max, dx); geste.min = Math.min(geste.min, dx);
          const prog = Math.max(geste.max, -geste.min) / geste.l;
          const sens = geste.max >= -geste.min ? 1 : -1;
          coupe.style.setProperty("--prog", Math.min(prog / 0.5, 1).toFixed(3));
          coupe.classList.toggle("inverse", sens < 0);
          if (rangee3d) rangee3d.tirer(i, prog / 0.5, sens);
          if (prog >= 0.5) { geste = null; toutOuvrir(i, sens); }
        });
        const lacher = () => {
          if (!geste || geste.p !== p) return;
          geste = null; p.classList.remove("vise"); if (rangee3d) rangee3d.lacher(i); coupe.style.setProperty("--prog", 0);
          if (!fait) { const c = el.querySelector(".consigne"); if (c) { c.classList.remove("rappel"); void c.offsetWidth; c.classList.add("rappel"); } }
        };
        p.addEventListener("pointerup", lacher);
        p.addEventListener("pointercancel", lacher);
      });
    });
  }

  // Ouverture complète : booster 3D (ou version CSS), puis révélation des cartes dans la même scène.
  // La scène reste la même quel que soit le contenu : aucune lueur ni phrase n'annonce une grosse carte.
  // Renvoie "encore" si l'on demande un autre booster, false quand les animations sont coupées.
  async function ouvrirAnime(s, nb, ordre) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (nb > 1) return revelation(await sceneMulti(s, nb), ordre, nb);
    const nouvelleScene = (cls, html) => {
      const el = document.createElement("div");
      el.className = "scene-booster niveau-normal" + cls;
      el.innerHTML = html;
      document.body.appendChild(el);
      document.body.classList.add("scene-ouverte");
      return el;
    };
    if (!(window.Booster3D && Booster3D.supporte() && s.booster)) {
      await sceneBooster(s);
      return revelation(nouvelleScene("", `<div class="soleil"></div><div class="commandes-scene">${boutonSon()}</div>`), ordre, nb);
    }
    const el = nouvelleScene(" mode-3d", `<div class="scene-3d"></div><div class="flash"></div>
      <p class="consigne">Déchirez le haut du booster : glissez de gauche à droite ou de droite à gauche</p>
      <div class="commandes-scene">${boutonSon()}<button type="button" class="passer">Passer l'animation</button></div>`);
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Ouverture du booster " + s.nom);
    let clic = null, abandon = false;
    const controle = {};
    const passer = el.querySelector(".passer");
    let surAbandon = null;
    const abandonne = new Promise((ok) => { surAbandon = ok; });
    passer.addEventListener("click", (e) => { e.stopPropagation(); abandon = true; controle.abandon = true; if (controle.arreter) controle.arreter(); surAbandon(null); });
    // Le clic seul n'ouvre plus : il faut glisser le long de la ligne de déchirure. Le clavier garde un raccourci.
    const declencher = () => { if (clic) { const f = clic; clic = null; el.classList.remove("pret"); f(); } };
    const clavier = (e) => { if ((e.key === "Enter" || e.key === " ") && clic) { e.preventDefault(); declencher(); } if (e.key === "Escape") passer.click(); };
    document.addEventListener("keydown", clavier);
    let scene3d = null;
    try {
      scene3d = await Promise.race([abandonne, Booster3D.ouvrir({
        conteneur: el.querySelector(".scene-3d"), image: s.booster.image, cadre: s.booster.cadre, niveau: "normal", controle,
        son: (n, a) => SON.jouer(n, a),
        pret: () => el.classList.add("pret"),
        attendreClic: (ok) => { clic = ok; if (!ok) el.classList.remove("pret"); },
        horsLigne: () => { const c = el.querySelector(".consigne"); if (c) { c.classList.remove("rappel"); void c.offsetWidth; c.classList.add("rappel"); } },
        progres: (p) => el.style.setProperty("--progres", p.toFixed(3)),
        dechirure: () => el.classList.add("dechire"),
      })]);
    } catch (e) { /* WebGL indisponible : on passe directement à la révélation */ }
    document.removeEventListener("keydown", clavier);
    passer.remove(); el.querySelector(".consigne").remove();
    const fin = revelation(el, ordre, nb);
    if (scene3d && !abandon) scene3d.fermer();
    return fin;
  }

  // Ferme une scène en fondu ; la page ne redevient défilable que si aucune autre scène n'a pris la suite.
  function retirerScene(el) {
    setTimeout(() => { el.remove(); if (!document.querySelector(".scene-booster")) document.body.classList.remove("scene-ouverte"); }, 450);
  }
  // Les n cartes les plus marquantes d'un tirage : d'abord le palier, puis le prix.
  const plusBelles = (l, n) => l.slice().sort((a, b) => PALIERS.indexOf(palierCarte(b)) - PALIERS.indexOf(palierCarte(a)) || prixTirage(b) - prixTirage(a)).slice(0, n);

  // Révélation dans la scène : manuelle (clic ou espace) ou automatique, avec suspense pour les grandes cartes.
  function revelation(el, ordre, nb) {
    const boite = nb > 10, rangees = nb > 1;
    return new Promise((fini) => {
      let mode = localStorage.getItem("riftdex-revelation") || "auto";
      const st = document.createElement("div");
      st.className = "revelation" + (rangees ? " multiple" : "");
      st.innerHTML = `<div class="rev-entete"><h2>${nb === 1 ? "Votre booster" : boite ? "Votre boîte de 24" : nb + " boosters"}</h2><p>Valeur révélée : <b id="revValeur"></b> · <span id="revCompte"></span></p></div>
        <div class="rev-table${ordre.some((x) => x.c.orientation === "landscape") ? " avec-paysage" : ""}">${grilleTirage(ordre, nb, "distribuee")}</div>
        <div class="rev-commandes">
          <span class="rev-aide">${matchMedia("(hover: none)").matches ? "Touchez une carte pour la retourner" : "Cliquez sur une carte ou appuyez sur Espace"}</span>
          <button type="button" class="bouton-second" id="revTout">Tout révéler</button>
          ${boite ? '<button type="button" class="bouton-second" id="revBoite" hidden>Voir les meilleures cartes</button>' : ""}
          <button type="button" class="bouton-second" id="revFin">Terminer</button>
          <button type="button" class="bouton-principal" id="revEncore" hidden>${nb === 1 ? "Ouvrir un autre booster" : boite ? "Ouvrir une autre boîte" : `Ouvrir ${nb} autres`}</button>
        </div>`;
      const choixMode = document.createElement("div");
      choixMode.className = "vue"; choixMode.setAttribute("role", "group"); choixMode.setAttribute("aria-label", "Mode de révélation");
      choixMode.innerHTML = `<button type="button" data-mode="manuel" aria-pressed="${mode === "manuel"}">Manuel</button><button type="button" data-mode="auto" aria-pressed="${mode === "auto"}">Automatique</button>`;
      el.querySelector(".commandes-scene").prepend(choixMode);
      el.appendChild(st);
      requestAnimationFrame(() => el.classList.add("en-revelation"));
      SON.jouer("distribution", ordre.length);
      const cartes = [...st.querySelectorAll(".carte-tiree")];
      let valeur = 0, revelees = 0, enCours = false, ferme = false, minuteur = null;
      const majCompteur = () => {
        st.querySelector("#revValeur").textContent = eur(valeur);
        st.querySelector("#revCompte").textContent = `${revelees} / ${ordre.length}`;
        if (revelees < ordre.length) return;
        // Tout est retourné : place à la suite.
        choixMode.hidden = st.querySelector("#revTout").hidden = true;
        st.querySelector("#revEncore").hidden = false;
        if (boite) st.querySelector("#revBoite").hidden = false;
        st.querySelector(".rev-aide").textContent = matchMedia("(hover: none)").matches ? "Touchez une carte pour l'agrandir" : "Cliquez sur une carte pour l'afficher en grand";
      };
      majCompteur();
      // Suspense : une grande carte tremble et s'illumine avant de se retourner.
      const SUSPENSE = { normal: 0, epique: 650, showcase: 1300, signee: 1900 };
      async function retourner(b, rapide) {
        if (b.classList.contains("retournee") || b.classList.contains("suspense")) return;
        const x = ordre[+b.dataset.i], p = palierCarte(x);
        if (SUSPENSE[p] && !rapide) {
          b.classList.add("suspense");
          SON.jouer("presage", p === "epique" ? "showcase" : p);
          await attendre(SUSPENSE[p]);
          b.classList.remove("suspense");
          if (b.classList.contains("retournee")) return; // « Tout révéler » l'a retournée entre-temps
        }
        b.classList.add("retournee");
        // La page suit la carte (ou la rangée) en cours de révélation.
        if (mode === "auto") (b.closest(".rangee-booster") || b).scrollIntoView({ block: "nearest", behavior: "smooth" });
        b.setAttribute("aria-label", `${x.c.nom}${x.foil ? " foil" : ""}, ${textePrix(x.c, prixTirage(x))}`);
        if (!rapide || x.rang >= 2) SON.jouer("retourner", x.rang);
        valeur += prixTirage(x); revelees++; majCompteur();
        if (p === "showcase" || p === "signee") { await attendre(450); vedette(x); await new Promise((ok) => { const t = setInterval(() => { if (!vedetteOuverte && !fileVedettes.length) { clearInterval(t); ok(); } }, 150); }); }
      }
      const suivante = () => cartes.find((b) => !b.classList.contains("retournee") && !b.classList.contains("suspense"));
      async function auto() {
        if (enCours || ferme) return; enCours = true;
        await attendre(rangees ? 500 : 900);
        while (mode === "auto" && !ferme) {
          const b = suivante(); if (!b) break;
          const p = palierCarte(ordre[+b.dataset.i]);
          await retourner(b, rangees && p === "normal");
          await attendre(rangees ? (p === "normal" ? 70 : 400) : (p === "normal" ? 420 : 900));
        }
        enCours = false;
      }
      const visibles = () => cartes.filter((k) => k.classList.contains("retournee")).map((k) => ordre[+k.dataset.i]);
      cartes.forEach((b) => b.addEventListener("click", () => { if (b.classList.contains("retournee")) { const l = visibles(); loupe(l, l.indexOf(ordre[+b.dataset.i])); return; } retourner(b); }));
      const clavier = (e) => {
        if (vedetteOuverte || loupeOuverte) return;
        if (e.key === " " && mode === "manuel") { e.preventDefault(); const b = suivante(); if (b) retourner(b); }
        if (e.key === "Escape") terminer("fin");
      };
      document.addEventListener("keydown", clavier);
      choixMode.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
        mode = b.dataset.mode; localStorage.setItem("riftdex-revelation", mode);
        choixMode.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.mode === mode));
        if (mode === "auto") auto();
      }));
      st.querySelector("#revTout").addEventListener("click", () => {
        cartes.filter((b) => !b.classList.contains("retournee")).forEach((b, i) => setTimeout(() => { b.classList.remove("suspense"); retourner(b, true); }, i * (rangees ? 15 : 60)));
      });
      if (boite) st.querySelector("#revBoite").addEventListener("click", () => loupe(plusBelles(ordre, 14), 0));
      function terminer(suite) {
        if (ferme) return; ferme = true; clearTimeout(minuteur);
        document.removeEventListener("keydown", clavier);
        el.classList.add("sortie");
        retirerScene(el);
        fini(suite);
      }
      st.querySelector("#revFin").addEventListener("click", () => terminer("fin"));
      st.querySelector("#revEncore").addEventListener("click", () => terminer("encore"));
      if (mode === "auto") auto();
    });
  }

  // Grand moment plein écran pour une Showcase ou une Showcase signée.
  // Plusieurs grandes cartes dans un tirage : elles passent l'une après l'autre.
  let vedetteOuverte = null;
  const fileVedettes = [];
  function vedette(x) {
    if (vedetteOuverte) { fileVedettes.push(x); return; }
    const p = palierCarte(x);
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div");
    el.className = "vedette niveau-" + p;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", `${NOM_PALIER[p]} : ${x.c.nom}`);
    el.innerHTML = `<div class="soleil"></div>
      ${p === "signee" ? `<div class="paillettes">${Array.from({ length: 70 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;--d:${(2.5 + Math.random() * 3).toFixed(2)}s;--r:${(Math.random() * 2).toFixed(2)}s;--h:${Math.floor(Math.random() * 360)}"></i>`).join("")}</div>` : ""}
      <div class="vedette-contenu">
        <p class="vedette-palier">${NOM_PALIER[p]}</p>
        <div class="vedette-carte${x.c.orientation === "landscape" ? " paysage" : ""}"><img${tourne(x.c)} src="${esc(taille(x.c.image, 700))}" alt="${esc(x.c.nom)}"><i class="holo"></i><i class="reflet"></i></div>
        <h2>${esc(x.c.nom)}</h2>
        <p class="vedette-prix">${textePrix(x.c, prixTirage(x))}${x.foil ? " · foil" : ""}</p>
        <button type="button" class="bouton-principal">Continuer</button>
      </div>`;
    document.body.appendChild(el);
    vedetteOuverte = el;
    SON.jouer("vedette", p);
    const carte = el.querySelector(".vedette-carte");
    if (!reduit) el.addEventListener("pointermove", (e) => {
      const ry = (e.clientX / innerWidth - 0.5) * 2, rx = (e.clientY / innerHeight - 0.5) * 2;
      carte.style.setProperty("--ry", ry.toFixed(3)); carte.style.setProperty("--rx", rx.toFixed(3));
    });
    let ferme = false;
    const fermer = () => {
      if (ferme) return; ferme = true;
      el.classList.add("sortie"); document.removeEventListener("keydown", clavier);
      setTimeout(() => { el.remove(); vedetteOuverte = null; if (fileVedettes.length) vedette(fileVedettes.shift()); }, 400);
    };
    const clavier = (e) => { if (e.key === "Escape" || e.key === "Enter") fermer(); };
    document.addEventListener("keydown", clavier);
    el.addEventListener("click", fermer);
    el.querySelector("button").focus({ preventScroll: true });
  }

  // Carte tirée affichée en grand, avec les flèches pour passer aux autres cartes du tirage.
  let loupeOuverte = null;
  function loupe(liste, i) {
    if (loupeOuverte || i < 0 || !liste[i]) return;
    const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const el = document.createElement("div");
    el.className = "loupe";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    document.body.appendChild(el);
    loupeOuverte = el;
    const montrer = () => {
      const x = liste[i], c = x.c;
      el.setAttribute("aria-label", c.nom);
      el.innerHTML = `<div class="loupe-contenu">
          <div class="loupe-carte${c.orientation === "landscape" ? " paysage" : ""}${x.foil ? " foil" : ""}"><img${tourne(c)} src="${esc(taille(c.image, 900))}" alt="${esc(c.nom)}">${x.foil ? '<i class="holo"></i>' : ""}<i class="reflet"></i></div>
          <div class="loupe-infos"><h2>${esc(c.nom)}</h2>
            <p>${esc(c.rarete || "")}${x.foil ? " · foil" : ""} · <b>${textePrix(x.c, prixTirage(x))}</b>${liste.length > 1 ? ` · ${i + 1} / ${liste.length}` : ""}</p>
            <p class="loupe-actions"><a class="bouton-second" href="${lienCarte(c)}" data-fiche>Voir la fiche</a><button type="button" class="bouton-principal" data-fermer>Fermer</button></p></div>
        </div>
        ${liste.length > 1 ? `<button type="button" class="loupe-nav prec" data-nav="-1" aria-label="Carte précédente">‹</button><button type="button" class="loupe-nav suiv" data-nav="1" aria-label="Carte suivante">›</button>` : ""}`;
      el.querySelector("[data-fermer]").focus({ preventScroll: true });
    };
    const aller = (d) => { i = (i + d + liste.length) % liste.length; montrer(); };
    let ferme = false;
    const fermer = () => {
      if (ferme) return; ferme = true;
      document.removeEventListener("keydown", clavier, true);
      el.classList.add("sortie");
      setTimeout(() => { el.remove(); loupeOuverte = null; }, 250);
    };
    const clavier = (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); fermer(); }
      else if (e.key === "ArrowLeft" && liste.length > 1) { e.preventDefault(); e.stopPropagation(); aller(-1); }
      else if (e.key === "ArrowRight" && liste.length > 1) { e.preventDefault(); e.stopPropagation(); aller(1); }
      else if (e.key === " ") { e.preventDefault(); e.stopPropagation(); }
    };
    document.addEventListener("keydown", clavier, true);
    el.addEventListener("click", (e) => {
      const n = e.target.closest("[data-nav]");
      if (n) { aller(+n.dataset.nav); return; }
      if (e.target.closest("[data-fiche]")) {
        // Quitter la scène d'ouverture (comme « Terminer ») pour aller sur la fiche.
        fermer();
        const fin = document.getElementById("revFin");
        if (fin) fin.click();
        return;
      }
      if (e.target.closest("[data-fermer]") || !e.target.closest(".loupe-carte, .loupe-infos")) fermer();
    });
    if (!reduit) el.addEventListener("pointermove", (e) => {
      const k = el.querySelector(".loupe-carte"); if (!k) return;
      k.style.setProperty("--ry", ((e.clientX / innerWidth - 0.5) * 2).toFixed(3));
      k.style.setProperty("--rx", ((e.clientY / innerHeight - 0.5) * 2).toFixed(3));
    });
    let doigtX = null;
    el.addEventListener("touchstart", (e) => { doigtX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    el.addEventListener("touchend", (e) => { if (doigtX == null || liste.length < 2) return; const dx = e.changedTouches[0].clientX - doigtX; if (Math.abs(dx) > 60) aller(dx < 0 ? 1 : -1); doigtX = null; }, { passive: true });
    montrer();
  }

  let ouvertureEnCours = false;
  async function ouvrir(sid, nb) {
    if (ouvertureEnCours) return;
    ouvertureEnCours = true;
    let suite;
    try {
      do {
        const tirages = [];
        // Booster par booster, chacun dans l'ordre d'un vrai paquet (une rangée par booster à l'écran).
        for (let i = 0; i < nb; i++) { const b = booster(sid); enregistrerTirage(sid, b); b.forEach((x) => { x.booster = i; }); tirages.push(...b); }
        const total = tirages.reduce((t, x) => t + prixTirage(x), 0);
        GACHA.histo.unshift({ t: Date.now(), s: sid, nb, v: Math.round(total * 100) / 100, c: plusBelles(tirages, 14).map((x) => x.c.id + (x.foil ? "*" : "")) });
        GACHA.histo.length = Math.min(GACHA.histo.length, 40);
        sauverGacha();
        suite = await ouvrirAnime(SETS.get(sid), nb, tirages);
        if (suite === false) afficherTirage(tirages, nb, total);
      } while (suite === "encore");
    } finally { ouvertureEnCours = false; }
    if (suite !== false && document.getElementById("mesTirages")) majVault();
  }

  // Animations coupées : les cartes se retournent directement dans la page.
  function afficherTirage(ordre, nb, total) {
    const zone = document.getElementById("tirage");
    if (!zone) return;
    zone.innerHTML = `<div class="tirage-entete"><h2>${nb === 1 ? "Votre booster" : nb + " boosters"}</h2>
        <p>Valeur du tirage : <b>${eur(total)}</b>. Cliquez sur une carte pour la retourner.</p>
        <button type="button" class="bouton-second" id="toutReveler">Tout révéler</button></div>
      <div class="table-tirage${nb > 1 ? " par-booster" : ""}">${grilleTirage(ordre, nb, "distribuee")}</div>`;
    const cartes = [...zone.querySelectorAll(".carte-tiree")];
    SON.jouer("distribution", cartes.length);
    const retourner = (b, discret) => {
      if (b.classList.contains("retournee")) { const l = cartes.filter((k) => k.classList.contains("retournee")).map((k) => ordre[+k.dataset.i]); loupe(l, l.indexOf(ordre[+b.dataset.i])); return; }
      b.classList.add("retournee");
      const x = ordre[+b.dataset.i];
      const palier = palierCarte(x);
      if (!discret || x.rang >= 2) SON.jouer("retourner", x.rang);
      if (palier === "showcase" || palier === "signee") setTimeout(() => vedette(x), 450);
      b.setAttribute("aria-label", `${x.c.nom}${x.foil ? " foil" : ""}, ${textePrix(x.c, prixTirage(x))}`);
      if (cartes.every((k) => k.classList.contains("retournee"))) majVault();
    };
    cartes.forEach((b) => b.addEventListener("click", () => retourner(b)));
    document.getElementById("toutReveler").addEventListener("click", () => {
      const reste = cartes.filter((b) => !b.classList.contains("retournee"));
      const pas = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Math.max(25, 1400 / reste.length);
      reste.forEach((b, i) => setTimeout(() => retourner(b, reste.length > 14 && i % 3 !== 0), i * pas));
    });
    zone.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ---------- Page « Ma collection » ---------- */
  function serieValeur(ids) {
    // Valeur des cartes possédées aujourd'hui, recalculée avec les prix de chaque date.
    const pts = [];
    const H = window.RIFTBOUND_HISTO;
    const jour = (d) => new Date(d + "T12:00:00");
    const ref = jour((D.prix_du || D.genere_le).slice(0, 10));
    const estime = (decalage, cle) => {
      let v = 0;
      for (const id of ids) {
        const c = PAR_ID.get(id), e = COL.cartes[id], p = c && c.prix;
        if (!p || !e) continue;
        const n = p[cle] ?? p.tendance, f = p[cle + "_foil"] ?? p.tendance_foil;
        v += e.n * (n ?? f ?? 0) + e.f * (f ?? n ?? 0);
      }
      const d = new Date(ref); d.setDate(d.getDate() - decalage);
      return { date: d, valeur: v, estime: true };
    };
    const premiere = H && H.dates.length ? jour(H.dates[0]) : ref;
    for (const [dec, cle] of [[30, "moyenne_30j"], [7, "moyenne_7j"], [1, "moyenne_1j"]]) {
      const pt = estime(dec, cle);
      if (pt.date < premiere) pts.push(pt);
    }
    if (H) {
      H.dates.forEach((d, i) => {
        let v = 0;
        for (const id of ids) {
          const e = COL.cartes[id], s = H.prix[id], q = s && s[i];
          if (!e || !q) continue;
          v += e.n * (q[0] ?? q[1] ?? 0) + e.f * (q[1] ?? q[0] ?? 0);
        }
        pts.push({ date: jour(d), valeur: v, estime: false });
      });
    }
    if (!pts.some((p) => !p.estime)) pts.push({ date: ref, valeur: totaux(ids).tendance, estime: false });
    return pts.sort((a, b) => a.date - b.date);
  }

  function graphique(pts, libelle, zoom) {
    const L = 760, Hh = 240, g = 64, d = 16, h = 16, b = 34;
    const xs = pts.map((p) => +p.date), ys = pts.map((p) => p.valeur);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
    let y0 = 0, y1 = Math.max(...ys, zoom ? 0.01 : 1);
    if (zoom) {
      // Prix d'une carte : l'axe suit les valeurs (sans partir de 0) pour que les variations se voient.
      let lo = Math.min(...ys), hi = y1;
      if (hi - lo < hi * 0.2) { const m = (hi + lo) / 2; lo = m * 0.9; hi = m * 1.1; }
      const pad = (hi - lo) * 0.1, brut = (hi - lo + 2 * pad) / 4;
      const e = Math.pow(10, Math.floor(Math.log10(brut))), pasZ = [1, 2, 2.5, 5, 10].map((k) => k * e).find((k) => k >= brut);
      y0 = Math.max(0, Math.floor((lo - pad) / pasZ) * pasZ);
      y1 = y0 + 4 * pasZ;
      while (y1 < hi) y1 += pasZ;
    } else {
      const pas = Math.pow(10, Math.floor(Math.log10(y1))) * (y1 / Math.pow(10, Math.floor(Math.log10(y1))) > 5 ? 2 : 1);
      y1 = Math.ceil(y1 / pas) * pas;
    }
    const X = (v) => g + (x1 === x0 ? (L - g - d) / 2 : ((v - x0) / (x1 - x0)) * (L - g - d));
    const Y = (v) => h + (1 - (v - y0) / (y1 - y0)) * (Hh - h - b);
    const fmtD = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const grille = [0, .25, .5, .75, 1].map((k) => y0 + (y1 - y0) * k).map((v) => `<line x1="${g}" x2="${L - d}" y1="${Y(v)}" y2="${Y(v)}" class="g-grille"/><text x="${g - 8}" y="${Y(v) + 4}" class="g-axe" text-anchor="end">${EUR.format(v).replace(/,00/, "")}</text>`).join("");
    const chemin = pts.map((p, i) => `${i ? "L" : "M"}${X(+p.date).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join("");
    const reel = pts.findIndex((p) => !p.estime);
    const cheminReel = pts.slice(Math.max(reel, 0)).map((p, i) => `${i ? "L" : "M"}${X(+p.date).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join("");
    const aire = `${chemin}L${X(xs[xs.length - 1])},${Y(y0)}L${X(xs[0])},${Y(y0)}Z`;
    // Dates sous l'axe : la dernière toujours, les autres seulement si elles ne se chevauchent pas.
    let dernierX = Infinity;
    const etiq = pts.map((p) => +p.date).reverse().filter((t, i, l) => {
      if (i && (dernierX - X(t) < 70 || (l.length > 6 && i !== l.length - 1))) return false;
      dernierX = X(t);
      return true;
    }).map((t) => `<text x="${X(t)}" y="${Hh - 10}" class="g-axe" text-anchor="middle">${fmtD(t)}</text>`).join("");
    const points = pts.map((p, i) => `<circle cx="${X(+p.date)}" cy="${Y(p.valeur)}" r="4" class="${p.estime ? "g-pt estime" : "g-pt"}" data-i="${i}"/>`).join("");
    return `<div class="graphe" id="graphe">
      <svg viewBox="0 0 ${L} ${Hh}" role="img" aria-label="${esc(libelle || "Évolution de la valeur de la collection")}">
        ${grille}<path d="${aire}" class="g-aire"/><path d="${chemin}" class="g-ligne estime"/><path d="${cheminReel}" class="g-ligne"/>
        ${etiq}${points}<line class="g-curseur" y1="${h}" y2="${Y(y0)}" hidden/>
        <rect x="${g}" y="${h}" width="${L - g - d}" height="${Y(y0) - h}" fill="transparent" id="gZone"/>
      </svg><div class="g-bulle" id="gBulle" hidden></div></div>`;
  }

  function brancherGraphique(pts) {
    const zone = document.getElementById("gZone");
    if (!zone) return;
    const svg = zone.ownerSVGElement, bulle = document.getElementById("gBulle"), curseur = svg.querySelector(".g-curseur");
    const cercles = [...svg.querySelectorAll(".g-pt")];
    const montrer = (ev) => {
      const r = svg.getBoundingClientRect();
      const x = ((ev.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
      let best = 0;
      cercles.forEach((c, i) => { if (Math.abs(c.cx.baseVal.value - x) < Math.abs(cercles[best].cx.baseVal.value - x)) best = i; });
      const c = cercles[best], p = pts[best];
      curseur.setAttribute("x1", c.cx.baseVal.value); curseur.setAttribute("x2", c.cx.baseVal.value); curseur.hidden = false;
      cercles.forEach((k, i) => k.classList.toggle("actif", i === best));
      bulle.hidden = false;
      bulle.innerHTML = `<b>${eur(p.valeur)}</b><span>${p.date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}${p.estime ? ", estimation" : ""}</span>`;
      const px = (c.cx.baseVal.value / svg.viewBox.baseVal.width) * r.width;
      bulle.style.left = Math.min(Math.max(px, 70), r.width - 70) + "px";
      bulle.style.top = ((c.cy.baseVal.value / svg.viewBox.baseVal.height) * r.height - 12) + "px";
    };
    zone.addEventListener("pointermove", montrer);
    zone.addEventListener("pointerleave", () => { bulle.hidden = true; curseur.hidden = true; cercles.forEach((k) => k.classList.remove("actif")); });
  }

  function pageCollection(params) {
    menuActif("collection");
    const idAlbum = params.get("album") || "";
    const album = COL.albums.find((a) => a.id === idAlbum);
    const ids = album ? album.cartes.filter((id) => PAR_ID.has(id)) : Object.keys(COL.cartes).filter((id) => PAR_ID.has(id));
    const t = totaux(ids);
    const pts = serieValeur(ids);
    const base = ids.map((id) => PAR_ID.get(id));
    const debut = pts[0];
    const ecart = debut && debut.valeur ? (t.tendance - debut.valeur) / debut.valeur : null;
    const onglets = `<nav class="onglets" aria-label="Albums">
        <a href="#/collection" ${!album ? 'aria-current="page"' : ""}>Toute la collection</a>
        ${COL.albums.map((a) => `<a href="#/collection?album=${encodeURIComponent(a.id)}" ${a === album ? 'aria-current="page"' : ""}>${esc(a.nom)} <small>${a.cartes.length}</small></a>`).join("")}
        <form id="nouvelAlbum" class="nouvel-album"><input type="text" id="nomAlbum" placeholder="Nouvel album" aria-label="Nom du nouvel album" maxlength="40"><button type="submit">Créer</button></form>
      </nav>`;
    const actions = album ? `<div class="actions-album">
        <button type="button" id="renommer">Renommer</button>
        <button type="button" id="supprimer" class="danger">Supprimer l'album</button>
        <span>Ajoutez des cartes depuis une extension avec « Ajout rapide » et cet album choisi, ou depuis la fiche d'une carte.</span></div>` : "";
    const entete = `<section class="conteneur entete-col">
      <h1>${album ? esc(album.nom) : "Ma collection"}</h1>
      ${onglets}${actions}
      <div class="resume">
        <div class="valeur-principale"><span>Valeur au prix de tendance</span><b>${eur(t.tendance)}</b>
          ${ecart !== null && pts.length > 1 ? `<em class="${ecart >= 0 ? "hausse" : "baisse"}">${ecart >= 0 ? "+" : ""}${decimale((ecart * 100).toFixed(1))}${PCT} depuis le ${debut.date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</em>` : ""}</div>
        <dl class="chiffres-col">
          <div><dt>Moyenne 30 jours</dt><dd>${eur(t.moyenne)}</dd></div>
          <div><dt>Cartes</dt><dd>${(t.normales + t.foils).toLocaleString("fr-FR")}</dd></div>
          <div><dt>Dont foil</dt><dd>${t.foils.toLocaleString("fr-FR")}</dd></div>
          <div><dt>Cartes différentes</dt><dd>${t.differentes.toLocaleString("fr-FR")}</dd></div>
        </dl>
      </div>
      ${ids.length ? `<h2>Évolution de la valeur</h2>
        <p class="chapeau">Valeur des cartes que vous possédez aujourd'hui, calculée avec les prix Cardmarket de chaque date. Les points creux sont estimés à partir des moyennes 30, 7 et 1 jour ; chaque mise à jour des données ajoute un point réel.</p>
        ${graphique(pts)}` : ""}
      <div class="sauvegarde">
        <button type="button" id="exporter">Exporter ma collection</button>
        <label class="bouton-fichier">Importer une sauvegarde<input type="file" id="importer" accept="application/json"></label>
        <a href="#/statistiques">Voir les statistiques</a>
        <span>Exportez votre collection pour la changer d'ordinateur. Elle est aussi sauvegardée automatiquement, voir plus bas.</span>
      </div>
      <h2>${album ? "Cartes de l'album" : "Mes cartes"}</h2>
    </section>`;
    if (!ids.length) {
      app.innerHTML = entete + `<div class="conteneur"><p class="vide">${album ? "Cet album est vide." : "Votre collection est vide."} Ouvrez une <a href="#/">extension</a>, activez « Ajout rapide » et cliquez sur les cartes que vous possédez.</p></div>`;
    } else {
      const p2 = new URLSearchParams(params);
      if (!p2.get("tri")) p2.set("tri", "valeur");
      listeFiltrable(entete, base, p2, "collection", { choixSet: true, collection: true, album: idAlbum });
      document.getElementById("fQ").blur();
    }
    brancherGraphique(pts);
    app.insertAdjacentHTML("beforeend", `<div class="conteneur">${blocSauvegarde()}</div>`);
    brancherSauvegarde();
    document.getElementById("nouvelAlbum").addEventListener("submit", (e) => {
      e.preventDefault();
      const nom = document.getElementById("nomAlbum").value.trim();
      if (!nom) return;
      const id = "a" + Date.now().toString(36);
      COL.albums.push({ id, nom, cartes: [] });
      sauver();
      location.hash = "#/collection?album=" + id;
    });
    if (album) {
      document.getElementById("renommer").addEventListener("click", (e) => {
        const b = e.currentTarget;
        b.outerHTML = `<form id="formRenommer" class="nouvel-album"><input type="text" id="nouveauNom" value="${esc(album.nom)}" aria-label="Nouveau nom" maxlength="40"><button type="submit">Enregistrer</button></form>`;
        document.getElementById("nouveauNom").focus();
        document.getElementById("formRenommer").addEventListener("submit", (ev) => {
          ev.preventDefault();
          album.nom = document.getElementById("nouveauNom").value.trim() || album.nom;
          sauver(); route();
        });
      });
      const sup = document.getElementById("supprimer");
      sup.addEventListener("click", () => {
        if (sup.dataset.confirme) {
          COL.albums = COL.albums.filter((a) => a !== album);
          sauver();
          location.hash = "#/collection";
        } else {
          sup.dataset.confirme = "1";
          sup.textContent = "Confirmer la suppression (les cartes restent dans la collection)";
        }
      });
    }
    document.getElementById("exporter").addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(COL, null, 1)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "riftdex-collection-" + new Date().toISOString().slice(0, 10) + ".json";
      a.click(); URL.revokeObjectURL(url);
    });
    document.getElementById("importer").addEventListener("change", async (e) => {
      try {
        const d = JSON.parse(await e.target.files[0].text());
        if (d.format === "riftdex-sauvegarde") { if (confirm("Restaurer cette sauvegarde complète (collection, decks, souhaits, Pack Vault) ?")) { await faireSauvegarde(true); restaurerPaquet(d); } return; }
        if (!d.cartes) throw new Error();
        COL.cartes = d.cartes; COL.albums = d.albums || [];
        sauver(); toast("Collection importée"); route();
      } catch (err) { toast("Ce fichier n'est pas une sauvegarde Riftdex"); }
    });
  }

  /* ---------- Decks (règles de construction officielles) ---------- */
  const CLE_DECKS = "riftdex-decks-v1";
  const DECKS = (() => {
    try { const d = JSON.parse(localStorage.getItem(CLE_DECKS)); if (d && Array.isArray(d.decks)) return d; } catch (e) { /* aucun deck */ }
    return { decks: [] };
  })();
  const sauverDecks = () => { localStorage.setItem(CLE_DECKS, JSON.stringify(DECKS)); sauvegardeAuto(); };
  const aType = (c, t) => c.type.includes(t);
  const estChampion = (c) => aType(c, "Unité") && c.super_type.includes("Champion");
  const estSignature = (c) => c.super_type.includes("Signature");
  // Nom de règle : deux versions d'une même carte (promo, alt-art…) partagent la limite de 3 exemplaires.
  const cleNom = (c) => norm(c.nom) + (estChampion(c) && c.sous_titre ? "|" + norm(c.sous_titre) : "");
  const NOMS_CHAMPIONS = new Set(CARTES.filter(estChampion).map((c) => c.nom));
  const championDe = (leg) => leg.tags.find((t) => NOMS_CHAMPIONS.has(t)) || leg.tags[leg.tags.length - 1] || "";
  // Une version par carte : la standard si elle existe, sinon la première.
  const UNIQUES = (() => {
    const m = new Map();
    for (const c of CARTES) {
      // Seule la galerie officielle donne types et domaines fiables pour valider les règles.
      if (c.source !== "galerie officielle" || !c.type.length || c.super_type.includes("Token")) continue;
      const k = c.type[0] + "#" + cleNom(c);
      const prec = m.get(k);
      if (!prec || (prec.variante !== "standard" && c.variante === "standard")) m.set(k, c);
    }
    return [...m.values()];
  })();
  const LEGENDES = UNIQUES.filter((c) => aType(c, "Légende")).sort((a, b) => championDe(a).localeCompare(championDe(b)) || a.nom.localeCompare(b.nom));
  const ZONES = { principal: "Deck principal", side: "Side", runes: "Runes", champs: "Champs de bataille" };
  const TAILLE_DECK = 40, TAILLE_SIDE = 8;
  const nouvelId = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function compoDeck(d) {
    const leg = PAR_ID.get(d.legende), champ = PAR_ID.get(d.champion);
    const principal = Object.entries(d.principal || {}).map(([id, n]) => [PAR_ID.get(id), n]).filter(([c]) => c);
    const side = Object.entries(d.side || {}).map(([id, n]) => [PAR_ID.get(id), n]).filter(([c]) => c);
    const runes = Object.entries(d.runes || {}).map(([id, n]) => [PAR_ID.get(id), n]).filter(([c]) => c);
    const champs = (d.champs || []).map((id) => PAR_ID.get(id)).filter(Boolean);
    const nbPrincipal = principal.reduce((t, [, n]) => t + n, 0) + (champ ? 1 : 0);
    const nbRunes = runes.reduce((t, [, n]) => t + n, 0);
    const nbSide = side.reduce((t, [, n]) => t + n, 0);
    return { leg, champ, principal, side, runes, champs, nbPrincipal, nbRunes, nbSide };
  }

  // Vérifie le deck contre les règles de construction. Renvoie [{ok, texte}] dans l'ordre d'affichage.
  function reglesDeck(d) {
    const k = compoDeck(d), R = [];
    const doms = k.leg ? k.leg.domaines_id : [];
    const nomDoms = doms.map((x) => NOM_DOM[x] || x).join(" et ");
    const horsIdentite = (c) => c.domaines_id.some((x) => x !== "colorless" && !doms.includes(x));
    R.push({ ok: !!k.leg, texte: k.leg ? `Légende : ${championDe(k.leg)}, ${k.leg.nom}` : "Choisissez une légende" });
    const champOk = !!k.champ && !!k.leg && k.champ.nom === championDe(k.leg);
    R.push({ ok: champOk, texte: champOk ? `Champion désigné : ${k.champ.nom}, ${k.champ.sous_titre || ""}` : k.leg ? `Désignez une unité champion ${championDe(k.leg)}` : "Désignez une unité champion" });
    R.push({ ok: k.nbPrincipal === TAILLE_DECK, texte: `Deck principal : ${k.nbPrincipal} / ${TAILLE_DECK} cartes, champion désigné compris` });
    R.push({ ok: k.nbSide === 0 || k.nbSide === TAILLE_SIDE, texte: `Side : ${k.nbSide} / ${TAILLE_SIDE} cartes (0 ou ${TAILLE_SIDE})` });
    const copies = new Map();
    for (const [c, n] of [...k.principal, ...k.side]) copies.set(cleNom(c), (copies.get(cleNom(c)) || 0) + n);
    if (k.champ) copies.set(cleNom(k.champ), (copies.get(cleNom(k.champ)) || 0) + 1);
    const trop = [...copies.entries()].filter(([, n]) => n > 3).map(([cle]) => [...k.principal.map(([c]) => c), ...k.side.map(([c]) => c), k.champ].find((c) => c && cleNom(c) === cle).nom);
    R.push({ ok: !trop.length, texte: trop.length ? `Plus de 3 exemplaires : ${trop.join(", ")}` : "3 exemplaires maximum par carte, side compris" });
    const sigs = [...k.principal, ...k.side].filter(([c]) => estSignature(c));
    const nbSig = sigs.reduce((t, [, n]) => t + n, 0);
    const sigEtrangeres = sigs.filter(([c]) => k.leg && !c.tags.includes(championDe(k.leg))).map(([c]) => c.nom);
    R.push({ ok: nbSig <= 3 && !sigEtrangeres.length, texte: sigEtrangeres.length ? `Signature d'un autre champion : ${sigEtrangeres.join(", ")}` : `Cartes Signature : ${nbSig} / 3 maximum` });
    const hors = k.leg ? [...k.principal.map(([c]) => c), ...k.side.map(([c]) => c), ...k.runes.map(([c]) => c), k.champ].filter((c) => c && horsIdentite(c)).map((c) => c.nom) : [];
    R.push({ ok: !!k.leg && !hors.length, texte: hors.length ? `Hors des domaines ${nomDoms} : ${[...new Set(hors)].join(", ")}` : k.leg ? `Toutes les cartes sont ${nomDoms} ou sans couleur` : "Identité de domaines fixée par la légende" });
    R.push({ ok: k.nbRunes === 12, texte: `Deck de runes : ${k.nbRunes} / 12` });
    const nomsChamps = new Set(k.champs.map((c) => norm(c.nom)));
    R.push({ ok: k.champs.length === 3 && nomsChamps.size === 3, texte: nomsChamps.size < k.champs.length ? "Les 3 champs de bataille doivent être différents" : `Champs de bataille : ${k.champs.length} / 3` });
    return R;
  }

  function valeurDeck(d) {
    const k = compoDeck(d);
    const lignes = [[k.leg, 1], [k.champ, 1], ...k.principal, ...k.side, ...k.runes, ...k.champs.map((c) => [c, 1])].filter(([c]) => c);
    let total = 0, manque = 0, manquants = 0;
    const liste = [];
    const dispo = new Map();
    for (const [id, e] of Object.entries(COL.cartes)) { const c = PAR_ID.get(id); if (c && c.type.length) { const cle = c.type[0] + "#" + cleNom(c); dispo.set(cle, (dispo.get(cle) || 0) + e.n + e.f); } }
    const besoin = new Map();
    for (const [c, n] of lignes) {
      const p = prixUnitaire(c, foilSeul(c) ? "f" : "n", "tendance");
      total += p * n;
      const cle = c.type[0] + "#" + cleNom(c);
      const b = (besoin.get(cle) || { c, n: 0 }); b.n += n; besoin.set(cle, b);
    }
    for (const [cle, { c, n }] of besoin) {
      const m = Math.max(0, n - (dispo.get(cle) || 0));
      if (m) { const pu = prixUnitaire(c, foilSeul(c) ? "f" : "n", "tendance"); manquants += m; manque += m * pu; liste.push({ c, m, pu }); }
    }
    liste.sort((a, b) => b.m * b.pu - a.m * a.pu || a.c.nom.localeCompare(b.c.nom));
    return { total, manque, manquants, dispo, liste };
  }

  function pageDecks() {
    menuActif("deck");
    app.innerHTML = `<header class="entete-simple conteneur"><h1>Mes decks</h1>
        <p>Construisez un deck en suivant les règles officielles : une légende, son champion, exactement 40 cartes de ses deux domaines, un side facultatif de 8 cartes, 12 runes et 3 champs de bataille.</p></header>
      <div class="conteneur">
        <p><button type="button" class="bouton-principal" id="nouveauDeck">Créer un deck</button></p>
        ${DECKS.decks.length ? `<div class="liste-decks">${DECKS.decks.map((d) => {
          const leg = PAR_ID.get(d.legende), r = reglesDeck(d), ok = r.every((x) => x.ok), k = compoDeck(d);
          return `<a class="carte-deck" href="#/deck/${encodeURIComponent(d.id)}">
            ${leg && leg.image ? `<img src="${esc(taille(leg.image, 500))}" alt="" loading="lazy">` : `<span class="sans-legende"></span>`}
            <span class="infos-deck"><b>${esc(d.nom)}</b><span>${leg ? esc(championDe(leg)) + " · " : ""}${k.nbPrincipal} cartes, ${k.nbRunes} runes</span>
            <span class="etat-deck ${ok ? "ok" : ""}">${ok ? "Deck valide" : r.filter((x) => !x.ok).length + " règle" + (r.filter((x) => !x.ok).length > 1 ? "s" : "") + " à corriger"}</span></span></a>`;
        }).join("")}</div>` : `<p class="vide">Aucun deck pour l'instant. Créez-en un pour commencer par choisir une légende.</p>`}
        <p class="sauvegarde"><button type="button" id="exporterDecks" class="bouton-second">Exporter mes decks</button>
          <label class="bouton-second">Importer des decks<input type="file" id="importerDecks" accept="application/json" hidden></label></p>
      </div>`;
    document.getElementById("nouveauDeck").addEventListener("click", () => {
      const d = { id: nouvelId(), nom: "Nouveau deck", legende: "", champion: "", principal: {}, side: {}, runes: {}, champs: [], cree: new Date().toISOString() };
      DECKS.decks.unshift(d); sauverDecks(); location.hash = "#/deck/" + d.id;
    });
    document.getElementById("exporterDecks").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(DECKS, null, 1)], { type: "application/json" }));
      a.download = "riftdex-decks.json"; a.click();
    });
    document.getElementById("importerDecks").addEventListener("change", async (e) => {
      try {
        const d = JSON.parse(await e.target.files[0].text());
        if (!Array.isArray(d.decks)) throw new Error();
        const ids = new Set(DECKS.decks.map((x) => x.id));
        d.decks.forEach((x) => { if (ids.has(x.id)) x.id = nouvelId(); DECKS.decks.push(x); });
        sauverDecks(); toast(d.decks.length + " deck(s) importé(s)"); route();
      } catch (err) { toast("Ce fichier n'est pas une sauvegarde de decks Riftdex"); }
    });
  }

  function pageDeck(id, params) {
    menuActif("deck");
    const d = DECKS.decks.find((x) => x.id === id);
    if (!d) { introuvable(); return; }
    document.title = `${d.nom} : Riftdex`;
    const etat = { zone: params.get("zone") || "principal", q: "", type: "", cout: "", tout: false };
    app.innerHTML = `<div class="conteneur atelier">
      <aside class="deck-panneau" aria-label="Contenu du deck">
        <p class="ariane"><a href="#/deck">Mes decks</a></p>
        <input class="nom-deck" id="nomDeck" value="${esc(d.nom)}" aria-label="Nom du deck" maxlength="60">
        <div id="deckContenu"></div>
      </aside>
      <section class="deck-choix" aria-label="Ajouter des cartes" id="deckChoix"></section></div>`;
    const sauve = () => { d.maj = new Date().toISOString(); sauverDecks(); };
    document.getElementById("nomDeck").addEventListener("input", (e) => { d.nom = e.target.value.trim() || "Sans nom"; sauve(); document.title = `${d.nom} : Riftdex`; });

    const ligne = (c, n, zone) => `<li class="ligne-deck" style="--dom:${DOM_VAR(c.domaines_id[0])}">
        <span class="qte">${zone === "champion" ? "★" : n}</span>
        <a href="${lienCarte(c)}" class="nom-ligne" data-apercu="${esc(c.id)}">${esc(c.nom)}${c.sous_titre && estChampion(c) ? `<small>, ${esc(c.sous_titre)}</small>` : ""}</a>
        <span class="cout">${c.energie ?? ""}</span>
        ${zone === "champion" ? `<button type="button" data-retirer-champion aria-label="Retirer le champion désigné">−</button>` :
          `<button type="button" data-moins="${esc(c.id)}" data-zone="${zone}" aria-label="Retirer un ${esc(c.nom)}">−</button>${zone !== "champs" ? `<button type="button" data-plus="${esc(c.id)}" data-zone="${zone}" aria-label="Ajouter un ${esc(c.nom)}">+</button>` : ""}`}</li>`;

    function afficherDeck() {
      const k = compoDeck(d), r = reglesDeck(d), v = valeurDeck(d), ok = r.every((x) => x.ok);
      const groupes = {};
      for (const [c, n] of k.principal) (groupes[c.type[0]] = groupes[c.type[0]] || []).push([c, n]);
      const tri = (l) => l.sort((a, b) => (a[0].energie ?? 99) - (b[0].energie ?? 99) || a[0].nom.localeCompare(b[0].nom));
      // Courbe d'énergie du deck principal (champion compris).
      const courbe = Array(8).fill(0);
      for (const [c, n] of [...k.principal, ...(k.champ ? [[k.champ, 1]] : [])]) if (c.energie != null) courbe[Math.min(7, c.energie)] += n;
      const max = Math.max(1, ...courbe);
      document.getElementById("deckContenu").innerHTML = `
        ${k.leg ? `<div class="legende-deck"><a href="${lienCarte(k.leg)}"><img src="${esc(taille(k.leg.image, 500))}" alt="${esc(k.leg.nom)}"></a>
          <div><b>${esc(championDe(k.leg))}</b><span>${esc(k.leg.nom)}</span><span class="doms">${k.leg.domaines_id.map((x) => ico("domaines", x, NOM_DOM[x])).join("")}</span>
          <button type="button" class="lien" id="changerLegende">Changer de légende</button></div></div>` : ""}
        <div class="validite ${ok ? "ok" : ""}"><b>${ok ? "Deck valide pour le format standard" : "Deck incomplet"}</b>
          <ul>${r.map((x) => `<li class="${x.ok ? "ok" : "ko"}"><span aria-hidden="true">${x.ok ? "✓" : "!"}</span>${esc(x.texte)}</li>`).join("")}</ul></div>
        <dl class="chiffres-deck"><div><dt>Valeur (tendance)</dt><dd>${eur(v.total)}</dd></div>
          <div><dt>Manque dans ma collection</dt><dd>${v.manquants ? v.manquants + " carte" + (v.manquants > 1 ? "s" : "") + ", " + eur(v.manque) : "Rien"}</dd></div></dl>
        ${v.liste.length ? `<details class="manquantes-deck" ${etat.manqueOuvert ? "open" : ""}><summary>Voir les ${v.manquants} carte${v.manquants > 1 ? "s" : ""} à acheter</summary>
          <table><tbody>${v.liste.map(({ c, m, pu }) => `<tr><td class="qte">${m}</td><td><a href="${lienCarte(c)}">${esc(c.nom)}</a></td><td class="prix-tab">${pu ? eur(pu) : "–"}</td><td class="prix-tab">${pu ? eur(pu * m) : ""}</td></tr>`).join("")}</tbody>
          <tfoot><tr><th colspan="3">Total</th><td class="prix-tab">${eur(v.manque)}</td></tr></tfoot></table>
          <p class="actions-manque"><button type="button" class="bouton-second" id="copierManque">Copier la liste d'achat</button><button type="button" class="bouton-second" id="souhaitManque">Tout ajouter à ma liste de souhaits</button></p>
          <p class="note-langue">Prix de référence Cardmarket de la version standard. Une carte que vous possédez dans une autre version (alt-art, promo) compte comme possédée.</p></details>` : ""}
        ${k.nbPrincipal ? `<figure class="courbe" aria-label="Courbe d'énergie"><figcaption>Courbe d'énergie</figcaption><div>${courbe.map((n, i) => `<span title="${n} carte${n > 1 ? "s" : ""} à ${i}${i === 7 ? "+" : ""} énergie"><i style="height:${(n / max) * 100}%"></i><b>${n || ""}</b><small>${i}${i === 7 ? "+" : ""}</small></span>`).join("")}</div></figure>` : ""}
        ${k.champ ? `<h3>Champion désigné</h3><ul class="liste-deck">${ligne(k.champ, 1, "champion")}</ul>` : ""}
        ${Object.keys(groupes).sort().map((t) => `<h3>${esc(t)} <span>${groupes[t].reduce((s, [, n]) => s + n, 0)}</span></h3><ul class="liste-deck">${tri(groupes[t]).map(([c, n]) => ligne(c, n, "principal")).join("")}</ul>`).join("")}
        ${k.side.length ? `<h3>Side <span>${k.nbSide}</span></h3><ul class="liste-deck">${tri(k.side).map(([c, n]) => ligne(c, n, "side")).join("")}</ul>` : ""}
        ${k.runes.length ? `<h3>Runes <span>${k.nbRunes}</span></h3><ul class="liste-deck">${k.runes.map(([c, n]) => ligne(c, n, "runes")).join("")}</ul>` : ""}
        ${k.champs.length ? `<h3>Champs de bataille <span>${k.champs.length}</span></h3><ul class="liste-deck">${k.champs.map((c) => ligne(c, 1, "champs")).join("")}</ul>` : ""}
        <div class="actions-deck">
          <button type="button" class="bouton-second" id="copierListe">Copier la liste</button>
          <button type="button" class="bouton-second" id="dupliquer">Dupliquer</button>
          <button type="button" class="bouton-second danger" id="supprimer">Supprimer le deck</button></div>`;
      const det = app.querySelector(".manquantes-deck");
      if (det) {
        det.addEventListener("toggle", () => { etat.manqueOuvert = det.open; });
        document.getElementById("copierManque").addEventListener("click", () => {
          const t = v.liste.map(({ c, m }) => `${m} ${c.nom}${estChampion(c) && c.sous_titre ? ", " + c.sous_titre : ""}`).join("\n");
          navigator.clipboard.writeText(t).then(() => toast("Liste d'achat copiée"), () => toast("Copie impossible dans ce navigateur"));
        });
        document.getElementById("souhaitManque").addEventListener("click", () => {
          let n = 0;
          for (const { c } of v.liste) if (!SOUH.cartes[c.id]) { const f = foilSeul(c) ? "f" : "n"; SOUH.cartes[c.id] = { f, seuil: null, prix0: prixSouhait(c, f), date: new Date().toISOString() }; n++; }
          sauverSouhaits();
          toast(n ? `${n} carte${n > 1 ? "s" : ""} ajoutée${n > 1 ? "s" : ""} à votre liste de souhaits` : "Ces cartes sont déjà dans votre liste de souhaits");
        });
      }
      const chg = document.getElementById("changerLegende");
      if (chg) chg.addEventListener("click", () => { etat.zone = "legende"; afficherChoix(); });
      document.getElementById("copierListe").addEventListener("click", () => {
        const L = [`Légende : 1 ${k.leg ? championDe(k.leg) + ", " + k.leg.nom : "?"}`, k.champ ? `Champion : 1 ${k.champ.nom}, ${k.champ.sous_titre || ""}` : "", "", "Deck principal :",
          ...k.principal.map(([c, n]) => `${n} ${c.nom}${estChampion(c) && c.sous_titre ? ", " + c.sous_titre : ""}`), ...(k.side.length ? ["", "Side :", ...k.side.map(([c, n]) => `${n} ${c.nom}${estChampion(c) && c.sous_titre ? ", " + c.sous_titre : ""}`)] : []), "", "Runes :", ...k.runes.map(([c, n]) => `${n} ${c.nom}`), "", "Champs de bataille :", ...k.champs.map((c) => "1 " + c.nom)].filter((x, i, a) => x !== "" || a[i - 1] !== "");
        navigator.clipboard.writeText(L.join("\n")).then(() => toast("Liste copiée"), () => toast("Copie impossible dans ce navigateur"));
      });
      document.getElementById("dupliquer").addEventListener("click", () => {
        const c = JSON.parse(JSON.stringify(d)); c.id = nouvelId(); c.nom = d.nom + " (copie)";
        DECKS.decks.unshift(c); sauverDecks(); location.hash = "#/deck/" + c.id;
      });
      const sup = document.getElementById("supprimer");
      sup.addEventListener("click", () => {
        if (!sup.dataset.confirme) { sup.dataset.confirme = "1"; sup.textContent = "Confirmer la suppression"; return; }
        DECKS.decks = DECKS.decks.filter((x) => x !== d); sauverDecks(); location.hash = "#/deck";
      });
    }

    function modifier(cid, zone, delta) {
      const c = PAR_ID.get(cid);
      if (zone === "champs") {
        if (delta > 0 && !d.champs.includes(cid)) {
          if (d.champs.length >= 3) { toast("Vous avez déjà 3 champs de bataille"); return; }
          d.champs.push(cid);
        } else if (delta < 0) d.champs = d.champs.filter((x) => x !== cid);
      } else {
        const m = d[zone] || (d[zone] = {});
        if (delta > 0 && (zone === "principal" || zone === "side")) {
          const k = compoDeck(d);
          if (zone === "principal" && k.nbPrincipal >= TAILLE_DECK) { toast(`Le deck principal est complet (${TAILLE_DECK} cartes). Retirez une carte ou ajoutez-la au side.`); return; }
          if (zone === "side" && k.nbSide >= TAILLE_SIDE) { toast(`Le side est complet (${TAILLE_SIDE} cartes)`); return; }
          const deja = [...k.principal, ...k.side].reduce((t, [x, n]) => t + (cleNom(x) === cleNom(c) ? n : 0), 0) + (k.champ && cleNom(k.champ) === cleNom(c) ? 1 : 0);
          if (deja >= 3) { toast(`3 exemplaires maximum de ${c.nom}, side compris`); return; }
          if (estSignature(c) && [...k.principal, ...k.side].reduce((t, [x, n]) => t + (estSignature(x) ? n : 0), 0) >= 3) { toast("3 cartes Signature maximum, side compris"); return; }
        }
        if (delta > 0 && zone === "runes" && Object.values(m).reduce((t, n) => t + n, 0) >= 12) { toast("Le deck de runes compte 12 cartes"); return; }
        m[cid] = Math.max(0, (m[cid] || 0) + delta);
        if (!m[cid]) delete m[cid];
      }
      sauve(); afficherDeck(); afficherChoix(true);
    }

    function candidats() {
      const leg = PAR_ID.get(d.legende);
      if (etat.zone === "legende" || !leg) return LEGENDES;
      const doms = leg.domaines_id, champ = championDe(leg);
      const dansIdentite = (c) => c.domaines_id.every((x) => x === "colorless" || doms.includes(x));
      if (etat.zone === "champion") return UNIQUES.filter((c) => estChampion(c) && !estSignature(c) && c.nom === champ);
      if (etat.zone === "runes") return UNIQUES.filter((c) => aType(c, "Rune") && dansIdentite(c));
      if (etat.zone === "champs") return UNIQUES.filter((c) => aType(c, "Champ de bataille"));
      return UNIQUES.filter((c) => !["Légende", "Rune", "Champ de bataille"].includes(c.type[0]) && dansIdentite(c) && (!estSignature(c) || c.tags.includes(champ)));
    }

    function afficherChoix(garderFiltres) {
      const zoneEl = document.getElementById("deckChoix");
      const leg = PAR_ID.get(d.legende);
      if (!leg) etat.zone = "legende";
      if (etat.zone !== "legende" && leg && !d.champion && etat.zone === "principal" && !garderFiltres) etat.zone = "champion";
      const qte = (c) => etat.zone === "champs" ? (d.champs.includes(c.id) ? 1 : 0) : etat.zone === "champion" ? (d.champion === c.id ? 1 : 0) : etat.zone === "legende" ? (d.legende === c.id ? 1 : 0) : ((d[etat.zone] || {})[c.id] || 0);
      let l = candidats();
      const q = norm(etat.q);
      if (q) l = l.filter((c) => INDEX.get(c.id).includes(q));
      if (etat.type) l = l.filter((c) => c.type[0] === etat.type);
      if (etat.cout !== "") l = l.filter((c) => (etat.cout === "7" ? (c.energie ?? -1) >= 7 : c.energie === +etat.cout));
      l = l.slice().sort((a, b) => etat.zone === "legende" ? 0 : (a.energie ?? 99) - (b.energie ?? 99) || a.nom.localeCompare(b.nom));
      const k0 = compoDeck(d);
      const onglets = leg ? [["champion", "Champion"], ["principal", `Deck principal ${k0.nbPrincipal}/${TAILLE_DECK}`], ["side", `Side ${k0.nbSide}/${TAILLE_SIDE}`], ["runes", `Runes ${k0.nbRunes}/12`], ["champs", `Champs de bataille ${k0.champs.length}/3`]] : [];
      const types = [...new Set(candidats().map((c) => c.type[0]))].sort();
      const entete = etat.zone === "legende" ? `<h2>Choisissez une légende</h2><p class="chapeau">La légende fixe les deux domaines du deck et le champion à désigner.</p>`
        : etat.zone === "champion" ? `<h2>Désignez votre champion</h2><p class="chapeau">Une unité champion ${esc(championDe(leg))}. Elle commence la partie hors du deck mais compte dans les 40 cartes.</p>`
        : `<h2>${ZONES[etat.zone]}</h2><p class="chapeau">${etat.zone === "side" ? `0 ou ${TAILLE_SIDE} cartes à échanger entre les parties. La limite de 3 exemplaires compte le deck et le side ensemble.` : etat.zone === "runes" ? "12 runes des domaines de la légende." : etat.zone === "champs" ? "3 champs de bataille différents." : `Exactement ${TAILLE_DECK} cartes ${leg.domaines_id.map((x) => NOM_DOM[x]).join(" et ")}, champion désigné compris. Signatures de ${esc(championDe(leg))} autorisées. Cliquez sur une carte pour l'ajouter.`}</p>`;
      const focus = document.activeElement && document.activeElement.id;
      zoneEl.innerHTML = `${onglets.length ? `<nav class="onglets" aria-label="Partie du deck">${onglets.map(([z, t]) => `<button type="button" data-zone-choix="${z}" ${z === etat.zone ? 'aria-current="page"' : ""}>${t}</button>`).join("")}</nav>` : ""}
        ${entete}
        ${["principal", "side", "legende"].includes(etat.zone) ? `<div class="filtres"><input type="search" id="dQ" placeholder="Filtrer…" value="${esc(etat.q)}" aria-label="Filtrer les cartes">
          ${etat.zone !== "legende" ? `<label>Type <select id="dType"><option value="">Tous</option>${types.map((t) => `<option ${t === etat.type ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
          <label>Énergie <select id="dCout"><option value="">Toutes</option>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<option value="${i}" ${String(i) === etat.cout ? "selected" : ""}>${i}${i === 7 ? "+" : ""}</option>`).join("")}</select></label>` : ""}
          <span class="compteur">${l.length} carte${l.length > 1 ? "s" : ""}</span></div>` : ""}
        <div class="grille grille-deck">${l.map((c) => { const n = qte(c); return `<div class="bloc-carte hors-rapide choix${n ? " pris" : ""}${c.orientation === "landscape" ? " large" : ""}">
            <button type="button" class="vignette${c.orientation === "landscape" ? " paysage" : ""}" data-choisir="${esc(c.id)}" aria-label="${etat.zone === "legende" ? "Choisir" : "Ajouter"} ${esc(c.nom)}">
            <div class="img">${n ? `<span class="possede-badge">${["principal", "side", "runes"].includes(etat.zone) ? "×" + n : "✓"}</span>` : ""}${c.image ? `<img${tourne(c)} src="${esc(taille(c.image, 360))}" alt="" loading="lazy">` : `<span class="sans-image"><b>${esc(c.nom)}</b></span>`}</div>
            <div class="legende"><span class="num">${c.energie ?? ""}</span><span class="nom">${esc(etat.zone === "legende" ? championDe(c) + ", " + c.nom : c.nom)}</span></div></button>
            ${n && ["principal", "side", "runes"].includes(etat.zone) ? `<button type="button" class="retirer" data-moins="${esc(c.id)}" data-zone="${etat.zone}" aria-label="Retirer un ${esc(c.nom)}">−</button>` : ""}</div>`; }).join("") || '<p class="vide">Aucune carte ne correspond.</p>'}</div>`;
      zoneEl.querySelectorAll("[data-zone-choix]").forEach((b) => b.addEventListener("click", () => { etat.zone = b.dataset.zoneChoix; etat.type = ""; etat.q = ""; etat.cout = ""; afficherChoix(true); }));
      const dq = document.getElementById("dQ");
      if (dq) { dq.addEventListener("input", (e) => { etat.q = e.target.value; afficherChoix(true); }); if (focus === "dQ") { dq.focus(); dq.setSelectionRange(dq.value.length, dq.value.length); } }
      const dt = document.getElementById("dType"); if (dt) dt.addEventListener("change", (e) => { etat.type = e.target.value; afficherChoix(true); });
      const dc = document.getElementById("dCout"); if (dc) dc.addEventListener("change", (e) => { etat.cout = e.target.value; afficherChoix(true); });
    }

    app.onclick = (e) => {
      const ch = e.target.closest("[data-choisir]");
      if (ch && document.getElementById("deckChoix")) {
        const cid = ch.dataset.choisir;
        if (etat.zone === "legende") {
          const ancien = PAR_ID.get(d.legende);
          d.legende = cid;
          // Changer de légende vide le champion et retire ce qui sort de la nouvelle identité.
          if (!ancien || championDe(ancien) !== championDe(PAR_ID.get(cid))) d.champion = "";
          const doms = PAR_ID.get(cid).domaines_id;
          const garde = (id) => { const c = PAR_ID.get(id); return c && c.domaines_id.every((x) => x === "colorless" || doms.includes(x)) && (!estSignature(c) || c.tags.includes(championDe(PAR_ID.get(cid)))); };
          for (const z of ["principal", "side", "runes"]) for (const id of Object.keys(d[z] || {})) if (!garde(id)) delete d[z][id];
          if (d.nom === "Nouveau deck") { d.nom = championDe(PAR_ID.get(cid)) + " " + PAR_ID.get(cid).domaines_id.map((x) => NOM_DOM[x]).join("-"); document.getElementById("nomDeck").value = d.nom; }
          etat.zone = d.champion ? "principal" : "champion"; etat.q = "";
          sauve(); afficherDeck(); afficherChoix(true);
        } else if (etat.zone === "champion") {
          if (!d.champion && d.champion !== cid && compoDeck(d).nbPrincipal >= TAILLE_DECK) { toast(`Le deck principal a déjà ${TAILLE_DECK} cartes : retirez-en une pour le champion`); return; }
          d.champion = d.champion === cid ? "" : cid;
          // Le champion désigné compte dans la limite de 3 : on retire un exemplaire du deck si besoin.
          const c = PAR_ID.get(cid);
          const deja = Object.entries(d.principal).filter(([id]) => cleNom(PAR_ID.get(id)) === cleNom(c));
          if (d.champion && deja.reduce((t, [, n]) => t + n, 0) >= 3) { const [id] = deja[0]; d.principal[id]--; if (!d.principal[id]) delete d.principal[id]; }
          if (d.champion) etat.zone = "principal";
          sauve(); afficherDeck(); afficherChoix(true);
        } else if (etat.zone === "champs" && d.champs.includes(cid)) modifier(cid, "champs", -1);
        else modifier(cid, etat.zone, 1);
        return;
      }
      const p = e.target.closest("[data-plus]"); if (p) { modifier(p.dataset.plus, p.dataset.zone, 1); return; }
      const m = e.target.closest("[data-moins]"); if (m) { modifier(m.dataset.moins, m.dataset.zone, -1); return; }
      if (e.target.closest("[data-retirer-champion]")) { d.champion = ""; sauve(); afficherDeck(); etat.zone = "champion"; afficherChoix(true); }
    };
    afficherDeck();
    afficherChoix();
  }


  /* ---------- Liste de souhaits et alertes de prix ---------- */
  const CLE_SOUHAITS = "riftdex-souhaits-v1";
  const SOUH = (() => {
    try { const d = JSON.parse(localStorage.getItem(CLE_SOUHAITS)); if (d && d.cartes) return d; } catch (e) { /* liste absente */ }
    return { cartes: {} };
  })();
  const sauverSouhaits = () => { localStorage.setItem(CLE_SOUHAITS, JSON.stringify(SOUH)); majNav(); sauvegardeAuto(); };
  // Prix suivi d'un souhait : tendance de la finition choisie, sinon moyenne 30 jours.
  const prixSouhait = (c, f) => { const v = prixUnitaire(c, f, "tendance"); return v || null; };
  function etatSouhait(id) {
    const s = SOUH.cartes[id], c = PAR_ID.get(id);
    if (!s || !c) return null;
    const prix = prixSouhait(c, s.f);
    const alerte = s.seuil != null && prix != null && prix <= s.seuil;
    const ecart = prix != null && s.prix0 ? (prix - s.prix0) / s.prix0 : null;
    return { s, c, prix, alerte, ecart };
  }
  const alertesSouhaits = () => Object.keys(SOUH.cartes).map(etatSouhait).filter((x) => x && x.alerte);

  function blocSouhait(c) {
    const s = SOUH.cartes[c.id];
    const f = s ? s.f : foilSeul(c) ? "f" : "n";
    const prix = prixSouhait(c, f);
    return `<section class="souhait-carte" id="blocSouhait" aria-label="Liste de souhaits">
      ${s ? `<p class="souhait-etat">Dans ma liste de souhaits depuis le ${new Date(s.date).toLocaleDateString("fr-FR")} (prix alors : ${eur(s.prix0)}).</p>
        <form id="formSeuil" class="form-seuil">
          <label>Finition suivie <select id="sFinition">${foilSeul(c) ? "" : `<option value="n" ${s.f === "n" ? "selected" : ""}>Normale</option>`}<option value="f" ${s.f === "f" ? "selected" : ""}>Foil</option></select></label>
          <label>M'alerter sous <span class="champ-euro"><input id="sSeuil" type="number" min="0" step="0.01" inputmode="decimal" value="${s.seuil ?? ""}" placeholder="${prix != null ? (prix * 0.9).toFixed(2) : ""}"> €</span></label>
          <button type="submit" class="bouton-second">Enregistrer l'alerte</button>
          <button type="button" class="lien-retirer" id="sRetirer">Retirer de la liste</button>
        </form>`
      : `<button type="button" class="bouton-second" id="sAjouter">♡ Ajouter à ma liste de souhaits</button>
        <span class="aide-souhait">Prix actuel suivi : ${eur(prix)}</span>`}
    </section>`;
  }
  function brancherSouhait(c) {
    const bloc = document.getElementById("blocSouhait");
    if (!bloc) return;
    const refaire = () => { bloc.outerHTML = blocSouhait(c); brancherSouhait(c); };
    bloc.addEventListener("click", (e) => {
      if (e.target.id === "sAjouter") {
        const f = foilSeul(c) ? "f" : "n";
        SOUH.cartes[c.id] = { f, seuil: null, prix0: prixSouhait(c, f), date: new Date().toISOString() };
        sauverSouhaits(); toast("Ajoutée à ta liste de souhaits"); refaire();
      }
      if (e.target.id === "sRetirer") { delete SOUH.cartes[c.id]; sauverSouhaits(); toast("Retirée de ta liste de souhaits"); refaire(); }
    });
    const form = document.getElementById("formSeuil");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      const s = SOUH.cartes[c.id], f = document.getElementById("sFinition").value;
      const v = parseFloat(String(document.getElementById("sSeuil").value).replace(",", "."));
      if (f !== s.f) { s.f = f; s.prix0 = prixSouhait(c, f); }
      s.seuil = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
      sauverSouhaits();
      const st = etatSouhait(c.id);
      toast(s.seuil == null ? "Alerte retirée" : st.alerte ? `Déjà sous ${eur(s.seuil)} : alerte active` : `Alerte enregistrée sous ${eur(s.seuil)}`);
      refaire();
    });
  }

  function pageSouhaits() {
    menuActif("souhaits");
    document.title = "Liste de souhaits : Riftdex";
    const liste = Object.keys(SOUH.cartes).map(etatSouhait).filter(Boolean)
      .sort((a, b) => (b.alerte - a.alerte) || (b.prix ?? 0) - (a.prix ?? 0));
    const total = liste.reduce((t, x) => t + (x.prix || 0), 0);
    const nbA = liste.filter((x) => x.alerte).length;
    app.innerHTML = `<header class="entete-simple conteneur"><h1>Liste de souhaits</h1>
      <p>Les cartes que vous cherchez, avec leur prix Cardmarket du jour. Fixez un prix d'alerte sur la fiche d'une carte : elle passe en tête de liste dès que sa tendance descend en dessous.</p></header>
      <div class="conteneur">
        ${liste.length ? `<dl class="chiffres-col chiffres-souhaits"><div><dt>Cartes</dt><dd>${liste.length}</dd></div><div><dt>Coût total au prix du jour</dt><dd>${eur(total)}</dd></div><div><dt>Alertes atteintes</dt><dd>${nbA}</dd></div></dl>
        <ul class="liste-souhaits">${liste.map(({ s, c, prix, alerte, ecart }) => `<li class="${alerte ? "alerte" : ""}">
          <a class="vig-souhait${c.orientation === "landscape" ? " paysage" : ""}" href="${lienCarte(c)}">${c.image || imageStandard(c) ? `<img${tourne(c, c.image || imageStandard(c))} src="${esc(taille(c.image || imageStandard(c), 200))}" alt="" loading="lazy">` : ""}</a>
          <div class="info-souhait"><a href="${lienCarte(c)}"><b>${esc(c.nom)}</b></a><span>${esc(SETS.get(c.set)?.nom || c.set)} · ${esc(c.code)} · ${s.f === "f" ? "Foil" : "Normale"}</span>
            ${alerte ? `<span class="badge-alerte">Sous votre prix d'alerte de ${eur(s.seuil)}</span>` : s.seuil != null ? `<span class="seuil">Alerte sous ${eur(s.seuil)}</span>` : `<span class="seuil">Pas d'alerte : réglez-la sur la fiche</span>`}</div>
          <div class="prix-souhait"><b>${eur(prix)}</b>${ecart !== null ? `<span class="${ecart <= 0 ? "baisse-bonne" : "hausse-mauvaise"}">${ecart > 0 ? "+" : ""}${decimale((ecart * 100).toFixed(1))}${PCT} depuis l'ajout</span>` : ""}</div>
          <button type="button" class="lien-retirer" data-retirer-souhait="${esc(c.id)}" aria-label="Retirer ${esc(c.nom)} de la liste">Retirer</button>
        </li>`).join("")}</ul>`
        : `<p class="vide">Votre liste est vide. Sur la fiche d'une carte, cliquez sur « Ajouter à ma liste de souhaits ».</p>`}
      </div>`;
    app.onclick = (e) => {
      const b = e.target.closest("[data-retirer-souhait]");
      if (!b) return;
      delete SOUH.cartes[b.dataset.retirerSouhait]; sauverSouhaits(); pageSouhaits();
    };
  }

  /* ---------- Statistiques de la collection ---------- */
  function barres(lignes, opts = {}) {
    const max = Math.max(...lignes.map((l) => l.v), opts.max || 0) || 1;
    return `<ul class="barres">${lignes.map((l) => `<li title="${esc(l.titre || "")}">
      <span class="etiquette">${l.etiquette}</span>
      <span class="piste"><i style="width:${Math.max(l.v ? 0.6 : 0, (l.v / max) * 100).toFixed(2)}%;${l.couleur ? `background:${l.couleur}` : ""}"></i></span>
      <span class="valeur-barre">${l.texte}</span></li>`).join("")}</ul>`;
  }
  function pageStats() {
    menuActif("collection");
    document.title = "Statistiques de ma collection : Riftdex";
    const ids = Object.keys(COL.cartes).filter((id) => PAR_ID.has(id));
    if (!ids.length) {
      app.innerHTML = `<header class="entete-simple conteneur"><h1>Statistiques</h1><p class="vide">Ajoutez des cartes à votre collection pour voir vos statistiques.</p><p><a href="#/collection">Retour à ma collection</a></p></header>`;
      return;
    }
    const t = totaux(ids);
    // Complétion : une carte compte si au moins une de ses versions du set est possédée.
    const sets = D.sets.filter((s) => (PAR_SET.get(s.id) || []).length).sort((a, b) => (a.categorie === b.categorie ? (a.ordre ?? 0) - (b.ordre ?? 0) : a.categorie === "extension" ? -1 : 1));
    const comp = sets.map((s) => {
      const l = PAR_SET.get(s.id);
      const base = l.filter((c) => c.variante === "standard");
      const ref = base.length ? base : l;
      const nb = ref.filter((c) => possede(c.id).n + possede(c.id).f > 0).length;
      const toutes = l.filter((c) => possede(c.id).n + possede(c.id).f > 0).length;
      const valeur = l.reduce((v, c) => v + valeurDe(c, "tendance"), 0);
      return { s, nb, total: ref.length, toutes, totalToutes: l.length, valeur };
    }).filter((x) => x.toutes > 0 || x.s.categorie === "extension");
    const pct = (a, b) => (b ? decimale((a / b * 100).toFixed(1)) + PCT : "–");
    const chere = ids.map((id) => { const c = PAR_ID.get(id), e = COL.cartes[id]; const u = Math.max(e.n ? prixUnitaire(c, "n", "tendance") : 0, e.f ? prixUnitaire(c, "f", "tendance") : 0); return { c, e, u, v: valeurDe(c, "tendance") }; })
      .filter((x) => x.u > 0).sort((a, b) => b.u - a.u).slice(0, 10);
    const parRar = new Map(), parDom = new Map();
    for (const id of ids) {
      const c = PAR_ID.get(id), e = COL.cartes[id], q = e.n + e.f, v = valeurDe(c, "tendance");
      const r = c.rarete_id || "autre";
      const x = parRar.get(r) || { q: 0, v: 0, nom: c.rarete || "Autre" }; x.q += q; x.v += v; parRar.set(r, x);
      for (const d of c.domaines_id.length ? c.domaines_id : ["colorless"]) { const y = parDom.get(d) || { q: 0 }; y.q += q; parDom.set(d, y); }
    }
    const rar = [...parRar.entries()].sort((a, b) => (ORDRE_RARETE.indexOf(a[0]) + 99) % 99 - (ORDRE_RARETE.indexOf(b[0]) + 99) % 99);
    const dom = [...parDom.entries()].sort((a, b) => b[1].q - a[1].q);
    app.innerHTML = `<header class="entete-simple conteneur"><p class="ariane"><a href="#/collection">Ma collection</a></p><h1>Statistiques</h1>
        <dl class="chiffres-col"><div><dt>Valeur au prix de tendance</dt><dd>${eur(t.tendance)}</dd></div><div><dt>Cartes</dt><dd>${(t.normales + t.foils).toLocaleString("fr-FR")}</dd></div>
          <div><dt>Cartes différentes</dt><dd>${t.differentes.toLocaleString("fr-FR")}</dd></div><div><dt>Part de foils</dt><dd>${pct(t.foils, t.normales + t.foils)}</dd></div></dl></header>
      <div class="conteneur stats">
        <section><h2>Complétion par extension</h2>
          <p class="chapeau">Cartes de base possédées sur le total de l'extension, au moins une version de chaque. Le détail compte aussi les alt-arts, signatures et promos.</p>
          ${barres(comp.map((x) => ({ etiquette: `<a href="${lienSet(x.s.id)}">${esc(x.s.nom)}</a>`, v: x.total ? x.nb / x.total : 0, texte: `${x.nb} / ${x.total} · <b>${pct(x.nb, x.total)}</b>`, titre: `Toutes versions : ${x.toutes} / ${x.totalToutes}. Valeur : ${eur(x.valeur)}` })), { max: 1 })}
        </section>
        <section><h2>Valeur par extension</h2>
          ${barres(comp.filter((x) => x.valeur > 0).sort((a, b) => b.valeur - a.valeur).map((x) => ({ etiquette: esc(x.s.nom), v: x.valeur, texte: `<b>${eur(x.valeur)}</b> · ${pct(x.valeur, t.tendance)}` })))}
        </section>
        <section><h2>Mes 10 cartes les plus chères</h2>
          <ol class="top-cheres">${chere.map(({ c, e, u, v }) => `<li><a href="${lienCarte(c)}" class="vig-souhait${c.orientation === "landscape" ? " paysage" : ""}">${c.image || imageStandard(c) ? `<img${tourne(c, c.image || imageStandard(c))} src="${esc(taille(c.image || imageStandard(c), 200))}" alt="" loading="lazy">` : ""}</a>
            <div><a href="${lienCarte(c)}"><b>${esc(c.nom)}</b></a><span>${esc(c.code)} · ${esc(texteQte(e))}</span></div><div class="prix-souhait"><b>${eur(u)}</b><span>pièce · ${eur(v)} au total</span></div></li>`).join("")}</ol>
        </section>
        <section><h2>Répartition par rareté</h2>
          ${barres(rar.map(([id, x]) => ({ etiquette: `${ico("raretes", id, x.nom)} ${esc(x.nom)}`, v: x.q, texte: `${x.q.toLocaleString("fr-FR")} carte${x.q > 1 ? "s" : ""} · ${eur(x.v)}` })))}
        </section>
        <section><h2>Répartition par domaine</h2>
          <p class="chapeau">Une carte bicolore compte dans ses deux domaines.</p>
          ${barres(dom.map(([d, x]) => ({ etiquette: `${ico("domaines", d, NOM_DOM[d] || d)} ${esc(NOM_DOM[d] || (d === "colorless" ? "Sans couleur" : d))}`, v: x.q, texte: `${x.q.toLocaleString("fr-FR")} carte${x.q > 1 ? "s" : ""}`, couleur: DOM_VAR(d) })))}
        </section>
      </div>`;
  }

  /* ---------- Sauvegarde automatique ---------- */
  // Copies datées dans le navigateur (IndexedDB), et si vous l'activez, un fichier sur votre ordinateur réécrit à chaque changement.
  const BDD = (() => {
    let p = null;
    const ouvrirBdd = () => p || (p = new Promise((ok, ko) => {
      if (!window.indexedDB) { ko(new Error("IndexedDB indisponible")); return; }
      const r = indexedDB.open("riftdex", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("copies", { keyPath: "date" }); r.result.createObjectStore("reglages"); };
      r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
    }));
    const tx = (store, mode, f) => ouvrirBdd().then((db) => new Promise((ok, ko) => { const t = db.transaction(store, mode); const res = f(t.objectStore(store)); t.oncomplete = () => ok(res && res.result); t.onerror = () => ko(t.error); }));
    return {
      ajouter: (copie) => tx("copies", "readwrite", (s) => s.put(copie)),
      liste: () => tx("copies", "readonly", (s) => s.getAll()),
      supprimer: (date) => tx("copies", "readwrite", (s) => s.delete(date)),
      lire: (cle) => tx("reglages", "readonly", (s) => s.get(cle)),
      ecrire: (cle, v) => tx("reglages", "readwrite", (s) => s.put(v, cle)),
    };
  })();
  const CLES_SAUVEGARDE = ["riftdex-collection-v1", "riftdex-decks-v1", "riftdex-souhaits-v1", "riftdex-gacha-v1"];
  function paquetSauvegarde() {
    const donnees = {};
    for (const k of CLES_SAUVEGARDE) { const v = localStorage.getItem(k); if (v) donnees[k] = JSON.parse(v); }
    return { format: "riftdex-sauvegarde", version: 1, date: new Date().toISOString(), donnees };
  }
  const SAUV = { fichier: null, permis: false, derniere: null, erreur: "" };
  let minuteurSauv = null;
  function sauvegardeAuto() {
    clearTimeout(minuteurSauv);
    minuteurSauv = setTimeout(faireSauvegarde, 1500);
  }
  // garder : ne remplace jamais la copie précédente (avant une restauration, on veut garder les deux états).
  async function faireSauvegarde(garder) {
    const paquet = paquetSauvegarde(), texte = JSON.stringify(paquet);
    try {
      const copies = (await BDD.liste()).sort((a, b) => a.date.localeCompare(b.date));
      const der = copies[copies.length - 1];
      // Une nouvelle copie si le contenu a changé et que la précédente a plus de 10 minutes ou date d'un autre jour.
      if (!der || der.texte !== texte) {
        const vieille = !der || Date.now() - new Date(der.date) > 10 * 60 * 1000 || der.date.slice(0, 10) !== paquet.date.slice(0, 10);
        if (!vieille && !garder) await BDD.supprimer(der.date);
        await BDD.ajouter({ date: paquet.date, texte });
        const toutes = (await BDD.liste()).sort((a, b) => b.date.localeCompare(a.date));
        for (const c of toutes.slice(40)) await BDD.supprimer(c.date);
      }
    } catch (e) { /* stockage indisponible : le fichier reste possible */ }
    if (SAUV.fichier && SAUV.permis) {
      try {
        const w = await SAUV.fichier.createWritable();
        await w.write(JSON.stringify(paquet, null, 1)); await w.close();
        SAUV.derniere = new Date(); SAUV.erreur = "";
      } catch (e) { SAUV.permis = false; SAUV.erreur = "Le fichier de sauvegarde n'est plus accessible. Réactivez-le."; }
    }
    majEtatSauvegarde();
  }
  async function initSauvegarde() {
    try {
      const h = await BDD.lire("fichier");
      if (h) { SAUV.fichier = h; SAUV.permis = (await h.queryPermission({ mode: "readwrite" })) === "granted"; }
    } catch (e) { /* pas de fichier choisi */ }
    sauvegardeAuto();
  }
  async function choisirFichierSauvegarde() {
    if (!window.showSaveFilePicker) { toast("Votre navigateur ne permet pas d'écrire un fichier automatiquement. Utilisez Exporter."); return; }
    try {
      const h = await showSaveFilePicker({ suggestedName: "riftdex-sauvegarde.json", types: [{ description: "Sauvegarde Riftdex", accept: { "application/json": [".json"] } }] });
      SAUV.fichier = h; SAUV.permis = true;
      await BDD.ecrire("fichier", h).catch(() => {});
      await faireSauvegarde();
      toast("Sauvegarde automatique activée");
    } catch (e) { /* choix annulé */ }
  }
  async function reactiverSauvegarde() {
    if (!SAUV.fichier) return choisirFichierSauvegarde();
    try { SAUV.permis = (await SAUV.fichier.requestPermission({ mode: "readwrite" })) === "granted"; } catch (e) { SAUV.permis = false; }
    if (SAUV.permis) { await faireSauvegarde(); toast("Sauvegarde automatique réactivée"); } else majEtatSauvegarde();
  }
  function restaurerPaquet(p) {
    if (!p || p.format !== "riftdex-sauvegarde" || !p.donnees) throw new Error("format");
    for (const k of CLES_SAUVEGARDE) if (p.donnees[k]) localStorage.setItem(k, JSON.stringify(p.donnees[k]));
    location.reload();
  }
  function blocSauvegarde() {
    const fs = !!window.showSaveFilePicker;
    return `<section class="sauv-auto" id="sauvAuto" aria-label="Sauvegarde automatique">
      <h2>Sauvegarde automatique</h2>
      <p class="chapeau">Collection, albums, decks, liste de souhaits et Pack Vault sont copiés dans ce navigateur à chaque changement (40 dernières versions).${fs ? " Choisissez aussi un fichier sur votre ordinateur, par exemple dans un dossier OneDrive : il sera réécrit automatiquement." : ""}</p>
      <p id="etatSauv" class="etat-sauv"></p>
      <div class="sauvegarde">
        ${fs ? `<button type="button" id="choisirSauv">${SAUV.fichier ? "Changer de fichier" : "Choisir un fichier de sauvegarde"}</button><button type="button" id="reactiverSauv" hidden>Réactiver la sauvegarde dans le fichier</button>` : ""}
        <button type="button" id="voirCopies">Restaurer une version précédente</button>
      </div>
      <div id="listeCopies"></div></section>`;
  }
  function majEtatSauvegarde() {
    const el = document.getElementById("etatSauv");
    if (!el) return;
    const r = document.getElementById("reactiverSauv");
    if (SAUV.fichier && SAUV.permis) el.innerHTML = `<span class="ok-sauv">●</span> Fichier « ${esc(SAUV.fichier.name)} » à jour${SAUV.derniere ? " à " + SAUV.derniere.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : ""}.`;
    else if (SAUV.fichier) el.innerHTML = `<span class="ko-sauv">●</span> ${esc(SAUV.erreur || `Le navigateur demande votre accord pour réécrire « ${SAUV.fichier.name} » après chaque redémarrage.`)}`;
    else el.textContent = "Copies dans le navigateur actives. Aucun fichier choisi.";
    if (r) r.hidden = !(SAUV.fichier && !SAUV.permis);
  }
  function brancherSauvegarde() {
    const bloc = document.getElementById("sauvAuto");
    if (!bloc) return;
    majEtatSauvegarde();
    bloc.addEventListener("click", async (e) => {
      if (e.target.id === "choisirSauv") choisirFichierSauvegarde();
      if (e.target.id === "reactiverSauv") reactiverSauvegarde();
      if (e.target.id === "voirCopies") {
        let copies = [];
        try { copies = (await BDD.liste()).sort((a, b) => b.date.localeCompare(a.date)); } catch (err) { /* indisponible */ }
        document.getElementById("listeCopies").innerHTML = copies.length ? `<ul class="copies">${copies.map((c) => {
          const d = JSON.parse(c.texte).donnees, col = d["riftdex-collection-v1"];
          const nb = col ? Object.values(col.cartes).reduce((t, x) => t + x.n + x.f, 0) : 0;
          return `<li><span>${new Date(c.date).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}</span><span>${nb.toLocaleString("fr-FR")} cartes, ${(d["riftdex-decks-v1"]?.decks || []).length} decks</span><button type="button" data-restaurer="${esc(c.date)}">Restaurer</button></li>`;
        }).join("")}</ul>` : '<p class="vide">Aucune copie pour l\'instant.</p>';
      }
      const b = e.target.closest("[data-restaurer]");
      if (b && confirm("Remplacer vos données actuelles par cette version ? Une copie de l'état actuel est gardée.")) {
        const c = (await BDD.liste()).find((x) => x.date === b.dataset.restaurer);
        if (!c) { toast("Cette version n'existe plus"); return; }
        await faireSauvegarde(true);
        restaurerPaquet(JSON.parse(c.texte));
      }
    });
  }

  function introuvable() {
    app.innerHTML = '<p class="vide conteneur">Cette page n\'existe pas. <a href="#/">Revenir aux extensions</a></p>';
  }

  /* ---------- Routeur ---------- */
  function route() {
    // Ancienne adresse du Pack Vault : les liens déjà partagés et les favoris continuent de marcher.
    if (/^#\/gacha(?=$|[?/])/.test(location.hash)) history.replaceState(null, "", location.hash.replace("gacha", "pack-vault"));
    const h = location.hash.replace(/^#\/?/, "");
    const [chemin, qs] = h.split("?");
    const params = new URLSearchParams(qs || "");
    const [page, arg] = chemin.split("/").map(decodeURIComponent);
    const TITRES = { promos: "Promos et coffrets", recherche: "Recherche", collection: "Ma collection", "pack-vault": "Pack Vault", deck: "Decks", statistiques: "Statistiques" };
    const titre = page === "set" ? SETS.get(arg)?.nom : TITRES[page];
    document.title = titre ? `${titre} : Riftdex` : "Riftdex : toutes les cartes Riftbound";
    document.documentElement.classList.toggle("autre-page", !!page);
    app.onclick = null;
    if (!page) accueil();
    else if (page === "set") pageSet(arg, params);
    else if (page === "carte") pageCarte(idActuel(arg));
    else if (page === "promos") pagePromos(params);
    else if (page === "recherche") pageRecherche(params);
    else if (page === "collection") { if (window.RIFTBOUND_HISTO === undefined) { app.innerHTML = '<p class="vide conteneur">Chargement…</p>'; chargerHisto().then(() => { if (location.hash.startsWith("#/collection")) route(); }); return; } pageCollection(params); }
    else if (page === "pack-vault") pageGacha(params);
    else if (page === "deck") (arg ? pageDeck(arg, params) : pageDecks());
    else if (page === "souhaits") pageSouhaits();
    else if (page === "statistiques") pageStats();
    else introuvable();
    window.scrollTo(0, 0);
  }
  // Onglet resté ouvert pendant une mise à jour du site : au retour sur l'onglet, on compare les versions,
  // et le changement de page suivant recharge tout (prix compris). Jamais au milieu d'une action.
  const VERSION_PAGE = (document.querySelector('script[src*="assets/app"]')?.src.match(/v=(\w+)/) || [])[1];
  let versionPerimee = false, derniereVerif = Date.now();
  document.addEventListener("visibilitychange", async () => {
    if (document.hidden || versionPerimee || !location.protocol.startsWith("http") || Date.now() - derniereVerif < 60000) return;
    derniereVerif = Date.now();
    try {
      const page = await (await fetch("index.html", { cache: "no-store" })).text();
      const v = (page.match(/app\.js\?v=(\w+)/) || [])[1];
      versionPerimee = !!v && v !== VERSION_PAGE;
    } catch (e) { /* hors ligne */ }
  });
  window.addEventListener("hashchange", () => { if (versionPerimee) location.reload(); else route(); });
  // Fiche carte : flèches du clavier et glissé du doigt pour passer à la carte voisine.
  const carteVoisine = (sens) => {
    const a = location.hash.startsWith("#/carte/") && document.querySelector(`.voisines a[data-sens="${sens}"]`);
    if (a) { location.hash = a.getAttribute("href"); return true; }
    return false;
  };
  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !location.hash.startsWith("#/carte/")) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "ArrowLeft" && carteVoisine("prec")) e.preventDefault();
    if (e.key === "ArrowRight" && carteVoisine("suiv")) e.preventDefault();
  });
  let doigt = null;
  app.addEventListener("touchstart", (e) => {
    doigt = location.hash.startsWith("#/carte/") && e.touches.length === 1 && !e.target.closest(".graphe, input, select, textarea, .prix table")
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
  }, { passive: true });
  app.addEventListener("touchend", (e) => {
    if (!doigt) return;
    const t = e.changedTouches[0], dx = t.clientX - doigt.x, dy = t.clientY - doigt.y;
    if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) * 0.5 && Date.now() - doigt.t < 800) carteVoisine(dx < 0 ? "suiv" : "prec");
    doigt = null;
  }, { passive: true });
  document.getElementById("rechercheRapide").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("champRapide").value.trim();
    location.hash = "#/recherche" + (q ? "?q=" + encodeURIComponent(q) : "");
  });
  localStorage.removeItem("riftdex-table-v1"); // ancienne table d'entraînement, retirée
  majNav();
  route();
  initSauvegarde();
  { const a = alertesSouhaits(); if (a.length) setTimeout(() => toast(a.length === 1 ? `${a[0].c.nom} est sous votre prix d'alerte` : `${a.length} cartes de votre liste sont sous votre prix d'alerte`), 900); }
})();
