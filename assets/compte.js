/* Riftdex : comptes par adresse e-mail et synchronisation entre appareils (Supabase).
   La sauvegarde synchronisée est le même paquet que la sauvegarde automatique (format « riftdex-sauvegarde ») :
   collection et albums, decks, liste de souhaits, Pack Vault. Une ligne par utilisateur dans la table
   « sauvegardes », protégée par RLS. Ce fichier est chargé avant app.js : il récupère les jetons
   des liens reçus par e-mail avant que le routeur ne lise l'adresse. */
(function () {
  "use strict";
  const CFG = window.RIFTDEX_COMPTES || {};
  const ACTIF = !!(CFG.url && CFG.cle);
  const BASE = (CFG.url || "").replace(/\/+$/, "");
  const CLE_ETAT = "riftdex-compte-v1";
  const CLES = ["riftdex-collection-v1", "riftdex-decks-v1", "riftdex-souhaits-v1", "riftdex-gacha-v1"];

  /* ---------- État local ---------- */
  // session : jetons Supabase ; version : version du compte déjà reçue ou envoyée ; empreinte : contenu à ce moment-là.
  function lireEtat() {
    try { const e = JSON.parse(localStorage.getItem(CLE_ETAT)); if (e && typeof e === "object") return e; } catch (err) { /* rien */ }
    return { session: null, version: null, empreinte: null, derniere: null };
  }
  let ETAT = lireEtat();
  const ecrireEtat = () => localStorage.setItem(CLE_ETAT, JSON.stringify(ETAT));
  let INFO = { mode: "", message: "", erreur: "", conflit: false, enCours: false };

  /* ---------- Outils ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg; t.classList.add("visible");
    clearTimeout(toast.m); toast.m = setTimeout(() => t.classList.remove("visible"), 2400);
  }
  // JSON aux clés triées : deux contenus identiques donnent le même texte, quel que soit l'ordre des clés.
  const canon = (v) => Array.isArray(v) ? "[" + v.map(canon).join(",") + "]"
    : v && typeof v === "object" ? "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canon(v[k])).join(",") + "}"
    : JSON.stringify(v ?? null);
  function hacher(txt) {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < txt.length; i++) { const c = txt.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (b >>> 0).toString(36) + (a >>> 0).toString(36);
  }
  function donneesLocales() {
    const d = {};
    for (const k of CLES) { try { const v = localStorage.getItem(k); if (v) d[k] = JSON.parse(v); } catch (e) { /* illisible */ } }
    return d;
  }
  const empreinte = (d) => hacher(canon(d));
  const vide = (d) => resume(d).total === 0;
  function resume(d) {
    const col = d["riftdex-collection-v1"], nbC = col && col.cartes ? Object.values(col.cartes).reduce((t, x) => t + (x.n || 0) + (x.f || 0), 0) : 0;
    const nbD = (d["riftdex-decks-v1"]?.decks || []).length, nbS = Object.keys(d["riftdex-souhaits-v1"]?.cartes || {}).length;
    const nbB = Object.values(d["riftdex-gacha-v1"]?.ouverts || {}).reduce((t, x) => t + x, 0);
    return { cartes: nbC, decks: nbD, souhaits: nbS, boosters: nbB, total: nbC + nbD + nbS + nbB + (col?.albums || []).length };
  }
  const texteResume = (r) => `${r.cartes.toLocaleString("fr-FR")} cartes, ${r.decks} deck${r.decks > 1 ? "s" : ""}, ${r.souhaits} souhait${r.souhaits > 1 ? "s" : ""}, ${r.boosters.toLocaleString("fr-FR")} boosters ouverts`;
  function appareil() {
    const u = navigator.userAgent;
    const os = /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "Appareil";
    const nav = /Edg\//.test(u) ? "Edge" : /Firefox\//.test(u) ? "Firefox" : /Chrome\//.test(u) ? "Chrome" : /Safari\//.test(u) ? "Safari" : "";
    return (os + (nav ? " · " + nav : "")).slice(0, 60);
  }
  const adresseRetour = () => (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : CFG.site || "");

  // Copie de l'état actuel dans les copies de la sauvegarde automatique, avant de le remplacer.
  function copieDeSecurite() {
    return new Promise((ok) => {
      try {
        const r = indexedDB.open("riftdex", 1);
        r.onupgradeneeded = () => { r.result.createObjectStore("copies", { keyPath: "date" }); r.result.createObjectStore("reglages"); };
        r.onsuccess = () => {
          try {
            const t = r.result.transaction("copies", "readwrite");
            t.objectStore("copies").put({ date: new Date().toISOString(), texte: JSON.stringify({ format: "riftdex-sauvegarde", version: 1, date: new Date().toISOString(), donnees: donneesLocales() }) });
            t.oncomplete = () => ok(); t.onerror = () => ok();
          } catch (e) { ok(); }
        };
        r.onerror = () => ok();
      } catch (e) { ok(); }
    });
  }

  /* ---------- Jetons reçus par e-mail ---------- */
  // Les liens de Supabase reviennent avec #access_token=… (ou #error=…) : on les lit et on remplace l'adresse par #/compte.
  (function lireRetourEmail() {
    const h = location.hash.replace(/^#/, "");
    if (!/(^|&)(access_token|error_code|error)=/.test(h)) return;
    const p = new URLSearchParams(h);
    if (p.get("access_token")) {
      ETAT.session = {
        access_token: p.get("access_token"), refresh_token: p.get("refresh_token"),
        expires_at: Number(p.get("expires_at")) || Math.floor(Date.now() / 1000) + (Number(p.get("expires_in")) || 3600),
        uid: null, email: null,
      };
      ecrireEtat();
      const type = p.get("type");
      INFO.mode = type === "recovery" ? "nouveau-mdp" : "";
      INFO.message = type === "recovery" ? "Choisissez votre nouveau mot de passe." : type === "signup" ? "Adresse confirmée, vous êtes connecté." : "Vous êtes connecté.";
    } else {
      const code = p.get("error_code") || "";
      INFO.erreur = code === "otp_expired" ? "Ce lien a expiré ou a déjà servi. Demandez-en un nouveau." : "Le lien reçu par e-mail n'a pas fonctionné. Demandez-en un nouveau.";
    }
    history.replaceState(null, "", location.pathname + location.search + "#/compte");
  })();

  /* ---------- Appels à Supabase ---------- */
  class ErreurCompte extends Error { constructor(msg, statut, code) { super(msg); this.statut = statut; this.code = code; } }
  function traduire(statut, corps) {
    const code = corps?.error_code || corps?.code || "";
    const brut = String(corps?.msg || corps?.error_description || corps?.message || corps?.error || "");
    if (statut === 429 || /rate limit/i.test(brut)) return "Trop de demandes. Patientez quelques minutes avant de réessayer.";
    if (code === "invalid_credentials" || /invalid login credentials/i.test(brut)) return "Adresse e-mail ou mot de passe incorrect.";
    if (code === "email_not_confirmed" || /not confirmed/i.test(brut)) return "Confirmez d'abord votre adresse avec le lien reçu par e-mail.";
    if (code === "user_already_exists" || /already registered/i.test(brut)) return "Un compte existe déjà avec cette adresse. Connectez-vous.";
    if (code === "weak_password" || /password should/i.test(brut)) return "Mot de passe trop faible : au moins 6 caractères, idéalement plus.";
    if (code === "same_password") return "Le nouveau mot de passe doit être différent de l'ancien.";
    if (code === "email_address_invalid" || /invalid.*email|email.*invalid/i.test(brut)) return "Cette adresse e-mail n'est pas valide.";
    if (code === "signup_disabled") return "Les inscriptions sont fermées pour le moment.";
    return brut ? "Erreur du serveur : " + brut : "Le serveur des comptes ne répond pas correctement (" + statut + ").";
  }
  async function appel(chemin, { methode = "GET", corps, jeton, entetes = {} } = {}) {
    const h = { apikey: CFG.cle, ...entetes };
    if (jeton) h.Authorization = "Bearer " + jeton;
    if (corps !== undefined) h["Content-Type"] = "application/json";
    let r;
    try { r = await fetch(BASE + chemin, { method: methode, headers: h, body: corps === undefined ? undefined : JSON.stringify(corps) }); }
    catch (e) { throw new ErreurCompte("Pas de connexion au serveur des comptes. Vérifiez votre connexion Internet.", 0, "reseau"); }
    const txt = await r.text();
    let j = null;
    try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) throw new ErreurCompte(traduire(r.status, j), r.status, j?.error_code || j?.code || "");
    return j;
  }
  function garderSession(j) {
    const ancien = ETAT.session?.uid;
    ETAT.session = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      uid: j.user?.id || ETAT.session?.uid || null, email: j.user?.email || ETAT.session?.email || null,
    };
    // Autre compte que le précédent sur cet appareil : on repart d'une première liaison.
    if (ancien && ETAT.session.uid && ancien !== ETAT.session.uid) { ETAT.version = null; ETAT.empreinte = null; ETAT.derniere = null; }
    ecrireEtat();
  }
  let rafraichissement = null;
  async function jeton() {
    const s = ETAT.session;
    if (!s) throw new ErreurCompte("Vous n'êtes pas connecté.", 401, "deconnecte");
    if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
    if (!rafraichissement) {
      rafraichissement = appel("/auth/v1/token?grant_type=refresh_token", { methode: "POST", corps: { refresh_token: s.refresh_token } })
        .then(garderSession)
        .catch((e) => { if (e.statut >= 400 && e.statut < 500) { sessionPerdue(); } throw e; })
        .finally(() => { rafraichissement = null; });
    }
    await rafraichissement;
    return ETAT.session.access_token;
  }
  function sessionPerdue() {
    ETAT.session = null; ecrireEtat();
    INFO.erreur = "Votre session a expiré. Reconnectez-vous pour reprendre la synchronisation.";
    majIndicateur();
  }
  async function avecJeton(chemin, opts = {}) {
    try { return await appel(chemin, { ...opts, jeton: await jeton() }); }
    catch (e) {
      if (e.statut !== 401 || !ETAT.session) throw e;
      ETAT.session.expires_at = 0; // jeton refusé : on en redemande un et on réessaie une fois
      return appel(chemin, { ...opts, jeton: await jeton() });
    }
  }
  async function completerUtilisateur() {
    if (!ETAT.session || (ETAT.session.uid && ETAT.session.email)) return;
    const u = await avecJeton("/auth/v1/user");
    const ancien = lireEtat().session?.uid;
    ETAT.session.uid = u.id; ETAT.session.email = u.email;
    if (ancien && ancien !== u.id) { ETAT.version = null; ETAT.empreinte = null; ETAT.derniere = null; }
    ecrireEtat();
  }

  /* ---------- Synchronisation ---------- */
  const lireCompte = async () => (await avecJeton("/rest/v1/sauvegardes?select=donnees,version,maj,appareil")) [0] || null;
  function noterSynchro(ligne, donnees) {
    ETAT.version = ligne.version; ETAT.empreinte = empreinte(donnees); ETAT.derniere = { date: ligne.maj || new Date().toISOString(), appareil: ligne.appareil || "" };
    ecrireEtat();
  }
  async function envoyer(donnees, versionAttendue) {
    const corps = { donnees, appareil: appareil() };
    const prefer = { Prefer: "return=representation" };
    let lignes;
    if (versionAttendue === null) {
      try { lignes = await avecJeton("/rest/v1/sauvegardes?select=version,maj,appareil", { methode: "POST", corps, entetes: prefer }); }
      catch (e) { if (e.statut === 409) return false; throw e; }
    } else {
      lignes = await avecJeton(`/rest/v1/sauvegardes?user_id=eq.${encodeURIComponent(ETAT.session.uid)}&version=eq.${versionAttendue}&select=version,maj,appareil`, { methode: "PATCH", corps, entetes: prefer });
    }
    if (!lignes || !lignes.length) return false; // quelqu'un a envoyé une autre version entre-temps
    noterSynchro(lignes[0], donnees);
    return true;
  }
  // Remplace les données de cet appareil par celles du compte, puis recharge la page pour les afficher.
  async function appliquer(ligne) {
    const d = ligne.donnees || {};
    const change = empreinte(donneesLocales()) !== empreinte(d);
    if (change) {
      await copieDeSecurite();
      for (const k of CLES) { if (d[k] !== undefined) localStorage.setItem(k, JSON.stringify(d[k])); else localStorage.removeItem(k); }
    }
    noterSynchro(ligne, donneesLocales());
    if (change) { sessionStorage.setItem("riftdex-compte-toast", "Données mises à jour depuis votre compte"); location.reload(); }
  }
  // Fusion pour la première liaison d'un appareil qui a déjà des données : rien n'est perdu.
  function fusion(a, b) {
    const r = JSON.parse(JSON.stringify(a));
    const cb = b["riftdex-collection-v1"];
    if (cb) {
      const ca = r["riftdex-collection-v1"] || (r["riftdex-collection-v1"] = { cartes: {}, albums: [] });
      ca.cartes = ca.cartes || {}; ca.albums = ca.albums || [];
      for (const [id, e] of Object.entries(cb.cartes || {})) {
        const x = ca.cartes[id];
        if (!x) ca.cartes[id] = { ...e };
        else { x.n = Math.max(x.n || 0, e.n || 0); x.f = Math.max(x.f || 0, e.f || 0); if (e.depuis && (!x.depuis || e.depuis < x.depuis)) x.depuis = e.depuis; }
      }
      for (const al of cb.albums || []) {
        const x = ca.albums.find((y) => y.id === al.id);
        if (!x) ca.albums.push(JSON.parse(JSON.stringify(al)));
        else x.cartes = [...new Set([...(x.cartes || []), ...(al.cartes || [])])];
      }
    }
    const db = b["riftdex-decks-v1"];
    if (db) {
      const da = r["riftdex-decks-v1"] || (r["riftdex-decks-v1"] = { decks: [] });
      const ids = new Set(da.decks.map((x) => x.id));
      for (const x of db.decks || []) if (!ids.has(x.id)) da.decks.push(JSON.parse(JSON.stringify(x)));
    }
    const sb = b["riftdex-souhaits-v1"];
    if (sb) {
      const sa = r["riftdex-souhaits-v1"] || (r["riftdex-souhaits-v1"] = { cartes: {} });
      for (const [id, e] of Object.entries(sb.cartes || {})) if (!sa.cartes[id]) sa.cartes[id] = e;
    }
    const gb = b["riftdex-gacha-v1"];
    if (gb) {
      const ga = r["riftdex-gacha-v1"] || (r["riftdex-gacha-v1"] = { cartes: {}, ouverts: {}, meilleure: null });
      ga.cartes = ga.cartes || {}; ga.ouverts = ga.ouverts || {};
      for (const [id, e] of Object.entries(gb.cartes || {})) {
        const x = ga.cartes[id];
        if (!x) ga.cartes[id] = { ...e }; else { x.n = Math.max(x.n || 0, e.n || 0); x.f = Math.max(x.f || 0, e.f || 0); }
      }
      for (const [s, n] of Object.entries(gb.ouverts || {})) ga.ouverts[s] = Math.max(ga.ouverts[s] || 0, n);
      if (gb.meilleure && (!ga.meilleure || gb.meilleure.valeur > ga.meilleure.valeur)) ga.meilleure = gb.meilleure;
    }
    return r;
  }
  function ecrireLocal(d) {
    for (const k of CLES) { if (d[k] !== undefined) localStorage.setItem(k, JSON.stringify(d[k])); else localStorage.removeItem(k); }
  }

  let synchroEnCours = null, aRefaire = false;
  function synchroniser(manuel) {
    if (!ACTIF || !ETAT.session) return Promise.resolve();
    if (synchroEnCours) { aRefaire = true; return synchroEnCours; }
    INFO.enCours = true; majIndicateur(); majPage();
    synchroEnCours = (async () => {
      try {
        await completerUtilisateur();
        for (let essai = 0; essai < 3; essai++) {
          const local = donneesLocales(), ligne = await lireCompte();
          const modifLocale = empreinte(local) !== ETAT.empreinte;
          if (!ligne) {
            if (vide(local)) { ETAT.version = null; ETAT.empreinte = empreinte(local); ecrireEtat(); break; }
            if (await envoyer(local, null)) break; else continue;
          }
          if (ETAT.version === ligne.version) {
            if (!modifLocale) break;
            if (await envoyer(local, ligne.version)) break; else continue;
          }
          // Le compte a changé depuis la dernière synchro de cet appareil (ou première liaison).
          const memeContenu = empreinte(local) === empreinte(ligne.donnees || {});
          if (memeContenu) { noterSynchro(ligne, local); break; }
          if (vide(local) || (ETAT.version !== null && !modifLocale)) { await appliquer(ligne); break; }
          const choix = await demanderConflit(local, ligne, ETAT.version === null);
          if (choix === "compte") { await appliquer(ligne); break; }
          if (choix === "attendre") break;
          const aEnvoyer = choix === "fusion" ? fusion(local, ligne.donnees || {}) : local;
          if (choix === "fusion") { await copieDeSecurite(); ecrireLocal(aEnvoyer); }
          if (await envoyer(aEnvoyer, ligne.version)) {
            if (choix === "fusion") { sessionStorage.setItem("riftdex-compte-toast", "Données fusionnées et synchronisées"); location.reload(); }
            break;
          }
        }
        INFO.erreur = "";
        if (manuel) toast("Synchronisation terminée");
      } catch (e) {
        if (e.code !== "deconnecte") INFO.erreur = e.message;
        if (manuel) toast(e.message);
      } finally {
        INFO.enCours = false; synchroEnCours = null; majIndicateur(); majPage();
        if (aRefaire) { aRefaire = false; synchroniser(); }
      }
    })();
    return synchroEnCours;
  }

  // Les deux versions ont changé : on demande laquelle garder (aucune perte silencieuse).
  function demanderConflit(local, ligne, premiere) {
    return new Promise((ok) => {
      const dlg = document.createElement("dialog");
      dlg.className = "dialogue-compte";
      const quand = ligne.maj ? new Date(ligne.maj).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" }) : "";
      dlg.innerHTML = `<form method="dialog">
        <h2>${premiere ? "Ce navigateur a déjà des données" : "Deux versions différentes"}</h2>
        <p>${premiere ? "Votre compte contient déjà une sauvegarde. Que voulez-vous faire ?" : "Vos données ont changé ici et sur un autre appareil depuis la dernière synchronisation."}</p>
        <dl>
          <dt>Ce navigateur</dt><dd>${esc(texteResume(resume(local)))}</dd>
          <dt>Votre compte</dt><dd>${esc(texteResume(resume(ligne.donnees || {})))}${quand ? ` <small>(${esc(quand)}${ligne.appareil ? ", " + esc(ligne.appareil) : ""})</small>` : ""}</dd>
        </dl>
        <div class="choix-compte">
          <button value="fusion" class="bouton-principal">Fusionner les deux</button>
          <button value="local">Garder ce navigateur</button>
          <button value="compte">Garder le compte</button>
        </div>
        <p class="petit">Fusionner garde toutes les cartes (le plus grand nombre d'exemplaires), tous les decks et tous les souhaits. Dans tous les cas, l'état actuel de ce navigateur reste disponible dans « Restaurer une version précédente » (Ma collection).</p>
      </form>`;
      document.body.appendChild(dlg);
      dlg.addEventListener("close", () => { const v = dlg.returnValue; dlg.remove(); ok(["fusion", "local", "compte"].includes(v) ? v : "attendre"); });
      INFO.conflit = true;
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    }).finally(() => { INFO.conflit = false; });
  }

  // Appelé par app.js à chaque modification (collection, decks, souhaits, Pack Vault).
  let minuteur = null;
  function changement() {
    if (!ACTIF || !ETAT.session) return;
    majIndicateur();
    clearTimeout(minuteur);
    minuteur = setTimeout(() => synchroniser(), 2500);
  }

  /* ---------- Indicateur dans la barre ---------- */
  function etatSynchro() {
    if (!ACTIF) return { cls: "", txt: "Comptes non activés" };
    if (!ETAT.session) return { cls: "", txt: "Non connecté" };
    if (INFO.erreur) return { cls: "ko", txt: INFO.erreur };
    if (INFO.enCours) return { cls: "attente", txt: "Synchronisation…" };
    if (empreinte(donneesLocales()) !== ETAT.empreinte) return { cls: "attente", txt: "Modifications en attente d'envoi" };
    return { cls: "ok", txt: "Synchronisé" };
  }
  function majIndicateur() {
    const a = document.getElementById("lienCompte");
    if (!a) return;
    const e = etatSynchro();
    a.dataset.etat = e.cls;
    a.title = e.txt;
    const t = a.querySelector(".txt-compte");
    if (t) t.textContent = ETAT.session ? "Mon compte" : "Se connecter";
  }

  /* ---------- Page #/compte ---------- */
  let conteneur = null;
  const quand = (iso) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });
  function majPage() {
    if (!conteneur || !document.body.contains(conteneur) || !location.hash.startsWith("#/compte")) return;
    const st = conteneur.querySelector("#etatSynchro");
    if (st && ETAT.session && INFO.mode !== "nouveau-mdp") st.innerHTML = htmlEtat();
    else rendre();
  }
  function htmlEtat() {
    const e = etatSynchro();
    return `<span class="pastille-compte" data-etat="${e.cls}"></span> ${esc(e.txt)}${ETAT.derniere && !INFO.enCours && !INFO.erreur ? `<br><small>Dernière version du compte : ${esc(quand(ETAT.derniere.date))}${ETAT.derniere.appareil ? ", " + esc(ETAT.derniere.appareil) : ""}</small>` : ""}`;
  }
  function messages() {
    return `${INFO.message ? `<p class="msg-compte ok" role="status">${esc(INFO.message)}</p>` : ""}${INFO.erreur && !ETAT.session ? `<p class="msg-compte ko" role="alert">${esc(INFO.erreur)}</p>` : ""}`;
  }
  function rendre() {
    if (!conteneur) return;
    const ent = `<div class="conteneur"><header class="entete-simple"><h1>Mon compte</h1>
      <p>Un compte par adresse e-mail pour retrouver votre collection, vos albums, vos decks, vos souhaits et votre Pack Vault sur tous vos appareils.</p></header></div>`;
    if (!ACTIF) {
      conteneur.innerHTML = ent + `<div class="conteneur"><div class="page-compte"><section class="carte-compte"><h2>Bientôt disponible</h2>
        <p>Les comptes ne sont pas encore activés sur ce site. En attendant, vos données restent enregistrées dans ce navigateur et dans la sauvegarde automatique (Ma collection).</p></section></div></div>`;
      return;
    }
    if (INFO.mode === "nouveau-mdp" && ETAT.session) {
      conteneur.innerHTML = ent + `<div class="conteneur"><div class="page-compte"><section class="carte-compte">${messages()}
        <h2>Nouveau mot de passe</h2>
        <form id="fNouveauMdp" class="form-compte">
          <label>Nouveau mot de passe<input type="password" name="mdp" autocomplete="new-password" minlength="6" required></label>
          <button class="bouton-principal">Enregistrer</button>
        </form></section></div></div>`;
      return;
    }
    if (!ETAT.session) {
      const lien = INFO.mode === "lien", oubli = INFO.mode === "oubli";
      conteneur.innerHTML = ent + `<div class="conteneur"><div class="page-compte"><section class="carte-compte">${messages()}
        <h2>${lien ? "Recevoir un lien de connexion" : oubli ? "Mot de passe oublié" : "Connexion ou inscription"}</h2>
        <form id="fCompte" class="form-compte" data-mode="${esc(INFO.mode)}">
          <label>Adresse e-mail<input type="email" name="email" autocomplete="email" required value="${esc(INFO.email || "")}"></label>
          ${lien || oubli ? "" : `<label>Mot de passe<input type="password" name="mdp" autocomplete="current-password" minlength="6" required></label>`}
          <div class="boutons-compte">
            ${lien ? `<button class="bouton-principal" value="lien">Envoyer le lien</button>`
              : oubli ? `<button class="bouton-principal" value="oubli">Envoyer un lien de réinitialisation</button>`
              : `<button class="bouton-principal" value="connexion">Se connecter</button><button value="inscription">Créer un compte</button>`}
          </div>
        </form>
        <p class="liens-compte">${lien || oubli ? `<button type="button" class="lien" data-mode="">Revenir à la connexion par mot de passe</button>`
          : `<button type="button" class="lien" data-mode="lien">Recevoir un lien de connexion par e-mail</button><button type="button" class="lien" data-mode="oubli">Mot de passe oublié ?</button>`}</p>
        </section>
        <section class="carte-compte discret"><h2>Comment ça marche</h2>
          <p>Vos données actuelles sont gardées : à la première connexion, si votre compte contient déjà une sauvegarde, vous choisissez de fusionner les deux ou d'en garder une. Ensuite, chaque modification est envoyée automatiquement.</p>
          <p>Le compte ne sert qu'à la synchronisation : votre adresse n'est utilisée que pour vous connecter.</p></section></div></div>`;
      return;
    }
    conteneur.innerHTML = ent + `<div class="conteneur"><div class="page-compte"><section class="carte-compte">${messages()}
        <h2>Connecté</h2>
        <p class="email-compte">${esc(ETAT.session.email || "")}</p>
        <p id="etatSynchro" class="etat-sauv">${htmlEtat()}</p>
        <div class="boutons-compte">
          <button type="button" class="bouton-principal" id="synchroMaintenant">Synchroniser maintenant</button>
          <button type="button" id="deconnexion">Se déconnecter</button>
        </div>
        <p class="petit">Synchronisé : collection et albums, decks, liste de souhaits, Pack Vault. Les réglages d'affichage et la partie en cours sur la table de jeu restent propres à chaque appareil.</p>
      </section>
      <section class="carte-compte"><h2>Mot de passe</h2>
        <form id="fChangerMdp" class="form-compte">
          <label>Nouveau mot de passe<input type="password" name="mdp" autocomplete="new-password" minlength="6" required></label>
          <button>Changer le mot de passe</button>
        </form></section>
      <section class="carte-compte danger"><h2>Supprimer le compte</h2>
        <p>Supprime votre compte et la sauvegarde en ligne. Les données de ce navigateur sont conservées.</p>
        <button type="button" id="supprimerCompte">Supprimer mon compte</button></section></div></div>`;
  }
  async function surEnvoi(e) {
    const f = e.target;
    if (!location.hash.startsWith("#/compte") || !["fCompte", "fNouveauMdp", "fChangerMdp"].includes(f.id)) return;
    e.preventDefault();
    const action = e.submitter?.value || (f.id === "fCompte" ? (f.dataset.mode || "connexion") : f.id);
    const email = f.email?.value.trim(), mdp = f.mdp?.value;
    if (email) INFO.email = email;
    const boutons = f.querySelectorAll("button");
    boutons.forEach((b) => (b.disabled = true));
    INFO.message = ""; INFO.erreur = "";
    try {
      if (action === "connexion") {
        garderSession(await appel("/auth/v1/token?grant_type=password", { methode: "POST", corps: { email, password: mdp } }));
        INFO.message = ""; rendre(); majIndicateur(); toast("Connecté");
        await synchroniser();
      } else if (action === "inscription") {
        const j = await appel("/auth/v1/signup?redirect_to=" + encodeURIComponent(adresseRetour()), { methode: "POST", corps: { email, password: mdp } });
        if (j && j.access_token) { garderSession(j); rendre(); majIndicateur(); await synchroniser(); }
        else { INFO.message = `Compte créé. Ouvrez le lien envoyé à ${email} pour confirmer votre adresse, puis connectez-vous.`; rendre(); }
      } else if (action === "lien") {
        await appel("/auth/v1/otp?redirect_to=" + encodeURIComponent(adresseRetour()), { methode: "POST", corps: { email, create_user: true } });
        INFO.message = `Lien envoyé à ${email}. Ouvrez-le sur cet appareil pour vous connecter.`; rendre();
      } else if (action === "oubli") {
        await appel("/auth/v1/recover?redirect_to=" + encodeURIComponent(adresseRetour()), { methode: "POST", corps: { email } });
        INFO.message = `Si un compte existe pour ${email}, un lien de réinitialisation vient d'être envoyé.`; rendre();
      } else if (action === "fNouveauMdp" || action === "fChangerMdp") {
        await avecJeton("/auth/v1/user", { methode: "PUT", corps: { password: mdp } });
        const etaitRecup = INFO.mode === "nouveau-mdp";
        INFO.mode = ""; INFO.message = "Mot de passe enregistré."; rendre(); toast("Mot de passe enregistré");
        if (etaitRecup) synchroniser();
      }
    } catch (err) {
      INFO.erreur = err.message;
      if (ETAT.session) toast(err.message); else rendre();
    } finally { boutons.forEach((b) => (b.disabled = false)); }
  }
  async function surClic(e) {
    const m = e.target.closest("[data-mode]");
    if (m && m.matches("button")) { INFO.mode = m.dataset.mode; INFO.message = ""; INFO.erreur = ""; rendre(); return; }
    if (e.target.id === "synchroMaintenant") { INFO.erreur = ""; synchroniser(true); return; }
    if (e.target.id === "deconnexion") {
      if (!confirm("Se déconnecter ? Vos données restent dans ce navigateur, mais ne seront plus synchronisées.")) return;
      const s = ETAT.session;
      ETAT = { session: null, version: null, empreinte: null, derniere: null }; ecrireEtat();
      INFO = { mode: "", message: "Vous êtes déconnecté.", erreur: "", conflit: false, enCours: false };
      appel("/auth/v1/logout", { methode: "POST", jeton: s.access_token }).catch(() => {});
      rendre(); majIndicateur();
      return;
    }
    if (e.target.id === "supprimerCompte") {
      const saisie = prompt("Pour supprimer définitivement votre compte et sa sauvegarde en ligne, tapez SUPPRIMER :");
      if (saisie === null) return;
      if (saisie.trim().toUpperCase() !== "SUPPRIMER") { toast("Suppression annulée"); return; }
      try {
        await avecJeton("/rest/v1/rpc/supprimer_mon_compte", { methode: "POST", corps: {} });
        ETAT = { session: null, version: null, empreinte: null, derniere: null }; ecrireEtat();
        INFO = { mode: "", message: "Compte supprimé. Les données de ce navigateur sont conservées.", erreur: "", conflit: false, enCours: false };
        rendre(); majIndicateur();
      } catch (err) { toast(err.message); }
    }
  }
  function page(app) {
    conteneur = app;
    document.title = "Mon compte · Riftdex";
    rendre();
    app.onsubmit = surEnvoi;
    app.onclick = surClic;
  }

  /* ---------- Démarrage ---------- */
  function demarrer() {
    majIndicateur();
    const t = sessionStorage.getItem("riftdex-compte-toast");
    if (t) { sessionStorage.removeItem("riftdex-compte-toast"); setTimeout(() => toast(t), 400); }
    if (!ACTIF) return;
    if (ETAT.session && INFO.mode !== "nouveau-mdp") synchroniser();
    let dernier = Date.now();
    const auRetour = () => { if (document.visibilityState === "visible" && Date.now() - dernier > 20000 && !INFO.conflit) { dernier = Date.now(); synchroniser(); } };
    document.addEventListener("visibilitychange", auRetour);
    window.addEventListener("focus", auRetour);
    window.addEventListener("online", () => { if (!INFO.conflit) synchroniser(); });
    // Une autre fenêtre du même navigateur a synchronisé : on relit l'état.
    window.addEventListener("storage", (e) => { if (e.key === CLE_ETAT) { ETAT = lireEtat(); majIndicateur(); majPage(); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else setTimeout(demarrer, 0);

  window.RiftdexCompte = { page, changement, actif: ACTIF };
})();
