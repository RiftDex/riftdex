// Fabrique assets/app.en.js, la version anglaise du site, à partir de assets/app.js et de scripts/textes-en.json.
// Le français reste la seule source : après un changement de texte dans app.js, ajouter sa traduction puis relancer
//   npm i --no-save acorn && node scripts/traduire.js
// Les phrases sont relevées entières, les parties calculées devenant {0}, {1}… : on peut donc changer l'ordre des mots.
// « --verifier » s'arrête en erreur s'il manque une traduction ; « --lister » affiche toutes les phrases relevées.
const fs = require("fs"), path = require("path"), acorn = require("acorn");
const RACINE = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(RACINE, "assets/app.js"), "utf8");
const TEXTES = JSON.parse(fs.readFileSync(path.join(__dirname, "textes-en.json"), "utf8"));
const arbre = acorn.parse(src, { ecmaVersion: 2022 });
const relevees = new Map(), utiles = new Set();
const ligne = (p) => src.slice(0, p).split("\n").length;
const LETTRES = /[A-Za-zÀ-ÿ]{2}|[À-ÿ]|N°/;
const ATTRIBUTS = new Set(["aria-label", "title", "placeholder", "alt"]);

function traduction(cle, pos, genre) {
  // Numéros propres à la phrase : ajouter une expression ailleurs dans le gabarit ne casse pas la traduction.
  const numeros = [];
  const k = cle.replace(/\{(\d+)\}/g, (m, i) => `{${numeros.push(i) - 1}}`).replace(/\s+/g, " ").trim();
  if (!LETTRES.test(k.replace(/\{\d+\}/g, ""))) return null;
  if (!relevees.has(k)) relevees.set(k, { ligne: ligne(pos), genre });
  if (!Object.hasOwn(TEXTES, k)) return null;
  utiles.add(k);
  // Les espaces au bord comptent (une phrase peut être la suite d'une autre) : on garde ceux d'origine.
  return cle.match(/^\s*/)[0] + TEXTES[k].replace(/\{(\d+)\}/g, (m, i) => `{${numeros[i]}}`) + cle.match(/\s*$/)[0];
}

// Découpe un gabarit HTML en textes et en attributs visibles ; {n} tient la place de la n-ième expression.
function gabarit(brut, pos) {
  if (!/[<>]|="/.test(brut)) return traduction(brut, pos, "texte") ?? brut;
  let sortie = "", i = 0, dansBalise = /^[^<]*>/.test(brut) && /^[^<]*"[^<>]*>/.test(brut);
  while (i < brut.length) {
    if (dansBalise) {
      const attr = /^([\w-]+)="([^"]*)("|$)/.exec(brut.slice(i));
      if (attr) {
        const t = ATTRIBUTS.has(attr[1]) ? traduction(attr[2], pos, attr[1]) : null;
        sortie += attr[1] + '="' + (t ?? attr[2]) + attr[3]; i += attr[0].length; continue;
      }
      if (brut[i] === ">") dansBalise = false;
      sortie += brut[i++];
    } else {
      let f = brut.indexOf("<", i); if (f < 0) f = brut.length;
      const texte = brut.slice(i, f);
      sortie += traduction(texte, pos, "texte") ?? texte;
      i = f;
      if (i < brut.length) { dansBalise = true; sortie += brut[i++]; }
    }
  }
  return sortie;
}

const estS = (n) => n.type === "Literal" && /^[a-zé]*s$/.test(n.value) || n.type === "Literal" && n.value === "s";
function enfants(n) {
  const r = [];
  for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => x?.type && r.push(x)); else if (v?.type) r.push(v); }
  return r.sort((a, b) => a.start - b.start);
}
function rendre(n) {
  if (n.type === "VariableDeclarator" && /^LANGUE$/.test(n.id.name)) return 'LANGUE = "en"';
  if (n.type === "VariableDeclarator" && /^EN_/.test(n.id.name || "")) return src.slice(n.start, n.end); // tables déjà en anglais
  if (n.type === "Literal" && typeof n.value === "string") {
    const t = gabarit(n.value, n.start);
    return t === n.value ? src.slice(n.start, n.end) : JSON.stringify(t);
  }
  if (n.type === "TemplateLiteral") {
    const brut = n.quasis.map((q, i) => q.value.raw + (i < n.expressions.length ? `{${i}}` : "")).join("");
    const t = gabarit(brut, n.start);
    return "`" + t.replace(/\{(\d+)\}/g, (m, i) => (n.expressions[i] ? "${" + rendre(n.expressions[i]) + "}" : m)) + "`";
  }
  // Comparaison à un mot de code (page === "carte") : ce n'est pas un texte affiché.
  if (n.type === "BinaryExpression" && /^[!=]==?$/.test(n.operator) && [n.left, n.right].some((x) => x.type === "Literal" && /^[a-z-]+$/.test(x.value))) {
    const f = (x) => (x.type === "Literal" ? src.slice(x.start, x.end) : rendre(x));
    return src.slice(n.start, n.left.start) + f(n.left) + src.slice(n.left.end, n.right.start) + f(n.right) + src.slice(n.right.end, n.end);
  }
  // Pluriel : « 0 carte » en français, « 0 cards » en anglais.
  if (n.type === "ConditionalExpression" && estS(n.consequent) && n.test.type === "BinaryExpression" && n.test.operator === ">" && n.test.right.value === 1)
    {
    const t = n.test;
    return src.slice(n.start, t.left.start) + rendre(t.left) + src.slice(t.left.end, t.right.start).replace(">", "!==") + "1" +
      src.slice(t.right.end, n.consequent.start) + rendre(n.consequent) + src.slice(n.consequent.end, n.alternate.start) + rendre(n.alternate) + src.slice(n.alternate.end, n.end);
  }
  let r = "", p = n.start, vus = -1;
  for (const e of enfants(n)) { if (e.start < vus) continue; r += src.slice(p, e.start) + rendre(e); p = vus = e.end; }
  return r + src.slice(p, n.end);
}

const corps = src.slice(0, arbre.start) + rendre(arbre) + src.slice(arbre.end);
acorn.parse(corps, { ecmaVersion: 2022 });
const FR = /[àâéèêëîïôùûçœ’]|\b(?:le|la|les|un|une|des|du|de|et|ou|dans|sur|votre|vos|cartes?|prix|aucune?|par|pour|Voir|Retirer|Ajouter|Nom|Tous|Toutes?)\b/;
// Sélecteurs, classes et identifiants qui ressemblent à du français.
const CODE = /^[#.[]|^[a-z]+(-[a-z]+)+$|^(une|prix)$/;
const manque = [...relevees].filter(([k]) => !CODE.test(k) && !Object.hasOwn(TEXTES, k) && FR.test(k.replace(/\{\d+\}/g, "")));
if (process.argv.includes("--lister")) for (const [k, v] of relevees) console.log(`${v.ligne}\t${v.genre}\t${k}`);
else {
  fs.writeFileSync(path.join(RACINE, "assets/app.en.js"), "// Fichier fabriqué par scripts/traduire.js : ne pas le modifier à la main, changer app.js ou scripts/textes-en.json.\n" + corps);
  const inutiles = Object.keys(TEXTES).filter((k) => !utiles.has(k));
  console.log(`${utiles.size} phrases traduites, ${manque.length} sans traduction, ${inutiles.length} traductions inutilisées`);
  manque.forEach(([k, v]) => console.log(`  ligne ${v.ligne} : ${k}`));
  if (inutiles.length) console.log("  inutilisées : " + inutiles.join(" | "));
  if (manque.length && process.argv.includes("--verifier")) process.exit(1);
}
