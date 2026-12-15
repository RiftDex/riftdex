/* Riftdex : affichage des cartes Riftbound à partir de data/data.js */
(function () {
  "use strict";
  const D = window.RIFTBOUND;
  const app = document.getElementById("app");
  if (!D) {
    app.innerHTML = '<p class="vide">Données introuvables. Lancez <code>python scripts/mettre-a-jour.py</code>.</p>';
    return;
  }

  const SETS = new Map(D.sets.map((s) => [s.id, s]));
  const CARTES = D.cartes;
  const PAR_ID = new Map(CARTES.map((c) => [c.id, c]));
  const PAR_SET = new Map();
  for (const c of CARTES) {
    if (!PAR_SET.has(c.set)) PAR_SET.set(c.set, []);
    PAR_SET.get(c.set).push(c);
  }
  const ORDRE_DOMAINES = ["fury", "calm", "mind", "body", "chaos", "order"];
  const ORDRE_RARETE = ["common", "uncommon", "rare", "epic", "showcase", "promo"];
  const LIBELLE_VARIANTE = { "hors-série": "Hors-série", signature: "Signature", "alt-art": "Alt-art", promo: "Promo", "autre version": "Autre version" };
  const PAGE = 120;
  const EUR = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
  const eur = (v) => (v === null || v === undefined ? "–" : EUR.format(v));
  // Prix de référence affiché sur les vignettes : tendance normale, sinon tendance foil.
  const prixRef = (c) => (c.prix ? c.prix.tendance ?? c.prix.tendance_foil ?? null : null);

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
    const sfx = finition === "f" ? "_foil" : "";
    const a = p[(mesure === "moyenne" ? "moyenne_30j" : "tendance") + sfx];
    const b = p[(mesure === "moyenne" ? "tendance" : "moyenne_30j") + sfx];
    return a ?? b ?? 0;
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
    (c.prix.tendance_foil != null || c.prix.moyenne_30j_foil != null);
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
  const tourne = (c, url) => (c.orientation === "landscape" && /744x10(39|40)/.test(url || c.image || "") ? ' class="tourne"' : "");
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
      <div class="legende"><span class="num">${esc(String(c.numero).padStart(3, "0"))}</span><span class="nom">${esc(c.nom)}</span>${prixRef(c) !== null ? `<span class="prix-mini">${eur(prixRef(c))}</span>` : ""}</div></a>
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
  function accueil() {
    menuActif("");
    const ext = D.sets.filter((s) => s.categorie === "extension");
    const pro = D.sets.filter((s) => s.categorie === "promo").sort((a, b) => a.ordre - b.ordre);
    const nb = (id) => (PAR_SET.get(id) || []).length;
    const nbPromos = pro.reduce((t, s) => t + nb(s.id), 0);
    // Extensions de la plus récente à la plus ancienne : la première s'ouvre par défaut.
    const ordre = ["RAD", "VEN", "UNL", "SFD", "OGN", "OGS"];
    ext.sort((a, b) => (ordre.indexOf(a.id) + 99) % 99 - (ordre.indexOf(b.id) + 99) % 99);
    app.innerHTML = `<section class="ouverture conteneur">
        <h1>Toutes les cartes Riftbound, extension par extension</h1>
        <p>Parcourez les ${CARTES.length.toLocaleString("fr-FR")} cartes du jeu de cartes League of Legends, des Origines à Radiance, avec toutes les promos et cartes de coffrets.</p>
        <div class="faille">${ext.map((s, i) => `<a class="portail" style="--i:${i}" href="${lienSet(s.id)}">
            <img src="${esc(taille(s.image, 1400))}" alt="" ${i > 2 ? 'loading="lazy"' : ""}>
            <span class="sigle">${esc(s.id)}</span>
            <span class="nom"><h3>${esc(s.nom)}</h3><p>${s.nb_officiel ? s.nb_officiel + " cartes, " : ""}${nb(s.id)} versions au total</p></span>
          </a>`).join("")}</div>
        <div class="bilan"><span><b>${CARTES.length.toLocaleString("fr-FR")}</b>cartes et variantes</span><span><b>${ext.length}</b>extensions</span><span><b>${nbPromos}</b>cartes promo</span></div>
      </section>
      <section class="conteneur">
        <h2>Promos et coffrets</h2>
        <p class="chapeau">Proving Grounds, Nexus Night, coffrets (K/DA, Secret Garden, T1), Project K et légendes promotionnelles.</p>
        <div class="promos-rangee">${pro.map((s) => `<a class="bandeau" href="${lienSet(s.id)}">
            <img src="${esc(taille(s.image, 900))}" alt="" loading="lazy">
            <div><h3>${esc(s.nom.split(" : ")[0])}</h3><p>${s.nom.includes(" : ") ? esc(s.nom.split(" : ")[1]) + ", " : ""}${nb(s.id)} cartes</p></div></a>`).join("")}</div>
      </section>`;
  }

  // Liste filtrable, utilisée par les pages Set, Promos et Recherche.
  function listeFiltrable(titreHtml, base, params, route, options) {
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
      n: PAGE,
    };
    const types = [...new Set(base.flatMap((c) => c.type))].sort();
    const rars = [...new Map(base.filter((c) => c.rarete_id).map((c) => [c.rarete_id, c.rarete])).entries()]
      .sort((a, b) => ORDRE_RARETE.indexOf(a[0]) - ORDRE_RARETE.indexOf(b[0]));
    const doms = ORDRE_DOMAINES.filter((d) => D.icones.domaines[d]);
    const vars = [...new Set(base.map((c) => c.variante))];

    app.innerHTML = `${titreHtml}
      <div class="conteneur">
      <div class="filtres" role="group" aria-label="Filtres">
        <input type="search" id="fQ" placeholder="Filtrer…" value="${esc(etat.q)}" aria-label="Filtrer par texte">
        <div class="domaines-filtre" aria-label="Domaines">${doms.map((d) => `<button type="button" data-dom="${d}" style="--dom:${DOM_VAR(d)}" aria-pressed="${etat.dom.includes(d)}" aria-label="Domaine ${esc(NOM_DOM[d] || d)}" title="${esc(NOM_DOM[d] || d)}">${ico("domaines", d)}</button>`).join("")}</div>
        <label>Type <select id="fType"><option value="">Tous</option>${types.map((t) => `<option ${t === etat.type ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
        <label>Rareté <select id="fRar"><option value="">Toutes</option>${rars.map(([id, l]) => `<option value="${id}" ${id === etat.rar ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        ${options.choixSet ? `<label>Set <select id="fSet"><option value="">Tous</option>${D.sets.map((s) => `<option value="${s.id}" ${s.id === etat.set ? "selected" : ""}>${esc(s.nom)}</option>`).join("")}</select></label>` : ""}
        ${vars.length > 1 ? `<label>Version <select id="fVar"><option value="">Toutes</option>${vars.map((v) => `<option value="${v}" ${v === etat.var ? "selected" : ""}>${esc(LIBELLE_VARIANTE[v] || "Standard")}</option>`).join("")}</select></label>` : ""}
        <div class="rapide">
          <button type="button" id="fRapide" aria-pressed="${RAPIDE.actif}">Ajout rapide</button>
          <span class="rapide-options" ${RAPIDE.actif ? "" : "hidden"}>
            <select id="fFinition" aria-label="Finition ajoutée"><option value="n">Normale</option><option value="f" ${RAPIDE.finition === "f" ? "selected" : ""}>Foil</option></select>
            <select id="fAlbum" aria-label="Album"><option value="">Sans album</option>${COL.albums.map((a) => `<option value="${esc(a.id)}" ${a.id === RAPIDE.album ? "selected" : ""}>${esc(a.nom)}</option>`).join("")}</select>
          </span>
        </div>
        <label>Trier <select id="fTri"><option value="">Par numéro</option><option value="prix-desc" ${etat.tri === "prix-desc" ? "selected" : ""}>Prix décroissant</option><option value="prix-asc" ${etat.tri === "prix-asc" ? "selected" : ""}>Prix croissant</option><option value="nom" ${etat.tri === "nom" ? "selected" : ""}>Nom</option>${options.collection ? `<option value="valeur" ${etat.tri === "valeur" ? "selected" : ""}>Valeur possédée</option>` : ""}</select></label>
        <div class="vue" role="group" aria-label="Affichage"><button type="button" data-vue="grille" aria-pressed="${etat.vue === "grille"}">Grille</button><button type="button" data-vue="liste" aria-pressed="${etat.vue === "liste"}">Liste</button></div>
      </div>
      <p class="compteur" id="compteur" aria-live="polite"></p>
      <div id="resultats"></div></div>`;

    const res = document.getElementById("resultats");
    const compteur = document.getElementById("compteur");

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
      const h = "#/" + route + (p.toString() ? "?" + p : "");
      history.replaceState(null, "", h);
    }

    function rendu() {
      const mots = norm(etat.q).split(/\s+/).filter(Boolean);
      const liste = base.filter((c) =>
        (!mots.length || mots.every((m) => INDEX.get(c.id).includes(m))) &&
        (!etat.dom.length || etat.dom.every((d) => c.domaines_id.includes(d))) &&
        (!etat.type || c.type.includes(etat.type)) &&
        (!etat.rar || c.rarete_id === etat.rar) &&
        (!etat.set || c.set === etat.set) &&
        (!etat.var || c.variante === etat.var));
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

    const maj = () => { etat.n = PAGE; majUrl(); rendu(); };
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
    const encart = `<dl class="master-set">
        <div><dt>Master set</dt><dd>${eur(master)}</dd><span>${exemplaires.toLocaleString("fr-FR")} exemplaires : toutes les versions, en normale et en foil</span></div>
        ${!promo ? `<div><dt>Set de base</dt><dd>${eur(base)}</dd><span>une version standard de chaque carte</span></div>` : ""}
      </dl>${sansPrix ? `<p class="master-note">${sansPrix} carte${sansPrix > 1 ? "s" : ""} sans prix sur Cardmarket, non comptée${sansPrix > 1 ? "s" : ""}. Prix de référence (tendance) Cardmarket.</p>` : `<p class="master-note">Prix de référence (tendance) Cardmarket.</p>`}`;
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
    listeFiltrable(`<section class="entete-simple conteneur"><h1>Recherche</h1><p>Cherchez par nom, texte de carte, illustrateur ou tag, puis affinez avec les filtres.</p></section>`,
      CARTES, params, "recherche", { choixSet: true });
    document.getElementById("fQ").focus();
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
          ${prec ? `<a href="${lienCarte(prec)}">← ${num(prec)} ${esc(prec.nom)}</a>` : "<span></span>"}
          ${suiv ? `<a href="${lienCarte(suiv)}">${num(suiv)} ${esc(suiv.nom)} →</a>` : "<span></span>"}
        </nav>
        <article class="fiche">
          <div class="visuel${pays}">${c.image ? (tourne(c) ? `<div class="cadre-paysage"><img${tourne(c)} src="${esc(c.image)}" alt="${esc(c.nom)}"></div>` : `<img src="${esc(c.image)}" alt="${esc(c.nom)}">`) : imageStandard(c) ? `<div class="avec-bandeau"><img src="${esc(imageStandard(c))}" alt="${esc(c.nom)}, illustration de la version standard"><span class="bandeau-standard">Visuel de la version standard, pas de cette promo</span></div>` : `<div class="sans-image grand"><b>${esc(c.nom)}</b><small>Visuel de cette version non publié</small></div>`}
            ${!c.image && imageStandard(c) ? `<p class="note-langue">Aucune source publique ne montre encore le visuel de cette promo : l'image ci-dessus est celle de la version standard.</p>` : ""}
            ${c.image ? `<a href="${esc(c.image)}" target="_blank" rel="noopener">Ouvrir l'image en taille réelle</a>` : ""}</div>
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
            ${c.texte ? `<div class="texte-carte">${texteCarte(c.texte)}</div>` : ""}
            ${c.effet ? `<div class="texte-carte"><strong>Effet : </strong>${texteCarte(c.effet)}</div>` : ""}
            ${c.texte || c.effet ? '<p class="note-langue">Texte en anglais, comme sur la galerie officielle française.</p>' : ""}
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
    const ligne = (nom, t, m, b) => (t === null && m === null ? "" :
      `<tr><th scope="row">${nom}</th><td>${eur(t)}</td><td>${eur(m)}</td><td>${eur(b)}</td></tr>`);
    const lignes = ligne("Normale", p.tendance, p.moyenne_30j, p.prix_bas) + ligne("Foil", p.tendance_foil, p.moyenne_30j_foil, p.prix_bas_foil);
    return `<section class="prix" aria-label="Prix Cardmarket">
      <table><thead><tr><th></th><th>Tendance</th><th>Moyenne 30 jours</th><th>Prix le plus bas</th></tr></thead>
      <tbody>${lignes || '<tr><td colspan="4">Aucune vente récente.</td></tr>'}</tbody></table>
      <p>Prix Cardmarket du ${D.prix_du ? new Date(D.prix_du).toLocaleDateString("fr-FR") : "jour"}, toutes langues confondues${p.appariement ? ", version estimée parmi plusieurs impressions" : ""}. <a href="${esc(p.url)}" target="_blank" rel="noopener">Voir les offres sur Cardmarket</a></p>
    </section>`;
  }

  /* ---------- Gacha : ouverture de boosters virtuels ---------- */
  // Composition officielle (galerie Riot, « Collectability in Riftbound: Origins ») :
  // 7 communes, 3 peu communes, 2 rares ou mieux, 1 foil, 1 rune. Épique : 1 booster sur 4 environ ;
  // alt-art : 2 par boîte de 24 ; hors-série : 1 pour 3 boîtes ; signature : 1 hors-série sur 10.
  const CLE_GACHA = "riftdex-gacha-v1";
  const GACHA = (() => {
    try {
      const d = JSON.parse(localStorage.getItem(CLE_GACHA));
      if (d && d.cartes) return Object.assign({ ouverts: {}, meilleure: null }, d);
    } catch (e) { /* rien d'enregistré */ }
    return { cartes: {}, ouverts: {}, meilleure: null };
  })();
  const sauverGacha = () => { localStorage.setItem(CLE_GACHA, JSON.stringify(GACHA)); sauvegardeAuto(); };
  const P_EPIQUE = 1 - Math.sqrt(0.75), P_ALT = 2 / 24, P_HORS = 1 / 72, P_SIGN = 0.1, P_RUNE_ALT = 1 / 36;
  const FOIL_RARETE = [["common", 0.55], ["uncommon", 0.28], ["rare", 0.13], ["epic", 0.04]];
  const reserves = {};
  function reserve(sid) {
    if (reserves[sid]) return reserves[sid];
    const s = SETS.get(sid), l = (PAR_SET.get(sid) || []).filter((c) => c.source !== "cardmarket" && c.image);
    const rune = (c) => c.type.includes("Rune");
    const std = (r) => l.filter((c) => c.variante === "standard" && c.rarete_id === r && !rune(c));
    const r = {
      common: std("common"), uncommon: std("uncommon"), rare: std("rare"), epic: std("epic"),
      alt: l.filter((c) => c.variante === "hors-série" && c.numero <= s.nb_officiel && !rune(c)),
      hors: l.filter((c) => c.variante === "hors-série" && c.numero > s.nb_officiel && !rune(c)),
      signature: l.filter((c) => c.variante === "signature"),
      rune: l.filter((c) => rune(c) && c.variante === "standard"),
      runeAlt: l.filter((c) => rune(c) && c.variante !== "standard"),
    };
    if (!r.rune.length) r.rune = r.runeAlt.length ? r.runeAlt : l.filter(rune);
    return (reserves[sid] = r);
  }
  const SETS_GACHA = D.sets.filter((s) => s.categorie === "extension" && reserve(s.id).common.length && reserve(s.id).rare.length);
  const tirer = (l) => l[Math.floor(Math.random() * l.length)];
  function booster(sid) {
    const r = reserve(sid), cartes = [];
    const pousser = (c, foil, rang) => c && cartes.push({ c, foil, rang });
    for (let i = 0; i < 7; i++) pousser(tirer(r.common), false, 0);
    for (let i = 0; i < 3; i++) pousser(tirer(r.uncommon), false, 1);
    for (let i = 0; i < 2; i++) pousser(Math.random() < P_EPIQUE && r.epic.length ? tirer(r.epic) : tirer(r.rare), false, 2);
    // Une carte spéciale remplace parfois le second emplacement rare.
    const x = Math.random();
    let speciale = null;
    if (x < P_HORS) speciale = Math.random() < P_SIGN && r.signature.length ? tirer(r.signature) : tirer(r.hors);
    else if (x < P_HORS + P_ALT) speciale = tirer(r.alt);
    if (speciale) cartes[11] = { c: speciale, foil: false, rang: 4 };
    let t = Math.random(), rar = "common";
    for (const [k, p] of FOIL_RARETE) { if (t < p) { rar = k; break; } t -= p; }
    pousser(tirer(r[rar].length ? r[rar] : r.common), true, 3);
    pousser(Math.random() < P_RUNE_ALT && r.runeAlt.length ? tirer(r.runeAlt) : tirer(r.rune), false, 0);
    return cartes.filter((x) => x && x.c);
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
    sauverGacha();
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

  function pageGacha(params) {
    menuActif("gacha");
    const sid = SETS.has(params.get("set")) && SETS_GACHA.some((s) => s.id === params.get("set")) ? params.get("set") : SETS_GACHA[0].id;
    const s = SETS.get(sid);
    app.innerHTML = `<section class="banniere"><img src="${esc(taille(s.image, 1800))}" alt="">
      <div class="conteneur"><h1>Gacha</h1><p>Ouvrez des boosters virtuels de chaque extension. Les cartes obtenues rejoignent votre collection Gacha, séparée de votre vraie collection.</p></div></section>
      <div class="conteneur">
        <nav class="onglets" aria-label="Extension du booster">${SETS_GACHA.map((x) => `<a href="#/gacha?set=${x.id}" ${x.id === sid ? 'aria-current="page"' : ""}>${esc(x.nom)}</a>`).join("")}</nav>
        <div class="comptoir">
          <div class="paquet${s.booster ? " officiel" : ""}" aria-hidden="true">${visuelBooster(s, 500)}${s.booster ? "" : `<span>${esc(s.nom)}</span><small>14 cartes</small>`}</div>
          <div class="comptoir-texte">
            <h2>Booster ${esc(s.nom)}</h2>
            <p>7 communes, 3 peu communes, 2 rares ou mieux, 1 foil et 1 rune. Une épique tous les 4 boosters environ, une illustration alternative tous les 12, une hors-série tous les 72.</p>
            <div class="boutons-gacha">
              <button type="button" class="bouton-principal" id="ouvrir1">Ouvrir un booster</button>
              <button type="button" class="bouton-second" id="ouvrir10">Ouvrir 10 boosters</button>
              ${boutonSon()}
            </div>
            <p class="petit">${(GACHA.ouverts[sid] || 0).toLocaleString("fr-FR")} boosters ${esc(s.nom)} ouverts.</p>
          </div>
        </div>
        <div id="tirage"></div>
        <h2>Ma collection Gacha</h2>
        <div id="statsGacha"></div>
        <div id="colGacha"></div>
        <p class="sauvegarde"><button type="button" id="resetGacha" class="danger">Réinitialiser la collection Gacha</button></p>
      </div>`;
    afficherColGacha(sid);
    document.getElementById("ouvrir1").addEventListener("click", () => ouvrir(sid, 1));
    document.getElementById("ouvrir10").addEventListener("click", () => ouvrir(sid, 10));
    const r = document.getElementById("resetGacha");
    r.addEventListener("click", () => {
      if (!r.dataset.confirme) { r.dataset.confirme = "1"; r.textContent = "Confirmer : effacer toutes les cartes Gacha"; return; }
      GACHA.cartes = {}; GACHA.ouverts = {}; GACHA.meilleure = null; sauverGacha(); route();
    });
  }

  function statsGacha(sid) {
    const t = totauxGacha(Object.keys(GACHA.cartes));
    const nbBoosters = Object.values(GACHA.ouverts).reduce((a, b) => a + b, 0);
    const meilleure = GACHA.meilleure && PAR_ID.get(GACHA.meilleure.id);
    document.getElementById("statsGacha").innerHTML = `<dl class="chiffres-col">
          <div><dt>Valeur virtuelle</dt><dd>${eur(t.valeur)}</dd></div>
          <div><dt>Boosters ouverts</dt><dd>${nbBoosters.toLocaleString("fr-FR")}</dd></div>
          <div><dt>Cartes</dt><dd>${t.cartes.toLocaleString("fr-FR")}</dd></div>
          <div><dt>Dont foil</dt><dd>${t.foils.toLocaleString("fr-FR")}</dd></div>
          ${meilleure ? `<div><dt>Meilleur tirage</dt><dd><a href="${lienCarte(meilleure)}">${esc(meilleure.nom)}</a>${GACHA.meilleure.foil ? " foil" : ""}, ${eur(GACHA.meilleure.valeur)}</dd></div>` : ""}
        </dl>
        <div class="completion">${SETS_GACHA.map((x) => {
          const base = (PAR_SET.get(x.id) || []).filter((c) => c.variante === "standard" && c.source !== "cardmarket");
          const eu = base.filter((c) => GACHA.cartes[c.id]).length;
          const pct = base.length ? Math.round((eu / base.length) * 100) : 0;
          return `<a href="#/gacha?set=${x.id}#col" class="barre-set ${x.id === sid ? "active" : ""}"><span>${esc(x.nom)}</span><span class="jauge"><i style="width:${pct}%"></i></span><span>${eu} / ${base.length}</span></a>`;
        }).join("")}</div>`;
  }

  // Filtres de la collection Gacha (gardés pendant la visite).
  const GFILTRE = { q: "", dom: [], type: "", rar: "", var: "", fin: "", tri: "", tout: false };
  function afficherColGacha(sid) {
    statsGacha(sid);
    const zone = document.getElementById("colGacha");
    const base = (GFILTRE.tout ? CARTES.filter((c) => SETS_GACHA.some((x) => x.id === c.set)) : (PAR_SET.get(sid) || [])).filter((c) => GACHA.cartes[c.id]);
    if (!base.length && !GFILTRE.tout) { zone.innerHTML = `<p class="vide">Aucune carte ${esc(SETS.get(sid).nom)} pour l'instant. Ouvrez un booster pour commencer.</p>`; return; }
    const types = [...new Set(base.flatMap((c) => c.type))].sort();
    const rars = [...new Map(base.filter((c) => c.rarete_id).map((c) => [c.rarete_id, c.rarete])).entries()].sort((x, y) => ORDRE_RARETE.indexOf(x[0]) - ORDRE_RARETE.indexOf(y[0]));
    const vars = [...new Set(base.map((c) => c.variante))];
    const doms = ORDRE_DOMAINES.filter((d) => D.icones.domaines[d]);
    const sel = (v, x) => (v === x ? "selected" : "");
    zone.innerHTML = `<div class="filtres filtres-gacha" role="group" aria-label="Filtrer ma collection Gacha">
        <input type="search" id="gQ" placeholder="Filtrer…" value="${esc(GFILTRE.q)}" aria-label="Filtrer par texte">
        <div class="domaines-filtre" aria-label="Domaines">${doms.map((d) => `<button type="button" data-gdom="${d}" style="--dom:${DOM_VAR(d)}" aria-pressed="${GFILTRE.dom.includes(d)}" aria-label="Domaine ${esc(NOM_DOM[d] || d)}" title="${esc(NOM_DOM[d] || d)}">${ico("domaines", d)}</button>`).join("")}</div>
        <label>Type <select id="gType"><option value="">Tous</option>${types.map((t) => `<option ${sel(t, GFILTRE.type)}>${esc(t)}</option>`).join("")}</select></label>
        <label>Rareté <select id="gRar"><option value="">Toutes</option>${rars.map(([id, l]) => `<option value="${id}" ${sel(id, GFILTRE.rar)}>${esc(l)}</option>`).join("")}</select></label>
        ${vars.length > 1 ? `<label>Version <select id="gVar"><option value="">Toutes</option>${vars.map((v) => `<option value="${v}" ${sel(v, GFILTRE.var)}>${esc(LIBELLE_VARIANTE[v] || "Standard")}</option>`).join("")}</select></label>` : ""}
        <label>Finition <select id="gFin"><option value="">Toutes</option><option value="f" ${sel("f", GFILTRE.fin)}>Foil</option><option value="n" ${sel("n", GFILTRE.fin)}>Normale</option><option value="d" ${sel("d", GFILTRE.fin)}>Doublons</option></select></label>
        <label>Trier <select id="gTri"><option value="">Par numéro</option><option value="prix" ${sel("prix", GFILTRE.tri)}>Valeur décroissante</option><option value="qte" ${sel("qte", GFILTRE.tri)}>Quantité</option><option value="nom" ${sel("nom", GFILTRE.tri)}>Nom</option></select></label>
        <label class="case"><input type="checkbox" id="gTout" ${GFILTRE.tout ? "checked" : ""}> Toutes les extensions</label>
      </div>
      <p class="compteur" id="gCompteur" aria-live="polite"></p>
      <div id="gGrille"></div>`;
    const valeurG = (c) => { const e = GACHA.cartes[c.id]; return e.n * prixUnitaire(c, "n", "tendance") + e.f * prixUnitaire(c, "f", "tendance"); };
    function rendu() {
      const q = norm(GFILTRE.q);
      let l = base.filter((c) => {
        const e = GACHA.cartes[c.id];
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
      if (GFILTRE.tri === "prix") l = l.slice().sort((x, y) => valeurG(y) - valeurG(x));
      else if (GFILTRE.tri === "qte") l = l.slice().sort((x, y) => (GACHA.cartes[y.id].n + GACHA.cartes[y.id].f) - (GACHA.cartes[x.id].n + GACHA.cartes[x.id].f));
      else if (GFILTRE.tri === "nom") l = l.slice().sort((x, y) => x.nom.localeCompare(y.nom));
      const total = l.reduce((t, c) => t + valeurG(c), 0);
      document.getElementById("gCompteur").textContent = `${l.length} carte${l.length > 1 ? "s" : ""} différente${l.length > 1 ? "s" : ""}, valeur ${eur(total)}`;
      document.getElementById("gGrille").innerHTML = l.length ? `<div class="grille">${l.map((c) => {
        const e = GACHA.cartes[c.id];
        return `<div class="bloc-carte hors-rapide"><a class="vignette${c.orientation === "landscape" ? " paysage" : ""}" href="${lienCarte(c)}"><div class="img"><span class="possede-badge">×${e.n + e.f}${e.f ? " · " + e.f + " foil" : ""}</span><img${tourne(c)} src="${esc(taille(c.image, 360))}" alt="${esc(c.nom)}" loading="lazy"></div>
          <div class="legende"><span class="num">${esc(String(c.numero).padStart(3, "0"))}</span><span class="nom">${esc(c.nom)}</span>${prixRef(c) !== null ? `<span class="prix-mini">${eur(prixRef(c))}</span>` : ""}</div></a></div>`;
      }).join("")}</div>` : '<p class="vide">Aucune carte de votre collection Gacha ne correspond à ces filtres.</p>';
    }
    const brancher = (id, cle, ev = "change") => { const x = document.getElementById(id); if (x) x.addEventListener(ev, (e) => { GFILTRE[cle] = e.target.value; rendu(); }); };
    brancher("gQ", "q", "input"); brancher("gType", "type"); brancher("gRar", "rar"); brancher("gVar", "var"); brancher("gFin", "fin"); brancher("gTri", "tri");
    document.getElementById("gTout").addEventListener("change", (e) => { GFILTRE.tout = e.target.checked; afficherColGacha(sid); });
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
      tension() { note(55, { duree: 0.7, vol: 0.25, type: "sawtooth", glisse: 2.2, attaque: 0.3 }); souffle({ duree: 0.7, de: 150, a: 900, q: 3, vol: 0.2, attaque: 0.4 }); },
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
      presage(niveau) {
        const d = niveau === "signee" ? 1.9 : 1.4;
        note(41.2, { duree: d, vol: 0.3, type: "sawtooth", glisse: 3, attaque: d * 0.8 });
        note(82.4, { duree: d, vol: 0.12, type: "square", glisse: 3, attaque: d * 0.8 });
        souffle({ duree: d, de: 100, a: 3000, q: 6, vol: 0.25, attaque: d * 0.85 });
        if (niveau === "signee") for (let i = 0; i < 10; i++) note(880 * Math.pow(2, i / 6), { duree: 0.25, vol: 0.03, type: "triangle", retard: i * (d / 10) });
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
  const palierTirage = (l) => l.reduce((m, x) => PALIERS.indexOf(palierCarte(x)) > PALIERS.indexOf(m) ? palierCarte(x) : m, "normal");

  function sceneBooster(s, nb, tirages) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
    const niveau = palierTirage(tirages);
    const CONSIGNE = { normal: "Cliquez sur le booster pour le déchirer", epique: "Ce booster brille d'une lueur dorée… Cliquez pour le déchirer",
      showcase: "Une énergie étrange émane de ce booster… Cliquez pour le déchirer", signee: "La Faille elle-même tremble… Cliquez pour le déchirer" };
    const NB_ETINCELLES = { normal: 40, epique: 60, showcase: 90, signee: 130 }[niveau];
    const el = document.createElement("div");
    el.className = "scene-booster niveau-" + niveau;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Ouverture du booster " + s.nom);
    const piece = (cls, clip) => `<span class="${cls}" style="clip-path:${clip}">${visuelBooster(s, 900)}<i class="reflet"></i><i class="holo"></i></span>`;
    el.innerHTML = `<div class="soleil"></div><div class="halo"></div>
      ${niveau === "signee" ? `<div class="paillettes">${Array.from({ length: 60 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;--d:${(2 + Math.random() * 3).toFixed(2)}s;--r:${(Math.random() * 3).toFixed(2)}s;--h:${Math.floor(Math.random() * 360)}"></i>`).join("")}</div>` : ""}
      <div class="flash"></div>
      <div class="pack-sol"><div class="ombre"></div>
        <div class="pack3d"><div class="pack-flotte"><button type="button" class="pack-incl" aria-label="Déchirer le booster">
          <span class="aura"></span>
          <span class="rayon"></span>
          <span class="cartes-sortantes">${Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</span>
          ${piece("pack-bas", CLIP_BAS)}${piece("pack-haut", CLIP_HAUT)}
          <span class="pack-dos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 16 16 30 3 16Z" fill="none" stroke="#d9b46a" stroke-width="1.2"/><path d="M16 8 23 16 16 24 9 16Z" fill="#8a7bff"/></svg></span>
          <span class="etincelles">${Array.from({ length: NB_ETINCELLES }, () => {
            const a = niveau === "normal" ? Math.random() * Math.PI - Math.PI : Math.random() * Math.PI * 2, d = (120 + Math.random() * 260) * (niveau === "signee" ? 1.8 : niveau === "showcase" ? 1.4 : 1);
            return `<i style="--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d).toFixed(0)}px;--t:${(500 + Math.random() * 700).toFixed(0)}ms;--z:${(Math.random() * 1.4 + .4).toFixed(2)}"></i>`;
          }).join("")}</span>
          ${nb > 1 ? `<span class="pack-nb">×${nb}</span>` : ""}
        </button></div></div></div>
      <p class="consigne">${CONSIGNE[niveau]}</p>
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
        setTimeout(() => { el.remove(); document.body.classList.remove("scene-ouverte"); }, 450);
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
        if (niveau === "showcase" || niveau === "signee") {
          // Présage : le booster lévite, un soleil de lumière tourne derrière lui.
          el.classList.add("presage");
          SON.jouer("presage", niveau);
          const duree = niveau === "signee" ? 1900 : 1400;
          el.querySelector(".pack-flotte").animate([
            { transform: "translateY(0) rotateY(0)" },
            { transform: "translateY(-30px) rotateY(" + (niveau === "signee" ? 1080 : 360) + "deg) scale(1.08)", offset: .85 },
            { transform: "translateY(-20px) rotateY(" + (niveau === "signee" ? 1080 : 360) + "deg) scale(1.05)" },
          ], { duration: duree, easing: "cubic-bezier(.6,0,.3,1)", fill: "forwards" });
          await attendre(duree - 650);
        } else SON.jouer("tension");
        await attendre(niveau === "epique" ? 900 : 650);
        el.classList.add("dechire");
        SON.jouer("dechirure");
        if (niveau !== "normal") el.animate([{ transform: "translate(0,0)" }, { transform: "translate(-9px,5px)" }, { transform: "translate(8px,-6px)" }, { transform: "translate(-5px,-3px)" }, { transform: "translate(0,0)" }],
          { duration: niveau === "epique" ? 300 : 550, iterations: niveau === "signee" ? 2 : 1 });
        setTimeout(() => SON.jouer("lumiere", niveau), 120);
        haut.animate([
          { transform: "translate3d(0,0,0) rotateZ(0) rotateX(0)", opacity: 1 },
          { transform: "translate3d(46%, -150%, 140px) rotateZ(28deg) rotateX(50deg)", opacity: 1, offset: .55 },
          { transform: "translate3d(120%, -40%, 60px) rotateZ(70deg) rotateX(160deg)", opacity: 0 },
        ], { duration: 1100, easing: "cubic-bezier(.15,.7,.3,1)", fill: "forwards" });
        await attendre(900);
        await attendre({ normal: 0, epique: 300, showcase: 700, signee: 1200 }[niveau]);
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
  const carteTiree = (x, i, cls) => `<button type="button" class="carte-tiree ${cls || ""} t-${palierCarte(x)} rang-${x.rang}${x.foil ? " foil" : ""}${x.c.orientation === "landscape" ? " paysage" : ""}" data-i="${i}" style="--i:${Math.min(i, 40)}" aria-label="Carte face cachée ${i + 1}">
        <span class="face dos"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 16 16 30 3 16Z" fill="none" stroke="#d9b46a" stroke-width="1.5"/><path d="M16 8 23 16 16 24 9 16Z" fill="#8a7bff"/></svg></span>
        <span class="face recto"><img${tourne(x.c)} src="${esc(taille(x.c.image, 400))}" alt="${esc(x.c.nom)}">${x.nouvelle ? '<em class="nouveau">Nouveau</em>' : ""}${x.foil ? '<em class="tag-foil">Foil</em>' : ""}</span>
        <span class="legende-tirage">${esc(x.c.nom)}<b>${eur(prixTirage(x))}</b></span></button>`;

  // Ouverture complète : booster 3D (ou version CSS), puis révélation des cartes dans la même scène.
  async function ouvrirAnime(s, nb, tirages, ordre) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (!(window.Booster3D && Booster3D.supporte() && s.booster)) {
      await sceneBooster(s, nb, tirages);
      const el = document.createElement("div");
      el.className = "scene-booster niveau-" + palierTirage(tirages);
      el.innerHTML = `<div class="soleil"></div><div class="commandes-scene">${boutonSon()}</div>`;
      document.body.appendChild(el); document.body.classList.add("scene-ouverte");
      await revelation(el, ordre, nb);
      return true;
    }
    const niveau = palierTirage(tirages);
    const CONSIGNE = { normal: "Déchirez le haut du booster : glissez de gauche à droite ou de droite à gauche", epique: "Ce booster brille d'une lueur dorée… Glissez le long du haut pour le déchirer",
      showcase: "Une énergie étrange émane de ce booster… Glissez le long du haut pour le déchirer", signee: "La Faille elle-même tremble… Glissez le long du haut pour le déchirer" };
    const el = document.createElement("div");
    el.className = "scene-booster mode-3d niveau-" + niveau;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Ouverture du booster " + s.nom);
    el.innerHTML = `${niveau === "signee" ? `<div class="paillettes">${Array.from({ length: 60 }, () => `<i style="left:${(Math.random() * 100).toFixed(1)}%;--d:${(2 + Math.random() * 3).toFixed(2)}s;--r:${(Math.random() * 3).toFixed(2)}s;--h:${Math.floor(Math.random() * 360)}"></i>`).join("")}</div>` : ""}
      <div class="scene-3d"></div><div class="flash"></div>
      ${nb > 1 ? `<span class="pack-nb-3d">${nb} boosters</span>` : ""}
      <p class="consigne">${CONSIGNE[niveau]}</p>
      <div class="commandes-scene">${boutonSon()}<button type="button" class="passer">Passer l'animation</button></div>`;
    document.body.appendChild(el);
    document.body.classList.add("scene-ouverte");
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
        conteneur: el.querySelector(".scene-3d"), image: s.booster.image, cadre: s.booster.cadre, niveau, controle,
        son: (n, a) => SON.jouer(n, a),
        pret: () => el.classList.add("pret"),
        attendreClic: (ok) => { clic = ok; if (!ok) el.classList.remove("pret"); },
        horsLigne: () => { const c = el.querySelector(".consigne"); if (c) { c.classList.remove("rappel"); void c.offsetWidth; c.classList.add("rappel"); } },
        progres: (p) => el.style.setProperty("--progres", p.toFixed(3)),
        presage: () => el.classList.add("presage"),
        dechirure: () => el.classList.add("dechire"),
      })]);
    } catch (e) { /* WebGL indisponible : on passe directement à la révélation */ }
    document.removeEventListener("keydown", clavier);
    passer.remove(); el.querySelector(".consigne").remove();
    const fin = revelation(el, ordre, nb);
    if (scene3d && !abandon) scene3d.fermer();
    await fin;
    return true;
  }

  // Révélation dans la scène : manuelle (clic ou espace) ou automatique, avec suspense pour les grandes cartes.
  function revelation(el, ordre, nb) {
    return new Promise((fini) => {
      let mode = localStorage.getItem("riftdex-revelation") || "auto";
      const st = document.createElement("div");
      st.className = "revelation" + (nb > 1 ? " multiple" : "");
      st.innerHTML = `<div class="rev-entete"><h2>${nb === 1 ? "Votre booster" : nb + " boosters"}</h2><p>Valeur révélée : <b id="revValeur">${eur(0)}</b> · <span id="revCompte">0 / ${ordre.length}</span></p></div>
        <div class="rev-table">${ordre.map((x, i) => carteTiree(x, i, "distribuee")).join("")}</div>
        <div class="rev-commandes">
          <div class="vue" role="group" aria-label="Mode de révélation"><button type="button" data-mode="manuel" aria-pressed="${mode === "manuel"}">Manuel</button><button type="button" data-mode="auto" aria-pressed="${mode === "auto"}">Automatique</button></div>
          <span class="rev-aide">${"Cliquez sur une carte ou appuyez sur Espace"}</span>
          <button type="button" class="bouton-second" id="revTout">Tout révéler</button>
          <button type="button" class="bouton-principal" id="revFin">Terminer</button>
        </div>`;
      el.appendChild(st);
      requestAnimationFrame(() => el.classList.add("en-revelation"));
      SON.jouer("distribution", ordre.length);
      const cartes = [...st.querySelectorAll(".carte-tiree")];
      let valeur = 0, revelees = 0, enCours = false, ferme = false, minuteur = null;
      const majCompteur = () => { st.querySelector("#revValeur").textContent = eur(valeur); st.querySelector("#revCompte").textContent = `${revelees} / ${ordre.length}`; if (revelees === ordre.length) st.querySelector("#revFin").classList.add("pulse"); };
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
        }
        b.classList.add("retournee");
        b.setAttribute("aria-label", `${x.c.nom}${x.foil ? " foil" : ""}, ${eur(prixTirage(x))}`);
        if (!rapide || x.rang >= 2) SON.jouer("retourner", x.rang);
        valeur += prixTirage(x); revelees++; majCompteur();
        if (p === "showcase" || p === "signee") { await attendre(450); vedette(x); await new Promise((ok) => { const t = setInterval(() => { if (!vedetteOuverte && !fileVedettes.length) { clearInterval(t); ok(); } }, 150); }); }
      }
      const suivante = () => cartes.find((b) => !b.classList.contains("retournee") && !b.classList.contains("suspense"));
      async function auto() {
        if (enCours || ferme) return; enCours = true;
        await attendre(nb > 1 ? 500 : 900);
        while (mode === "auto" && !ferme) {
          const b = suivante(); if (!b) break;
          const p = palierCarte(ordre[+b.dataset.i]);
          await retourner(b, nb > 1 && p === "normal");
          await attendre(nb > 1 ? (p === "normal" ? 70 : 400) : (p === "normal" ? 420 : 900));
        }
        enCours = false;
      }
      cartes.forEach((b) => b.addEventListener("click", () => { if (b.classList.contains("retournee")) return; retourner(b); }));
      const clavier = (e) => {
        if (vedetteOuverte) return;
        if (e.key === " " && mode === "manuel") { e.preventDefault(); const b = suivante(); if (b) retourner(b); }
        if (e.key === "Escape") terminer();
      };
      document.addEventListener("keydown", clavier);
      st.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
        mode = b.dataset.mode; localStorage.setItem("riftdex-revelation", mode);
        st.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.mode === mode));
        if (mode === "auto") auto();
      }));
      st.querySelector("#revTout").addEventListener("click", () => {
        cartes.filter((b) => !b.classList.contains("retournee")).forEach((b, i) => setTimeout(() => { b.classList.remove("suspense"); retourner(b, true); }, i * (nb > 1 ? 15 : 60)));
      });
      function terminer() {
        if (ferme) return; ferme = true; clearTimeout(minuteur);
        document.removeEventListener("keydown", clavier);
        el.classList.add("sortie");
        setTimeout(() => { el.remove(); document.body.classList.remove("scene-ouverte"); }, 450);
        fini();
      }
      st.querySelector("#revFin").addEventListener("click", terminer);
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
        <p class="vedette-prix">${eur(prixTirage(x))}${x.foil ? " · foil" : ""}</p>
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

  function ouvrir(sid, nb) {
    const tirages = [];
    for (let i = 0; i < nb; i++) { const b = booster(sid); enregistrerTirage(sid, b); tirages.push(...b); }
    // Les meilleures cartes sont révélées en dernier.
    const ordre = nb === 1 ? tirages : tirages.slice().sort((a, b) => prixTirage(a) - prixTirage(b));
    const total = tirages.reduce((t, x) => t + prixTirage(x), 0);
    document.querySelector(".comptoir .petit").textContent = `${GACHA.ouverts[sid].toLocaleString("fr-FR")} boosters ${SETS.get(sid).nom} ouverts.`;
    ouvrirAnime(SETS.get(sid), nb, tirages, ordre).then((revele) => afficherTirage(ordre, nb, total, revele));
  }

  function afficherTirage(ordre, nb, total, revele) {
    const zone = document.getElementById("tirage");
    if (!zone) return;
    zone.innerHTML = `<div class="tirage-entete"><h2>${nb === 1 ? "Votre booster" : nb + " boosters"}</h2>
        <p>Valeur du tirage : <b>${eur(total)}</b>. Cliquez sur une carte pour la retourner.</p>
        <button type="button" class="bouton-second" id="toutReveler">Tout révéler</button></div>
      <div class="table-tirage">${ordre.map((x, i) => carteTiree(x, i, revele ? "retournee" : "distribuee")).join("")}</div>`;
    const cartes = [...zone.querySelectorAll(".carte-tiree")];
    if (revele) {
      zone.querySelector(".tirage-entete p").textContent = `Valeur du tirage : ${eur(total)}. Cliquez sur une carte pour voir sa fiche.`;
      zone.querySelector("#toutReveler").remove();
      cartes.forEach((b) => { const x = ordre[+b.dataset.i]; b.setAttribute("aria-label", `${x.c.nom}${x.foil ? " foil" : ""}, ${eur(prixTirage(x))}`); b.addEventListener("click", () => { location.hash = lienCarte(x.c); }); });
      afficherColGacha(ordre[0].c.set);
      zone.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    SON.jouer("distribution", cartes.length);
    const retourner = (b, discret) => {
      if (b.classList.contains("retournee")) { location.hash = lienCarte(ordre[+b.dataset.i].c); return; }
      b.classList.add("retournee");
      const x = ordre[+b.dataset.i];
      const palier = palierCarte(x);
      if (!discret || x.rang >= 2) SON.jouer("retourner", x.rang);
      if (palier === "showcase" || palier === "signee") setTimeout(() => vedette(x), 450);
      b.setAttribute("aria-label", `${x.c.nom}${x.foil ? " foil" : ""}, ${eur(prixTirage(x))}`);
      if (cartes.every((k) => k.classList.contains("retournee"))) { afficherColGacha(SETS.get(x.c.set).id); }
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
        v += e.n * (p[cle] ?? p.tendance ?? 0) + e.f * (p[cle + "_foil"] ?? p.tendance_foil ?? 0);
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

  function graphique(pts) {
    const L = 760, Hh = 240, g = 64, d = 16, h = 16, b = 34;
    const xs = pts.map((p) => +p.date), ys = pts.map((p) => p.valeur);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
    let y1 = Math.max(...ys, 1);
    const pas = Math.pow(10, Math.floor(Math.log10(y1))) * (y1 / Math.pow(10, Math.floor(Math.log10(y1))) > 5 ? 2 : 1);
    y1 = Math.ceil(y1 / pas) * pas;
    const X = (v) => g + (x1 === x0 ? (L - g - d) / 2 : ((v - x0) / (x1 - x0)) * (L - g - d));
    const Y = (v) => h + (1 - v / y1) * (Hh - h - b);
    const fmtD = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
    const grille = [0, .25, .5, .75, 1].map((k) => `<line x1="${g}" x2="${L - d}" y1="${Y(y1 * k)}" y2="${Y(y1 * k)}" class="g-grille"/><text x="${g - 8}" y="${Y(y1 * k) + 4}" class="g-axe" text-anchor="end">${EUR.format(y1 * k).replace(/,00/, "")}</text>`).join("");
    const chemin = pts.map((p, i) => `${i ? "L" : "M"}${X(+p.date).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join("");
    const reel = pts.findIndex((p) => !p.estime);
    const cheminReel = pts.slice(Math.max(reel, 0)).map((p, i) => `${i ? "L" : "M"}${X(+p.date).toFixed(1)},${Y(p.valeur).toFixed(1)}`).join("");
    const aire = `${chemin}L${X(xs[xs.length - 1])},${Y(0)}L${X(xs[0])},${Y(0)}Z`;
    // Dates sous l'axe : la dernière toujours, les autres seulement si elles ne se chevauchent pas.
    let dernierX = Infinity;
    const etiq = pts.map((p) => +p.date).reverse().filter((t, i, l) => {
      if (i && (dernierX - X(t) < 70 || (l.length > 6 && i !== l.length - 1))) return false;
      dernierX = X(t);
      return true;
    }).map((t) => `<text x="${X(t)}" y="${Hh - 10}" class="g-axe" text-anchor="middle">${fmtD(t)}</text>`).join("");
    const points = pts.map((p, i) => `<circle cx="${X(+p.date)}" cy="${Y(p.valeur)}" r="4" class="${p.estime ? "g-pt estime" : "g-pt"}" data-i="${i}"/>`).join("");
    return `<div class="graphe" id="graphe">
      <svg viewBox="0 0 ${L} ${Hh}" role="img" aria-label="Évolution de la valeur de la collection">
        ${grille}<path d="${aire}" class="g-aire"/><path d="${chemin}" class="g-ligne estime"/><path d="${cheminReel}" class="g-ligne"/>
        ${etiq}${points}<line class="g-curseur" y1="${h}" y2="${Y(0)}" hidden/>
        <rect x="${g}" y="${h}" width="${L - g - d}" height="${Y(0) - h}" fill="transparent" id="gZone"/>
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
          ${ecart !== null && pts.length > 1 ? `<em class="${ecart >= 0 ? "hausse" : "baisse"}">${ecart >= 0 ? "+" : ""}${(ecart * 100).toFixed(1).replace(".", ",")} % depuis le ${debut.date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</em>` : ""}</div>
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
        if (d.format === "riftdex-sauvegarde") { if (confirm("Restaurer cette sauvegarde complète (collection, decks, souhaits, Gacha) ?")) { await faireSauvegarde(true); restaurerPaquet(d); } return; }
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
      if (m) { manquants += m; manque += m * prixUnitaire(c, foilSeul(c) ? "f" : "n", "tendance"); }
    }
    return { total, manque, manquants, dispo };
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
    document.title = d.nom + " : Riftdex";
    const etat = { zone: params.get("zone") || "principal", q: "", type: "", cout: "", tout: false };
    app.innerHTML = `<div class="conteneur atelier">
      <aside class="deck-panneau" aria-label="Contenu du deck">
        <p class="ariane"><a href="#/deck">Mes decks</a> <a class="bouton-second jouer-deck" href="#/table?deck=${encodeURIComponent(d.id)}">Jouer ce deck</a></p>
        <input class="nom-deck" id="nomDeck" value="${esc(d.nom)}" aria-label="Nom du deck" maxlength="60">
        <div id="deckContenu"></div>
      </aside>
      <section class="deck-choix" aria-label="Ajouter des cartes" id="deckChoix"></section></div>`;
    const sauve = () => { d.maj = new Date().toISOString(); sauverDecks(); };
    document.getElementById("nomDeck").addEventListener("input", (e) => { d.nom = e.target.value.trim() || "Sans nom"; sauve(); document.title = d.nom + " : Riftdex"; });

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


  /* ---------- Table d'entraînement : jeu libre avec ses decks, sans moteur de règles ---------- */
  const CLE_TABLE = "riftdex-table-v1";
  const ZONES_TABLE = {
    legende: "Légende", champion: "Zone du champion", base: "Base", deck: "Deck", main: "Main",
    defausse: "Défausse", bannies: "Cartes bannies", runesDeck: "Deck de runes", runes: "Runes en jeu", reserve: "Champs de bataille en réserve",
  };
  const JETONS = CARTES.filter((c) => c.super_type.includes("Token") && c.image);
  let T = null;
  const PILE_ANNULER = [];
  try { const t = JSON.parse(localStorage.getItem(CLE_TABLE)); if (t && t.v === 1 && Array.isArray(t.joueurs)) T = t; } catch (e) { /* pas de partie */ }
  const sauverTable = () => { try { localStorage.setItem(CLE_TABLE, JSON.stringify(T)); } catch (e) { /* stockage plein */ } };

  function melanger(l) {
    const a = new Uint32Array(1);
    for (let i = l.length - 1; i > 0; i--) {
      crypto.getRandomValues(a);
      const j = a[0] % (i + 1);
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l;
  }
  const estType = (inst, t) => { const c = PAR_ID.get(inst.id); return !!c && c.type.includes(t); };
  const nomInst = (inst) => (PAR_ID.get(inst.id) || {}).nom || "Carte";

  function nouvelleInstance(id, owner) { return { uid: "c" + (T.uid++), id, owner, epuise: false, cachee: false, degats: 0, bonus: 0 }; }

  function nouvellePartie(idsDecks, nbMain) {
    T = { v: 1, uid: 1, tour: 1, joueurs: [], arene: [], journal: [] };
    PILE_ANNULER.length = 0;
    idsDecks.forEach((idDeck, p) => {
      const d = DECKS.decks.find((x) => x.id === idDeck);
      const k = compoDeck(d);
      const z = {}; for (const n of Object.keys(ZONES_TABLE)) z[n] = [];
      const J = { nom: d.nom, deck: d.id, points: 0, mainCachee: false, zones: z };
      T.joueurs.push(J);
      if (k.leg) z.legende.push(nouvelleInstance(k.leg.id, p));
      if (k.champ) z.champion.push(nouvelleInstance(k.champ.id, p));
      for (const [c, n] of k.principal) for (let i = 0; i < n; i++) z.deck.push(nouvelleInstance(c.id, p));
      for (const [c, n] of k.runes) for (let i = 0; i < n; i++) z.runesDeck.push(nouvelleInstance(c.id, p));
      for (const c of k.champs) z.reserve.push(nouvelleInstance(c.id, p));
      melanger(z.deck); melanger(z.runesDeck);
      z.main.push(...z.deck.splice(0, Math.min(nbMain, z.deck.length)));
      noter(`${J.nom} : deck mélangé, ${z.main.length} cartes piochées`);
    });
    sauverTable();
  }

  function noter(txt) { T.journal.unshift({ t: T.tour, txt }); if (T.journal.length > 80) T.journal.length = 80; }
  // Chaque action enregistre l'état précédent pour pouvoir l'annuler.
  function action(txt, f) {
    PILE_ANNULER.push(JSON.stringify(T));
    if (PILE_ANNULER.length > 60) PILE_ANNULER.shift();
    const r = f();
    if (r === false) { PILE_ANNULER.pop(); return; }
    if (txt) noter(typeof txt === "function" ? txt() : txt);
    sauverTable();
    rendreTable();
  }

  // Retrouve une carte : la liste qui la contient et sa position.
  function localiser(uid) {
    for (let p = 0; p < T.joueurs.length; p++)
      for (const [zone, l] of Object.entries(T.joueurs[p].zones)) {
        const i = l.findIndex((x) => x.uid === uid);
        if (i >= 0) return { liste: l, i, inst: l[i], p, zone };
      }
    for (let a = 0; a < T.arene.length; a++) {
      const s = T.arene[a];
      if (s.bf && s.bf.uid === uid) return { slot: a, inst: s.bf, zone: "arene-bf" };
      const i = s.cartes.findIndex((x) => x.uid === uid);
      if (i >= 0) return { liste: s.cartes, i, inst: s.cartes[i], zone: "arene", slot: a };
    }
    return null;
  }
  const nomDest = (dest) => {
    if (dest.startsWith("arene:")) { const s = T.arene[+dest.slice(6)]; return s && s.bf ? nomInst(s.bf) : "champ de bataille"; }
    const [, zone, pos] = dest.split(":");
    return zone === "deck" ? (pos === "bas" ? "dessous du deck" : "dessus du deck") : zone === "runesDeck" ? (pos === "bas" ? "dessous du deck de runes" : "dessus du deck de runes") : (ZONES_TABLE[zone] || zone).toLowerCase();
  };
  // Zones permises selon le type de la carte, pour éviter les déplacements absurdes.
  function zonesPermises(inst) {
    if (estType(inst, "Légende")) return ["legende"];
    if (estType(inst, "Champ de bataille")) return ["reserve", "arene-bf", "bannies"];
    if (estType(inst, "Rune")) return ["runesDeck", "runes", "bannies"];
    return ["main", "base", "arene", "champion", "deck", "defausse", "bannies"];
  }

  // dest : "p0:main", "p0:deck:haut", "p0:deck:bas", "arene:2" ; les cartes retournent toujours chez leur propriétaire.
  function deplacer(uid, dest) {
    const o = localiser(uid);
    if (!o) return false;
    const inst = o.inst;
    let liste, enHaut = true;
    if (dest.startsWith("arene:")) {
      const s = T.arene[+dest.slice(6)];
      if (!s) return false;
      if (estType(inst, "Champ de bataille")) {
        if (s.bf) return false;
        retirer(o); s.bf = inst; inst.epuise = false; return true;
      }
      liste = s.cartes; enHaut = false;
    } else {
      const [, zone, pos] = dest.split(":");
      liste = T.joueurs[inst.owner].zones[zone];
      if (!liste) return false;
      enHaut = zone === "deck" || zone === "runesDeck" ? pos !== "bas" : false;
    }
    retirer(o);
    const dansPioche = dest.includes(":deck") || dest.includes(":runesDeck");
    if (!dest.startsWith("arene:") && /:(main|deck|runesDeck|defausse|bannies|reserve)/.test(dest)) { inst.epuise = false; inst.degats = 0; inst.bonus = 0; }
    inst.cachee = false;
    if (dansPioche) inst.epuise = false;
    if (enHaut) liste.unshift(inst); else liste.push(inst);
    return true;
  }
  function retirer(o) {
    if (o.zone === "arene-bf") {
      const s = T.arene[o.slot];
      // Les unités présentes sur un champ retiré rentrent à la base de leur propriétaire.
      for (const u of s.cartes) T.joueurs[u.owner].zones.base.push(u);
      s.cartes = []; s.bf = null;
    } else o.liste.splice(o.i, 1);
  }

  function piocher(p, n) {
    const J = T.joueurs[p], k = Math.min(n, J.zones.deck.length);
    if (!k) { toast("Le deck est vide"); return false; }
    J.zones.main.push(...J.zones.deck.splice(0, k));
    return k;
  }

  /* ----- Rendu ----- */
  function imgInst(inst, w) {
    const c = PAR_ID.get(inst.id);
    const url = c.image || imageStandard(c);
    return url ? `<img${tourne(c, url)} src="${esc(taille(url, w))}" alt="${esc(c.nom)}" loading="lazy" decoding="async" draggable="false">` : `<span class="tc-texte">${esc(c.nom)}</span>`;
  }
  function carteTable(inst, opts = {}) {
    const c = PAR_ID.get(inst.id);
    if (!c) return "";
    const pays = c.type.includes("Champ de bataille") ? " paysage" : "";
    const dos = opts.dos || inst.cachee;
    const proprio = T.joueurs.length > 1 && opts.proprio ? ` j${inst.owner + 1}` : "";
    return `<div class="tc${pays}${inst.epuise ? " epuisee" : ""}${dos ? " dos" : ""}${proprio}" draggable="true" data-uid="${inst.uid}" tabindex="0" role="button" aria-label="${dos ? "Carte face cachée" : esc(c.nom)}${inst.epuise ? ", épuisée" : ""}">
      ${dos ? `<span class="tc-dos"></span>` : imgInst(inst, 260)}
      ${inst.degats ? `<span class="jeton-degats" title="Dégâts">${inst.degats}</span>` : ""}${inst.bonus ? `<span class="jeton-bonus" title="Bonus">+${inst.bonus}</span>` : ""}</div>`;
  }
  function pile(p, zone, titre) {
    const l = T.joueurs[p].zones[zone];
    const face = zone === "defausse" || zone === "bannies";
    return `<div class="zone-t pile" data-zone="p${p}:${zone}${zone === "deck" || zone === "runesDeck" ? ":haut" : ""}">
      <span class="titre-zone">${titre} <b>${l.length}</b></span>
      <button type="button" class="tas ${l.length ? "" : "vide"} ${zone === "runesDeck" ? "runes" : ""}" data-pile="${p}:${zone}" aria-label="${titre}, ${l.length} cartes">
        ${l.length ? (face ? imgInst(l[l.length - 1], 260) : `<span class="tc-dos${zone === "runesDeck" ? " rune" : ""}"></span>`) : "<span>Vide</span>"}</button></div>`;
  }
  function moitie(p) {
    const J = T.joueurs[p], z = J.zones, haut = p === 1;
    const main = `<div class="zone-t main-t" data-zone="p${p}:main"><span class="titre-zone">Main <b>${z.main.length}</b>
        <button type="button" class="mini" data-cacher="${p}">${J.mainCachee ? "Montrer" : "Cacher"}</button></span>
      <div class="rangee">${z.main.map((x) => carteTable(x, { dos: J.mainCachee })).join("") || '<span class="vide-zone">Main vide</span>'}</div></div>`;
    const plateau = `<div class="plateau-j">
        <div class="zone-t col-etroite" data-zone="p${p}:legende"><span class="titre-zone">Légende</span><div class="rangee">${z.legende.map((x) => carteTable(x)).join("")}</div></div>
        <div class="zone-t col-etroite" data-zone="p${p}:champion"><span class="titre-zone">Champion</span><div class="rangee">${z.champion.map((x) => carteTable(x)).join("") || '<span class="vide-zone">Vide</span>'}</div></div>
        <div class="zone-t base-t" data-zone="p${p}:base"><span class="titre-zone">Base <b>${z.base.length}</b></span><div class="rangee">${z.base.map((x) => carteTable(x)).join("") || '<span class="vide-zone">Glissez ici les cartes jouées</span>'}</div></div>
        ${pile(p, "deck", "Deck")}${pile(p, "defausse", "Défausse")}${pile(p, "bannies", "Bannies")}
      </div>
      <div class="plateau-j">
        ${pile(p, "runesDeck", "Runes")}
        <div class="zone-t runes-t" data-zone="p${p}:runes"><span class="titre-zone">Runes en jeu <b>${z.runes.length}</b> · ${z.runes.filter((x) => !x.epuise).length} prêtes</span><div class="rangee">${z.runes.map((x) => carteTable(x)).join("") || '<span class="vide-zone">Canalisez des runes depuis le deck de runes</span>'}</div></div>
        <div class="zone-t reserve-t" data-zone="p${p}:reserve"><span class="titre-zone">Champs en réserve</span><div class="rangee">${z.reserve.map((x) => carteTable(x)).join("") || '<span class="vide-zone">Aucun</span>'}</div></div>
        <div class="compteurs-j">
          <div class="score" aria-label="Points de ${esc(J.nom)}"><button type="button" data-points="${p}:-1" aria-label="Retirer un point">−</button><span><b>${J.points}</b><small>points</small></span><button type="button" data-points="${p}:1" aria-label="Ajouter un point">+</button></div>
          <button type="button" class="bouton-second" data-piocher="${p}">Piocher</button>
          <button type="button" class="bouton-second" data-canaliser="${p}">Canaliser 1 rune</button>
          <button type="button" class="bouton-second" data-redresser="${p}">Tout redresser</button>
        </div>
      </div>`;
    return `<section class="moitie ${haut ? "adverse" : ""}" aria-label="${esc(J.nom)}"><h2 class="nom-joueur"><span class="pastille-j j${p + 1}"></span>${esc(J.nom)}</h2>${haut ? main + plateau : plateau + main}</section>`;
  }
  function arene() {
    return `<section class="arene" aria-label="Champs de bataille en jeu">
      ${T.arene.map((s, a) => `<div class="champ-t" data-zone="arene:${a}">
        ${T.joueurs.length > 1 ? `<div class="rangee unites">${s.cartes.filter((x) => x.owner === 1).map((x) => carteTable(x, { proprio: true })).join("")}</div>` : ""}
        <div class="bf">${s.bf ? carteTable(s.bf) : '<span class="vide-zone">Posez un champ de bataille</span>'}</div>
        <div class="rangee unites">${s.cartes.filter((x) => x.owner === 0 || T.joueurs.length === 1).map((x) => carteTable(x, { proprio: true })).join("")}</div>
      </div>`).join("")}
      <button type="button" class="ajout-champ" data-ajout-champ aria-label="Ajouter un emplacement de champ de bataille">+</button></section>`;
  }

  function rendreTable() {
    const el = document.getElementById("table");
    if (!el || !T) return;
    el.innerHTML = `
      ${T.joueurs[1] ? moitie(1) : ""}
      ${arene()}
      ${moitie(0)}`;
    document.getElementById("tourT").textContent = T.tour;
    document.getElementById("annulerT").disabled = !PILE_ANNULER.length;
    document.querySelectorAll(".fenetre-t").forEach((f) => { if (f._maj) f._maj(); });
    document.getElementById("journalT").innerHTML = T.journal.map((j) => `<li><span>T${j.t}</span>${esc(j.txt)}</li>`).join("");
  }

  function loupe(id) {
    const c = PAR_ID.get(id), el = document.getElementById("loupeT");
    if (!c || !el) return;
    const url = c.image || imageStandard(c);
    el.innerHTML = `<div class="loupe-img${c.type.includes("Champ de bataille") ? " paysage" : ""}">${url ? `<img${tourne(c, url)} src="${esc(taille(url, 500))}" alt="${esc(c.nom)}">` : ""}</div>
      <h3>${esc(c.nom)}${c.sous_titre ? `<small>${esc(c.sous_titre)}</small>` : ""}</h3>
      <p class="loupe-meta">${esc([...c.type, ...c.super_type].join(", "))}${c.energie != null ? ` · ${c.energie} énergie` : ""}${c.puissance != null ? ` · ${c.puissance} puissance` : ""}</p>
      <div class="texte-carte">${texteCarte(c.texte)}</div>`;
  }

  /* ----- Menus ----- */
  function fermerMenu() { document.querySelectorAll(".menu-t").forEach((m) => m.remove()); }
  function ouvrirMenu(x, y, items) {
    fermerMenu();
    const m = document.createElement("div");
    m.className = "menu-t"; m.setAttribute("role", "menu");
    m.innerHTML = items.map((it, i) => it === "-" ? '<hr>' : `<button type="button" role="menuitem" data-i="${i}">${esc(it[0])}</button>`).join("");
    document.body.appendChild(m);
    const r = m.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + "px";
    m.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + "px";
    m.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; const it = items[+b.dataset.i]; fermerMenu(); it[1](); });
    const premier = m.querySelector("button"); if (premier) premier.focus();
  }
  function menuCarte(uid, x, y) {
    const o = localiser(uid);
    if (!o) return;
    const inst = o.inst, c = PAR_ID.get(inst.id), p = inst.owner, nom = c.nom;
    const ok = zonesPermises(inst), items = [];
    items.push(["Voir en grand", () => grandeCarte(inst.id)]);
    if (["base", "arene", "runes", "legende", "champion", "arene-bf"].includes(o.zone)) {
      items.push([inst.epuise ? "Redresser" : "Épuiser", () => action(`${nom} ${inst.epuise ? "redressée" : "épuisée"}`, () => { localiser(uid).inst.epuise = !localiser(uid).inst.epuise; })]);
    }
    if (["base", "arene", "champion"].includes(o.zone)) {
      items.push(["Dégâts +1", () => action(null, () => { localiser(uid).inst.degats++; })]);
      if (inst.degats) items.push(["Dégâts −1", () => action(null, () => { localiser(uid).inst.degats--; })]);
      if (inst.degats) items.push(["Soigner tous les dégâts", () => action(`${nom} soignée`, () => { localiser(uid).inst.degats = 0; })]);
      items.push(["Bonus +1", () => action(null, () => { localiser(uid).inst.bonus++; })]);
      if (inst.bonus) items.push(["Bonus −1", () => action(null, () => { localiser(uid).inst.bonus--; })]);
      items.push([inst.cachee ? "Retourner face visible" : "Retourner face cachée", () => action(null, () => { localiser(uid).inst.cachee = !localiser(uid).inst.cachee; })]);
    }
    items.push("-");
    const vers = (dest, libelle) => items.push([libelle, () => action(() => `${nom} : vers ${nomDest(dest)}`, () => deplacer(uid, dest))]);
    for (const z of ok) {
      if (z === o.zone && !["deck", "runesDeck"].includes(z)) continue;
      if (z === "arene") T.arene.forEach((s, a) => { if (s.bf && !(o.zone === "arene" && o.slot === a)) vers("arene:" + a, "Vers " + nomInst(s.bf)); });
      else if (z === "arene-bf") T.arene.forEach((s, a) => { if (!s.bf) vers("arene:" + a, "Mettre en jeu sur l'emplacement " + (a + 1)); });
      else if (z === "deck") { vers(`p${p}:deck:haut`, "Sur le dessus du deck"); vers(`p${p}:deck:bas`, "Sous le deck"); }
      else if (z === "runesDeck") { vers(`p${p}:runesDeck:haut`, "Sur le dessus du deck de runes"); vers(`p${p}:runesDeck:bas`, "Sous le deck de runes"); }
      else vers(`p${p}:${z}`, "Vers " + ZONES_TABLE[z].charAt(0).toLowerCase() + ZONES_TABLE[z].slice(1));
    }
    if (o.zone === "arene-bf") vers(`p${p}:reserve`, "Remettre en réserve");
    if (c.super_type.includes("Token")) items.push(["Supprimer le jeton", () => action(`Jeton ${nom} supprimé`, () => { const q = localiser(uid); retirer(q); })]);
    ouvrirMenu(x, y, items);
  }
  function menuPile(p, zone, x, y) {
    const J = T.joueurs[p], l = J.zones[zone], items = [];
    if (zone === "deck") {
      items.push(["Piocher 1 carte", () => action(`${J.nom} pioche 1 carte`, () => piocher(p, 1))]);
      for (const n of [2, 3]) items.push([`Piocher ${n} cartes`, () => action(`${J.nom} pioche ${n} cartes`, () => piocher(p, n))]);
      for (const n of [1, 3, 5]) items.push([n === 1 ? "Regarder la carte du dessus" : `Regarder les ${n} premières cartes`, () => explorer(p, zone, n)]);
      items.push(["Révéler le dessus vers la défausse", () => action(() => `${J.nom} défausse ${nomInst(l[0])} depuis le deck`, () => (l.length ? deplacer(l[0].uid, `p${p}:defausse`) : false))]);
      items.push(["Mélanger", () => action(`${J.nom} mélange son deck`, () => { melanger(l); })]);
      items.push(["Chercher dans le deck", () => explorer(p, zone)]);
    } else if (zone === "runesDeck") {
      items.push(["Canaliser 1 rune", () => canaliser(p, 1)]);
      items.push(["Canaliser 2 runes", () => canaliser(p, 2)]);
      items.push(["Mélanger", () => action(`${J.nom} mélange son deck de runes`, () => { melanger(l); })]);
      items.push(["Voir le deck de runes", () => explorer(p, zone)]);
    } else {
      items.push(["Voir les cartes", () => explorer(p, zone)]);
    }
    ouvrirMenu(x, y, items);
  }
  function canaliser(p, n) {
    const J = T.joueurs[p];
    action(() => `${J.nom} canalise ${n} rune${n > 1 ? "s" : ""}`, () => {
      const l = J.zones.runesDeck;
      if (!l.length) { toast("Le deck de runes est vide"); return false; }
      J.zones.runes.push(...l.splice(0, Math.min(n, l.length)));
    });
  }
  // Fenêtre qui montre une pile (défausse, deck en recherche, dessus du deck…).
  function explorer(p, zone, n) {
    document.querySelectorAll(".fenetre-t").forEach((f) => f.remove());
    const f = document.createElement("div");
    f.className = "fenetre-t";
    f.setAttribute("role", "dialog"); f.setAttribute("aria-modal", "true");
    const majF = () => {
      const l = T.joueurs[p].zones[zone], vue = n ? l.slice(0, n) : l;
      f.innerHTML = `<div class="fenetre-boite"><header><h2>${esc(T.joueurs[p].nom)} : ${n ? `${vue.length} première${vue.length > 1 ? "s" : ""} carte${vue.length > 1 ? "s" : ""} du deck` : ZONES_TABLE[zone]} (${l.length})</h2>
        ${zone === "deck" && !n ? '<button type="button" class="bouton-second" data-melanger-fermer>Mélanger et fermer</button>' : ""}<button type="button" class="bouton-principal" data-fermer>Fermer</button></header>
        <p class="aide-t">Cliquez sur une carte pour la déplacer.${zone === "deck" ? " La première carte est le dessus du deck." : ""}</p>
        <div class="rangee grille-t">${vue.map((x) => carteTable(x)).join("") || '<span class="vide-zone">Aucune carte</span>'}</div></div>`;
    };
    majF();
    document.body.appendChild(f);
    f._maj = majF;
    f.addEventListener("click", (e) => {
      if (e.target === f || e.target.closest("[data-fermer]")) { f.remove(); return; }
      if (e.target.closest("[data-melanger-fermer]")) { action(`${T.joueurs[p].nom} mélange son deck`, () => { melanger(T.joueurs[p].zones.deck); }); f.remove(); return; }
      const t = e.target.closest(".tc");
      if (t) menuCarte(t.dataset.uid, e.clientX, e.clientY);
    });
  }
  function grandeCarte(id) {
    const c = PAR_ID.get(id), url = c.image || imageStandard(c);
    const f = document.createElement("div");
    f.className = "fenetre-t grande";
    f.innerHTML = `<div class="grande-carte${c.type.includes("Champ de bataille") ? " paysage" : ""}">${url ? `<img${tourne(c, url)} src="${esc(taille(url, 900))}" alt="${esc(c.nom)}">` : esc(c.nom)}</div>`;
    f.addEventListener("click", () => f.remove());
    document.body.appendChild(f);
  }

  function pageTable(params) {
    menuActif("table");
    document.title = "Table d'entraînement : Riftdex";
    const valides = DECKS.decks.filter((d) => PAR_ID.get(d.legende));
    const choixDeck = (sel, aucun) => `${aucun ? '<option value="">Personne (jeu en solo)</option>' : ""}${valides.map((d) => `<option value="${esc(d.id)}" ${d.id === sel ? "selected" : ""}>${esc(d.nom)}${reglesDeck(d).every((r) => r.ok) ? "" : " (deck incomplet)"}</option>`).join("")}`;
    if (!valides.length) {
      app.innerHTML = `<header class="entete-simple conteneur"><h1>Table d'entraînement</h1><p>Il vous faut un deck avec une légende pour jouer.</p></header>
        <div class="conteneur"><p><a class="bouton-principal" href="#/deck">Créer un deck</a></p></div>`;
      return;
    }
    const dj1 = params.get("deck") || (T && T.joueurs[0] && T.joueurs[0].deck) || valides[0].id;
    const dj2 = (T && T.joueurs[1] && T.joueurs[1].deck) || "";
    app.innerHTML = `<div class="page-table">
      <div class="barre-table">
        <h1>Table d'entraînement</h1>
        <form id="formPartie" class="form-partie">
          <label>Joueur 1 <select id="deckJ1">${choixDeck(dj1, false)}</select></label>
          <label>Joueur 2 <select id="deckJ2">${choixDeck(dj2, true)}</select></label>
          <label>Main de départ <input id="nbMain" type="number" min="0" max="10" value="${T && T.nbMain != null ? T.nbMain : 4}"></label>
          <button type="submit" class="bouton-principal">${T ? "Nouvelle partie" : "Commencer"}</button>
        </form>
        <div class="outils-t">
          <span class="tour-t">Tour <b id="tourT">1</b></span>
          <button type="button" class="bouton-second" id="tourSuivant">Tour suivant</button>
          <button type="button" class="bouton-second" id="annulerT" title="Ctrl+Z">Annuler</button>
          <button type="button" class="bouton-second" id="jetonT">Créer un jeton</button>
          <button type="button" class="bouton-second" id="desT">Lancer un dé</button>
        </div>
      </div>
      <p class="aide-t conteneur-t">Jeu libre : vous appliquez les règles vous-même. Glissez les cartes d'une zone à l'autre ou cliquez dessus pour les actions (épuiser, dégâts, déplacer). Clic droit sur une carte en jeu pour l'épuiser ou la redresser.</p>
      <div class="corps-table">
        <div id="table" class="table-jeu">${T ? "" : '<p class="vide">Choisissez vos decks puis cliquez sur Commencer.</p>'}</div>
        <aside class="cote-table">
          <div id="loupeT" class="loupe-t"><p class="aide-t">Survolez une carte pour la voir ici.</p></div>
          <h2>Journal</h2><ol id="journalT" class="journal-t"></ol>
        </aside>
      </div></div>`;

    const lancer = () => {
      const ids = [document.getElementById("deckJ1").value, document.getElementById("deckJ2").value].filter(Boolean);
      const nb = Math.max(0, Math.min(10, parseInt(document.getElementById("nbMain").value, 10) || 0));
      nouvellePartie(ids, nb);
      T.nbMain = nb;
      // Un emplacement de champ de bataille par joueur pour commencer.
      for (let i = 0; i < ids.length; i++) T.arene.push({ bf: null, cartes: [] });
      sauverTable(); rendreTable();
    };
    document.getElementById("formPartie").addEventListener("submit", (e) => {
      e.preventDefault();
      if (T && T.journal.length > T.joueurs.length && !confirm("Recommencer une partie ? La partie en cours sera effacée.")) return;
      lancer();
    });
    document.getElementById("tourSuivant").addEventListener("click", () => { if (T) action(() => `Début du tour ${T.tour}`, () => { T.tour++; }); });
    document.getElementById("annulerT").addEventListener("click", annuler);
    document.getElementById("desT").addEventListener("click", () => {
      if (!T) return;
      const a = new Uint32Array(1); crypto.getRandomValues(a);
      const r = (a[0] % 6) + 1;
      action(`Dé : ${r}`, () => {}); toast("Dé : " + r);
    });
    document.getElementById("jetonT").addEventListener("click", (e) => {
      if (!T) return;
      const items = [];
      const vus = new Set();
      for (const c of JETONS) {
        const k = norm(c.nom); if (vus.has(k)) continue; vus.add(k);
        T.joueurs.forEach((J, p) => items.push([`${c.nom}${T.joueurs.length > 1 ? " pour " + J.nom : ""}`, () => action(`Jeton ${c.nom} créé pour ${J.nom}`, () => { J.zones.base.push(nouvelleInstance(c.id, p)); })]));
      }
      const r = e.target.getBoundingClientRect();
      ouvrirMenu(r.left, r.bottom + 6, items);
    });

    const zoneTable = document.querySelector(".corps-table");
    zoneTable.addEventListener("click", (e) => {
      if (!T) return;
      const b = e.target.closest("button");
      if (b && b.dataset.pile) { const [p, z] = b.dataset.pile.split(":"); const r = b.getBoundingClientRect(); menuPile(+p, z, r.right + 4, r.top); return; }
      if (b && b.dataset.points) { const [p, d] = b.dataset.points.split(":").map(Number); action(() => `${T.joueurs[p].nom} : ${T.joueurs[p].points} point${T.joueurs[p].points > 1 ? "s" : ""}`, () => { if (T.joueurs[p].points + d < 0) return false; T.joueurs[p].points += d; }); return; }
      if (b && b.dataset.piocher) { const p = +b.dataset.piocher; action(`${T.joueurs[p].nom} pioche 1 carte`, () => piocher(p, 1)); return; }
      if (b && b.dataset.canaliser) { canaliser(+b.dataset.canaliser, 1); return; }
      if (b && b.dataset.redresser) { const p = +b.dataset.redresser; action(`${T.joueurs[p].nom} redresse tout`, () => { toutes(p).forEach((x) => { x.epuise = false; }); }); return; }
      if (b && b.dataset.cacher) { const p = +b.dataset.cacher; T.joueurs[p].mainCachee = !T.joueurs[p].mainCachee; sauverTable(); rendreTable(); return; }
      if (b && b.hasAttribute("data-ajout-champ")) { action(null, () => { T.arene.push({ bf: null, cartes: [] }); }); return; }
      const t = e.target.closest(".tc");
      if (t) menuCarte(t.dataset.uid, e.clientX, e.clientY);
    });
    // Clic droit : épuiser ou redresser directement.
    zoneTable.addEventListener("contextmenu", (e) => {
      const t = e.target.closest(".tc");
      if (!t || !T) return;
      const o = localiser(t.dataset.uid);
      if (!o || !["base", "arene", "runes", "legende", "champion", "arene-bf"].includes(o.zone)) return;
      e.preventDefault();
      action(`${nomInst(o.inst)} ${o.inst.epuise ? "redressée" : "épuisée"}`, () => { o.inst.epuise = !o.inst.epuise; });
    });
    zoneTable.addEventListener("keydown", (e) => {
      const t = e.target.closest(".tc");
      if (t && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); const r = t.getBoundingClientRect(); menuCarte(t.dataset.uid, r.left, r.bottom); }
    });
    zoneTable.addEventListener("mouseover", (e) => { const t = e.target.closest(".tc:not(.dos)"); if (t) { const o = localiser(t.dataset.uid); if (o) loupe(o.inst.id); } });
    zoneTable.addEventListener("focusin", (e) => { const t = e.target.closest(".tc:not(.dos)"); if (t) { const o = localiser(t.dataset.uid); if (o) loupe(o.inst.id); } });

    // Glisser-déposer entre zones.
    zoneTable.addEventListener("dragstart", (e) => {
      const t = e.target.closest(".tc");
      if (!t) return;
      e.dataTransfer.setData("text/plain", t.dataset.uid);
      e.dataTransfer.effectAllowed = "move";
      fermerMenu();
    });
    zoneTable.addEventListener("dragover", (e) => { const z = e.target.closest("[data-zone]"); if (z) { e.preventDefault(); z.classList.add("survol"); } });
    zoneTable.addEventListener("dragleave", (e) => { const z = e.target.closest("[data-zone]"); if (z && !z.contains(e.relatedTarget)) z.classList.remove("survol"); });
    zoneTable.addEventListener("drop", (e) => {
      const z = e.target.closest("[data-zone]");
      if (!z || !T) return;
      e.preventDefault();
      z.classList.remove("survol");
      const uid = e.dataTransfer.getData("text/plain");
      const o = localiser(uid);
      if (!o) return;
      let dest = z.dataset.zone;
      const zoneCible = dest.startsWith("arene:") ? (estType(o.inst, "Champ de bataille") ? "arene-bf" : "arene") : dest.split(":")[1];
      // Une carte déposée sur son propre deck va dessus ; sur un autre joueur, elle rentre chez son propriétaire.
      if (!dest.startsWith("arene:")) dest = dest.replace(/^p\d/, "p" + o.inst.owner);
      if (!zonesPermises(o.inst).includes(zoneCible) && !(o.zone === "arene-bf" && zoneCible === "reserve")) { toast(`${nomInst(o.inst)} ne peut pas aller dans cette zone`); return; }
      if (zoneCible === "arene-bf" && T.arene[+dest.slice(6)].bf) { toast("Ce champ de bataille est déjà occupé"); return; }
      if (dest === `p${o.inst.owner}:${o.zone}`) return;
      if (o.zone === "arene" && dest === "arene:" + o.slot) return;
      action(() => `${nomInst(o.inst)} : vers ${nomDest(dest)}`, () => deplacer(uid, dest));
    });
    if (T) rendreTable();
  }
  function toutes(p) {
    const z = T.joueurs[p].zones;
    return [...z.base, ...z.runes, ...z.legende, ...z.champion, ...T.arene.flatMap((s) => s.cartes.filter((x) => x.owner === p)), ...T.arene.filter((s) => s.bf && s.bf.owner === p).map((s) => s.bf)];
  }
  function annuler() {
    if (!PILE_ANNULER.length) return;
    T = JSON.parse(PILE_ANNULER.pop());
    sauverTable(); rendreTable();
    document.querySelectorAll(".fenetre-t").forEach((f) => (f._maj ? f._maj() : f.remove()));
  }
  document.addEventListener("keydown", (e) => {
    if (!location.hash.startsWith("#/table")) return;
    if (e.key === "Escape") { fermerMenu(); document.querySelectorAll(".fenetre-t").forEach((f) => f.remove()); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); annuler(); }
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".menu-t") && !e.target.closest(".tc") && !e.target.closest("[data-pile]") && !e.target.closest("#jetonT")) fermerMenu(); });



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
          <div class="prix-souhait"><b>${eur(prix)}</b>${ecart !== null ? `<span class="${ecart <= 0 ? "baisse-bonne" : "hausse-mauvaise"}">${ecart > 0 ? "+" : ""}${(ecart * 100).toFixed(1).replace(".", ",")} % depuis l'ajout</span>` : ""}</div>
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
    const pct = (a, b) => (b ? (a / b * 100).toFixed(1).replace(".", ",") + " %" : "–");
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
          ${barres(rar.map(([id, x]) => ({ etiquette: `${ico("raretes", id, x.nom)} ${esc(x.nom)}`, v: x.q, texte: `${x.q.toLocaleString("fr-FR")} cartes · ${eur(x.v)}` })))}
        </section>
        <section><h2>Répartition par domaine</h2>
          <p class="chapeau">Une carte bicolore compte dans ses deux domaines.</p>
          ${barres(dom.map(([d, x]) => ({ etiquette: `${ico("domaines", d, NOM_DOM[d] || d)} ${esc(NOM_DOM[d] || (d === "colorless" ? "Sans couleur" : d))}`, v: x.q, texte: `${x.q.toLocaleString("fr-FR")} cartes`, couleur: DOM_VAR(d) })))}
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
      <p class="chapeau">Collection, albums, decks, liste de souhaits et Gacha sont copiés dans ce navigateur à chaque changement (40 dernières versions).${fs ? " Choisissez aussi un fichier sur votre ordinateur, par exemple dans un dossier OneDrive : il sera réécrit automatiquement." : ""}</p>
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
    const h = location.hash.replace(/^#\/?/, "");
    const [chemin, qs] = h.split("?");
    const params = new URLSearchParams(qs || "");
    const [page, arg] = chemin.split("/").map(decodeURIComponent);
    document.title = "Riftdex : toutes les cartes Riftbound";
    app.onclick = null;
    if (!page) accueil();
    else if (page === "set") pageSet(arg, params);
    else if (page === "carte") pageCarte(arg);
    else if (page === "promos") pagePromos(params);
    else if (page === "recherche") pageRecherche(params);
    else if (page === "collection") pageCollection(params);
    else if (page === "gacha") pageGacha(params);
    else if (page === "deck") (arg ? pageDeck(arg, params) : pageDecks());
    else if (page === "table") pageTable(params);
    else if (page === "souhaits") pageSouhaits();
    else if (page === "statistiques") pageStats();
    else introuvable();
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  document.getElementById("rechercheRapide").addEventListener("submit", (e) => {
    e.preventDefault();
    const q = document.getElementById("champRapide").value.trim();
    location.hash = "#/recherche" + (q ? "?q=" + encodeURIComponent(q) : "");
  });
  majNav();
  route();
  initSauvegarde();
  { const a = alertesSouhaits(); if (a.length) setTimeout(() => toast(a.length === 1 ? `${a[0].c.nom} est sous votre prix d'alerte` : `${a.length} cartes de votre liste sont sous votre prix d'alerte`), 900); }
})();
