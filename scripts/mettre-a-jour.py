#!/usr/bin/env python3
"""Met à jour la base de cartes Riftbound du site.

Usage : python scripts/mettre-a-jour.py
Télécharge la galerie officielle (FR + EN) et les promos de Riftcodex,
puis réécrit data/*.json et data/data.js. Aucune image n'est téléchargée :
les fichiers ne contiennent que les liens vers les images officielles.
Ne dépend que de la bibliothèque standard de Python 3.8+.
"""
import collections
import datetime
import html
import json
import os
import re
import urllib.parse
import urllib.request

RACINE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(RACINE, "data")
UA = {"User-Agent": "Mozilla/5.0 (riftbound-cardex)"}
GALERIE = "https://playriftbound.com/{}/card-gallery/"
RIFTCODEX = "https://api.riftcodex.com/cards?size=100&page={}"

# Noms français des extensions (la galerie FR laisse certains noms en anglais).
SET_FR = {
    "OGN": "Origines",
    "OGS": "Origines : Proving Grounds",
    "SFD": "Armes spirituelles",
    "UNL": "Déchaînement",
    "VEN": "Vendetta",
    "RAD": "Radiance",
}
PROMOS = {
    "OPP": "Promos Organized Play",
    "PR": "Promos diverses",
    "JDG": "Promos Juge",
}
CARDMARKET = "https://downloads.s3.cardmarket.com/productCatalog/{}"
CM_PAGE = "https://www.cardmarket.com/fr/Riftbound/Products?idProduct={}"
# Extensions Cardmarket (jeu n° 22) qui correspondent aux extensions de la galerie.
CM_SETS = {6286: "OGN", 6289: "OGS", 6399: "SFD", 6491: "UNL", 6587: "VEN", 6659: "RAD"}
# Extensions promotionnelles Cardmarket : code, nom français, ordre d'affichage.
CM_PROMOS = {
    6322: ("P-OGN", "Promos Origines : Nexus Night, Arcane, Worlds 2025"),
    6480: ("P-PRK", "Promos Project K"),
    6483: ("P-SFD", "Promos Armes spirituelles : Nexus Night, Lunar Revel"),
    6567: ("P-UNL", "Promos Déchaînement : Nexus Night"),
    6588: ("P-VEN", "Promos Vendetta : Nexus Night, Gift of the Rift"),
    6681: ("SGB", "Coffret Secret Garden"),
    6705: ("T1W", "Riftbound x T1 Worlds 2025"),
    6921: ("P-RAD", "Promos Radiance : Nexus Night"),
    6938: ("KDA", "Coffret K/DA Couture Collection"),
    6947: ("LEG", "Légendes promotionnelles"),
    6959: ("W26", "Worlds Bundle 2026"),
    6995: ("TOK", "Jetons promotionnels"),
}
# Extensions où les promos Riftcodex « OPP » ont la même image (Nexus Night, légendes métal, Project K).
CM_NEXUS = {6322, 6483, 6567, 6588, 6921, 6947, 6480}

TCGCSV = "https://tcgcsv.com/tcgplayer/89/{}"
# Groupes TCGplayer où chercher la vraie image d'une carte, selon son extension Cardmarket.
TCG_PROMOS = [24528, 24343, 24552]
TCG_GROUPES = {
    6938: [24943], 6705: [24861], 6681: [24797], 6588: [24901] + TCG_PROMOS,
    6959: [24502] + TCG_PROMOS, 6286: [24344], 6289: [24439], 6399: [24519], 6491: [24560],
    6587: [24698], 6659: [24819],
}

# Visuels officiels des extensions : illustrations sans logo ni texte (serveur d'images de Riot, rien n'est téléchargé).
ART = "https://cmsassets.rgpub.io/sanity/images/dsfx7636/news_live/{}?accountingTag=RB"
SET_ART = {
    "OGN": ART.format("b978bef29b49e1193eb3d3b87db652f25adae575-1920x1080.jpg"),
    "OGS": ART.format("dee0abcb5fe6c41a37d6a88ab358dbb8f93a498a-1920x1080.jpg"),
    "SFD": ART.format("ae5e518ce8015ed5d796008422d61f16f0c9bbdc-1920x1080.jpg"),
    "UNL": ART.format("d220b74840b42967277782e45579b320ae141175-2312x1300.jpg"),
    "VEN": ART.format("2e739864ab92f78f14a32968283ea66669a6c6a9-4800x2700.jpg"),
    "RAD": ART.format("06f598de7c6f88948da3d5144d40c966f2609931-3166x1781.jpg"),
    "OPP": ART.format("70cfdf8115f4729e651626f77e61340a90a6dd9e-1920x1080.jpg"),
    "PR": ART.format("8ec0acf847dc61c9ba69d932e47563f432fce672-1920x1080.jpg"),
    "P-UNL": ART.format("70cfdf8115f4729e651626f77e61340a90a6dd9e-1920x1080.jpg"),
    "KDA": ART.format("e5110a21f3633ca90a4a132ac3332230df5d18d0-2500x1407.jpg"),
    "T1W": ART.format("1fadd760f522f5052ee25ef991f49fc96b5f3217-1920x1080.jpg"),
    "SGB": ART.format("e2b33b5cfa1183dcebd659aed674f430edc112e1-1630x917.jpg"),
    "P-OGN": ART.format("a462e7800b43c343b1ff3eb83ccd9e138e8fa7f3-1920x1080.jpg"),
    "P-SFD": ART.format("9edf0a9439d3c6b4ab1c93154ba8e013b69ea237-1920x1080.jpg"),
    "P-VEN": ART.format("a6fa29e1d36a00f80ccdedffea3274769351cb96-4800x2700.jpg"),
    "P-RAD": ART.format("08da730c513dd6d217dc71e5ae37193f46ebcadf-4623x2600.jpg"),
    "W26": ART.format("a3d88bb147730473da2e88801cd427ac0ddd4fc2-1920x1080.jpg"),
    "P-PRK": ART.format("b3d91f060d608ca4b7fe65d4fba1ce7ed9a1bca3-3360x1890.jpg"),
    "LEG": ART.format("de0e7ac38800ea37de63fa1632df67aff62691f0-1920x1080.jpg"),
    "TOK": ART.format("c7948c1967d0faf5bda957bc0e2c3a89b3cc8753-1920x1080.jpg"),
}
ORDRE_VARIANTE = {"standard": 0, "hors-série": 1, "alt-art": 2, "signature": 3, "promo": 4, "autre version": 5}

TYPE_FR = {"unit": "Unité", "spell": "Sort", "gear": "Équipement", "legend": "Légende",
           "battlefield": "Champ de bataille", "rune": "Rune", "champion": "Champion",
           "token": "Jeton", "signature": "Signature"}
RARETE_FR = {"common": "Commun", "uncommon": "Peu commun", "rare": "Rare", "epic": "Épique",
             "showcase": "Showcase", "promo": "Promo"}


def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode("utf-8")


def galerie(locale):
    html = get(GALERIE.format(locale))
    m = re.search(r'<script id="__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    page = json.loads(m.group(1))["props"]["pageProps"]["page"]
    return next(b for b in page["blades"] if b.get("type") == "riftboundCardGallery")


def riftcodex():
    cartes, page = [], 1
    while True:
        d = json.loads(get(RIFTCODEX.format(page)))
        cartes += d["items"]
        if page >= d.get("pages", 1):
            return cartes
        page += 1


def norm(t):
    return re.sub(r"[^a-z0-9]", "", (t or "").lower())


def cles_nom(c):
    """Les façons dont Cardmarket peut nommer la carte (« Champion, Titre », titre seul…)."""
    nom = c["nom"]
    if c["source"] == "riftcodex":
        nom = re.sub(r"\s*\([^)]*\)$", "", nom).replace(" - ", ", ")
    cles = {norm(nom)}
    if c.get("sous_titre"):
        cles.add(norm(nom + ", " + c["sous_titre"]))
        cles.add(norm(c["sous_titre"] + ", " + nom))
    if c["source"] != "riftcodex" and nom.endswith(")"):  # jetons « Recruit (DE) » : « Recruit » chez Cardmarket
        cles.add(norm(re.sub(r"\s*\([^)]*\)$", "", nom)))
    return cles


def correspond(c, cle_produit):
    if cle_produit in cles_nom(c):
        return True
    # Légendes : la galerie ne donne que le titre (« Heart of the Tempest »), Cardmarket ajoute le champion.
    return "Légende" in c["type"] and c["source"] != "riftcodex" and cle_produit.endswith(norm(c["nom"])) \
        and len(norm(c["nom"])) > 5


def cle_nom(c):
    return min(cles_nom(c), key=len)


def prix_carte(g, id_produit):
    if not g:
        return None
    return {"id_produit": id_produit, "url": CM_PAGE.format(id_produit),
            "tendance": g.get("trend") or None, "moyenne_30j": g.get("avg30"), "prix_bas": g.get("low"),
            "moyenne_7j": g.get("avg7"), "moyenne_1j": g.get("avg1"),
            "tendance_foil": g.get("trend-foil") or None, "moyenne_30j_foil": g.get("avg30-foil"),
            "moyenne_7j_foil": g.get("avg7-foil"), "moyenne_1j_foil": g.get("avg1-foil"),
            "prix_bas_foil": g.get("low-foil")}


def cardmarket(cartes, promos_rc, sets):
    """Ajoute les prix Cardmarket et crée les cartes promo que seule Cardmarket recense."""
    produits = json.loads(get(CARDMARKET.format("productList/products_singles_22.json")))["products"]
    guide = json.loads(get(CARDMARKET.format("priceGuide/price_guide_22.json")))
    prix = {g["idProduct"]: g for g in guide["priceGuides"]}
    produits.sort(key=lambda p: p["idProduct"])
    toutes = cartes + promos_rc
    par_nom = collections.defaultdict(list)
    for c in toutes:
        for k in cles_nom(c):
            par_nom[k].append(c)
    par_set = collections.defaultdict(list)
    for c in cartes:
        par_set[c["set"]].append(c)
    rang = lambda c: (ORDRE_VARIANTE.get(c["variante"], 9), c["numero"], c["id"])

    # 1. Extensions principales : produits et cartes de même nom, appariés dans l'ordre.
    groupes = collections.defaultdict(list)
    for p in produits:
        if p["idExpansion"] in CM_SETS:
            groupes[(CM_SETS[p["idExpansion"]], norm(p["name"]))].append(p)
    restants = [p for p in produits if p["idExpansion"] not in CM_SETS]
    for (sid, nom), prods in groupes.items():
        libres = [c for c in par_set[sid] if "prix" not in c and correspond(c, nom)]
        # Nom exact d'abord : « Blade of the Exile » n'est pas une version de la légende « The Exile ».
        candidates = sorted([c for c in libres if nom in cles_nom(c)] or libres, key=rang)
        for i, p in enumerate(prods):
            if i < len(candidates):
                candidates[i]["prix"] = prix_carte(prix.get(p["idProduct"]), p["idProduct"])
                if len(prods) > 1:
                    candidates[i]["prix"]["appariement"] = "approximatif"
            else:
                restants.append(dict(p, _set=sid))

    # 2. Promos et versions que seule Cardmarket recense.
    rc_libres = collections.defaultdict(list)
    for c in promos_rc:
        rc_libres[cle_nom(c)].append(c)
        for k in cles_nom(c):
            if k != cle_nom(c):
                rc_libres[k].append(c)
    nouvelles, pris = [], set()
    compteur = collections.Counter()
    for p in restants:
        if "_set" in p:
            sid, nom_set = p["_set"], None
        elif p["idExpansion"] in CM_PROMOS:
            sid, nom_set = CM_PROMOS[p["idExpansion"]]
        else:
            sid, nom_set = "CM%d" % p["idExpansion"], "Autres produits Cardmarket"
        if nom_set and sid not in sets:
            sets[sid] = {"id": sid, "nom": nom_set, "nom_en": None, "nb_officiel": None,
                         "categorie": "promo", "id_cardmarket": p["idExpansion"]}
        cle = norm(p["name"])
        # Une promo Riftcodex du même nom fournit image et texte ; sinon la version standard.
        libres = [c for c in rc_libres.get(cle, []) if id(c) not in pris
                  and (p["idExpansion"] in CM_NEXUS or c["set"] != "OPP")]
        if libres and p["idExpansion"] in CM_PROMOS:
            source = libres[0]
            pris.add(id(source))
            image_exacte = True
        else:
            modeles = rc_libres.get(cle, []) + sorted(par_nom.get(cle, []) or [c for c in cartes if correspond(c, cle)], key=rang)
            source = modeles[0] if modeles else None
            image_exacte = False
        compteur[sid] += 1
        base = dict(source) if source else {
            "nom": p["name"], "sous_titre": None, "type": [], "super_type": [], "rarete": None,
            "rarete_id": None, "domaines": [], "domaines_id": [], "energie": None, "puissance": None,
            "power": None, "bonus_puissance": None, "texte": None, "effet": None, "illustrateurs": [],
            "tags": [], "image": None, "orientation": "portrait"}
        if source and "," in p["name"] and source["source"] != "riftcodex":
            base["nom"] = p["name"]
            base["sous_titre"] = None
        elif source and source["source"] == "riftcodex":
            base["nom"] = p["name"]
        base.update({
            "id": "cm-%d" % p["idProduct"], "code": "%s-%03d" % (sid, compteur[sid]), "set": sid,
            "numero": compteur[sid], "variante": "promo" if nom_set else "autre version",
            "source": "cardmarket", "image_exacte": image_exacte and bool(base.get("image")),
            "_exp": p["idExpansion"],
            "prix": prix_carte(prix.get(p["idProduct"]), p["idProduct"]),
        })
        if base["rarete_id"] not in (None, "promo") and nom_set:
            base["rarete"], base["rarete_id"] = "Promo", "promo"
        nouvelles.append(base)

    # Les promos Riftcodex qui n'ont aucun produit Cardmarket restent dans leur série.
    promos_restantes = [c for c in promos_rc if id(c) not in pris]
    return nouvelles, promos_restantes, guide.get("createdAt")


def images_tcgplayer(cartes, deja_utilises):
    """Donne aux cartes sans visuel exact la vraie image du produit TCGplayer correspondant."""
    groupes = json.loads(get(TCGCSV.format("groups")))["results"]
    produits = []
    for g in groupes:
        for p in json.loads(get(TCGCSV.format("%d/products" % g["groupId"])))["results"]:
            if not p.get("extendedData") or not p.get("imageCount") or "Oversized" in p["name"] \
                    or p["productId"] in deja_utilises:
                continue
            produits.append({"id": p["productId"], "groupe": g["groupId"],
                             "cle": norm(re.sub(r"\s*\([^)]*\)", "", p["name"])),
                             "qualif": " ".join(re.findall(r"\(([^)]*)\)", p["name"])),
                             "image": p["imageUrl"].replace("_200w", "_in_1000x1000")})
    produits.sort(key=lambda p: p["id"])
    pris, trouvees = set(), 0
    for c in sorted(cartes, key=lambda c: c["id"]):
        if c.get("image_exacte") is not False:
            continue
        exp = c.get("_exp")
        ordre = TCG_GROUPES.get(exp, TCG_PROMOS)
        cles = {norm(c["nom"])} | ({norm(c["nom"].split(",")[0])} if "//" in c["nom"] else set())
        candidats = [p for p in produits if p["id"] not in pris and p["cle"] in cles and p["groupe"] in ordre]
        if exp in CM_SETS:  # version hors-série d'une extension : jamais l'impression standard
            candidats = [p for p in candidats if p["qualif"]]
        if not candidats:
            continue
        candidats.sort(key=lambda p: (ordre.index(p["groupe"]), p["id"]))
        choix = candidats[0]
        pris.add(choix["id"])
        c["image"], c["image_exacte"], c["image_source"] = choix["image"], True, "tcgplayer"
        c["illustrateurs"] = []  # l'illustrateur de la version standard ne vaut pas pour cette image
        trouvees += 1
    return trouvees


def images_dotgg(cartes):
    """Visuels exacts relevés sur riftbound.gg (base dotgg) pour des promos absentes de TCGplayer.
    Liste figée dans scripts/images-dotgg.json : uniquement les correspondances sans ambiguïté
    (un seul produit Cardmarket et une seule promo dotgg de ce nom dans le même groupe).
    L'image reste un lien vers static.dotgg.gg, jamais une copie."""
    chemin = os.path.join(RACINE, "scripts", "images-dotgg.json")
    if not os.path.exists(chemin):
        return 0
    with open(chemin, encoding="utf-8") as f:
        table = json.load(f)["images"]
    trouvees = 0
    for c in cartes:
        code = table.get(c["id"])
        if not code or c.get("image_exacte") is not False:
            continue
        c["image"] = "https://static.dotgg.gg/riftbound/cards/%s.webp" % code
        c["image_exacte"], c["image_source"] = True, "dotgg"
        c["illustrateurs"] = []
        trouvees += 1
    return trouvees


def runes_tcgplayer(cartes, sets):
    """Runes des extensions dont la galerie ne publie pas les runes (Spiritforged, Unleashed…).
    Le catalogue TCGplayer donne la rareté de chaque version : R01 commune (celle des boosters),
    R01a showcase, R01b/R01c promo (Nexus Night…). On corrige la rareté des runes venues de Cardmarket
    et on ajoute les runes communes absentes, pour la liste du set et l'emplacement rune du Pack Vault."""
    ajoutees = 0
    for cm_id, sid in CM_SETS.items():
        runes = [c for c in cartes if c["set"] == sid and "Rune" in (c.get("type") or [])]
        if cm_id not in TCG_GROUPES or not runes:
            continue
        deja_communes = any(c.get("rarete_id") == "common" for c in runes)
        rarete_tcg, communes, prix_communes = {}, [], {}
        showcases = {c["nom"]: c["image"] for c in cartes if c["set"] == "OGN" and c.get("rarete_id") == "showcase"
                     and "Rune" in (c.get("type") or [])}
        for g in TCG_GROUPES[cm_id]:
            for p in json.loads(get(TCGCSV.format("%d/products" % g)))["results"]:
                ext = {e["name"]: e["value"] for e in p.get("extendedData") or []}
                if not p["name"].split(" (")[0].endswith(" Rune"):
                    continue
                rarete_tcg[p["productId"]] = ext.get("Rarity")
                if ext.get("Rarity") == "Common":
                    communes.append((ext.get("Number") or "", p))
        for c in runes:
            m = re.search(r"/product/(\d+)_", c.get("image") or "")
            r = m and rarete_tcg.get(int(m.group(1)))
            p = c.get("prix") or {}
            if c["source"] != "cardmarket":
                continue
            if not p.get("tendance_foil") and p.get("prix_bas_foil") is None and p.get("tendance"):
                # Vendue seulement en non foil : c'est la rune commune des boosters, pas une version à part.
                prix_communes.setdefault(c["nom"], c)
            elif r == "Showcase":
                c["rarete"], c["rarete_id"], c["variante"] = "Showcase", "showcase", "hors-série"
            elif not any(x is not c and x["nom"] == c["nom"] and x.get("rarete_id") == "showcase" for x in runes):
                # Seule rune foil de ce nom chez Cardmarket : la showcase, dont TCGplayer n'a pas encore le visuel.
                c["rarete"], c["rarete_id"], c["variante"] = "Showcase", "showcase", "hors-série"
                c.update({"image": None, "image_exacte": False, "image_standard": showcases.get(c["nom"])})
                c.pop("image_source", None)
        modeles = {c["nom"]: c for c in cartes if c["set"] == "OGN" and c.get("rarete_id") == "common"
                   and "Rune" in (c.get("type") or []) and c.get("variante") == "standard"}
        for numero, p in ([] if deja_communes else sorted(communes, key=lambda x: x[0])):
            nom = p["name"].split(" (")[0]
            if nom not in modeles or not re.fullmatch(r"R\d+", numero):
                continue
            c = dict(modeles[nom])
            c.update({"id": f"{sid.lower()}-{numero.lower()}", "code": f"{sid}-{numero}", "set": sid,
                      "numero": int(numero[1:]), "illustrateurs": [], "variante": "hors-série",
                      "source": "tcgplayer", "tcgplayer_id": p["productId"]})
            if p.get("imageCount"):
                c.update({"image": p["imageUrl"].replace("_200w", "_in_1000x1000"), "image_exacte": True, "image_source": "tcgplayer"})
            else:  # visuel pas encore publié : on montre celui d'Origines, étiqueté « Visuel standard »
                c.update({"image": None, "image_standard": modeles[nom]["image"], "image_exacte": False})
            c.pop("prix", None)
            if nom in prix_communes:  # même carte côté Cardmarket : son prix, et une seule fiche
                c["prix"] = prix_communes[nom]["prix"]
                cartes.remove(prix_communes.pop(nom))
            cartes.append(c)
            ajoutees += 1
    return ajoutees


# Recadrage (% gauche, haut, droite, bas) des photos de boosters TCGplayer posées sur fond blanc.
BOOSTER_CADRE = {635366: [24.3, 6.5, 75.8, 93.5], 693377: [19.2, 0, 80.7, 100], 711362: [19.4, 0.2, 80.5, 100]}


def boosters(sets):
    """Visuel officiel du booster de chaque extension (photo produit TCGplayer, en simple lien)."""
    par_groupe = {}
    for exp, sid in CM_SETS.items():
        for g in TCG_GROUPES.get(exp, []):
            par_groupe[g] = sid
    trouves = 0
    for g, sid in par_groupe.items():
        if sid not in sets:
            continue
        for p in json.loads(get(TCGCSV.format("%d/products" % g)))["results"]:
            if p["name"].endswith(" - Booster Pack") and p.get("imageCount"):
                sets[sid]["booster"] = {"image": p["imageUrl"].replace("_200w", "_in_1000x1000"),
                                        "cadre": BOOSTER_CADRE.get(p["productId"], [0, 0, 100, 100])}
                trouves += 1
                break
    return trouves


# Rares, épiques et showcases : ces cartes n'existent qu'en foil, donc un seul prix.
# Le fichier de Cardmarket donne quand même une colonne « normal » pour elles, mais elle est figée ou vide :
# la page Cardmarket affiche la colonne foil (vérifié sur Kai'Sa signée le 22/12/2026). On garde donc le foil.
RARETES_PRIX_UNIQUE = {"rare", "epic", "showcase"}
CHAMPS = ("tendance", "moyenne_30j", "moyenne_7j", "moyenne_1j", "prix_bas")


def prix_unique(toutes):
    """Renvoie (ids à prix unique, ids vendus seulement en foil) après avoir retiré les colonnes figées."""
    uniques, foils = set(), set()
    for c in toutes:
        p = c.get("prix")
        if not p:
            continue
        a_foil = any(p.get(k + "_foil") for k in ("tendance", "moyenne_30j", "prix_bas"))
        if c.get("rarete_id") in RARETES_PRIX_UNIQUE:
            for k in CHAMPS:
                if a_foil:
                    p[k] = p.get(k + "_foil")
                p[k + "_foil"] = None
            p["prix_unique"] = True
            uniques.add(c["id"])
        elif c.get("rarete_id") not in ("common", "uncommon") and a_foil and p.get("prix_bas") == p.get("prix_bas_foil"):
            # Promo sans version normale : Cardmarket répète le même prix le plus bas dans les deux colonnes.
            for k in CHAMPS:
                p[k] = None
            foils.add(c["id"])
    return uniques, foils


def historique(toutes, date_prix, ids_uniques=(), ids_foils=()):
    """Ajoute les prix du jour à data/historique.json (une entrée par jour) pour le graphique de valeur."""
    chemin = os.path.join(DATA, "historique.json")
    try:
        with open(chemin, encoding="utf-8") as f:
            h = json.load(f)
    except (OSError, ValueError):
        h = {"dates": [], "prix": {}}
    jour = (date_prix or datetime.date.today().isoformat())[:10]
    if jour in h["dates"]:
        i = h["dates"].index(jour)
    else:
        h["dates"].append(jour)
        i = len(h["dates"]) - 1
    for c in toutes:
        p = c.get("prix")
        if not p:
            continue
        serie = h["prix"].setdefault(c["id"], [])
        serie.extend([None] * (len(h["dates"]) - len(serie)))
        serie[i] = [p.get("tendance"), p.get("tendance_foil")]
    # Anciens points : on applique la même règle que prix_unique() (la colonne foil fait foi).
    for cid in ids_uniques:
        for q in h["prix"].get(cid, []):
            if q and q[1] is not None:
                q[0], q[1] = q[1], None
    for cid in ids_foils:
        for q in h["prix"].get(cid, []):
            if q and q[1] is not None:
                q[0] = None
    # Du 15 au 21/12/2026, une règle fausse gardait la colonne la moins chère : vraies valeurs rétablies ici
    # (et courbes rendues à la bonne version des quelques cartes mal appariées).
    corrections = os.path.join(RACINE, "scripts", "historique-corrections.json")
    if os.path.exists(corrections):
        with open(corrections, encoding="utf-8") as f:
            corr = json.load(f)
        for cid, valeurs in corr["prix"].items():
            serie = h["prix"].get(cid)
            for d, v in zip(corr["dates"], valeurs):
                i = h["dates"].index(d) if d in h["dates"] else -1
                if serie and 0 <= i < len(serie) and v is not None:  # null : ne rien toucher, 0 : point à effacer
                    serie[i] = [v, None] if v else None
    # Fiches fusionnées ou renommées : leur ancienne courbe ne sert plus.
    ids = {c["id"] for c in toutes}
    for cid in [k for k in h["prix"] if "*" in k and k not in ids]:
        del h["prix"][cid]
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(h, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(DATA, "historique.js"), "w", encoding="utf-8") as f:
        f.write("window.RIFTBOUND_HISTO = ")
        json.dump(h, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")


# data.js allégé : sans les valeurs vides ou par défaut, préfixe d'image raccourci.
# app.js remet tout en place au chargement (voir deplier() dans app.js) : garder les deux en accord.
CHAMPS_CARTE = ["sous_titre", "type", "super_type", "rarete", "rarete_id", "domaines", "domaines_id", "energie", "puissance",
                "power", "bonus_puissance", "texte", "effet", "illustrateurs", "tags", "image", "orientation", "variante", "source"]
DEFAUTS_CARTE = {"orientation": "portrait", "variante": "standard", "source": "galerie officielle"}
CHAMPS_PRIX = ["tendance", "moyenne_30j", "prix_bas", "moyenne_7j", "moyenne_1j",
               "tendance_foil", "moyenne_30j_foil", "moyenne_7j_foil", "moyenne_1j_foil", "prix_bas_foil"]
IMG_DEBUT, IMG_FIN = "https://cmsassets.rgpub.io/sanity/images/dsfx7636/", "?accountingTag=RB"


def compacter(c):
    c = dict(c)
    for k in CHAMPS_CARTE:
        if k in c and (c[k] is None or c[k] == [] or DEFAUTS_CARTE.get(k) == c[k]):
            del c[k]
    for k in ("image", "image_standard"):
        v = c.get(k)
        if v and v.startswith(IMG_DEBUT) and v.endswith(IMG_FIN):
            c[k] = "~" + v[len(IMG_DEBUT):-len(IMG_FIN)]
    if c.get("prix"):
        p = dict(c["prix"])
        if p.get("url") == "https://www.cardmarket.com/fr/Riftbound/Products?idProduct=%s" % p.get("id_produit"):
            del p["url"]
        for k in CHAMPS_PRIX:
            if k in p and p[k] is None:
                del p[k]
        c["prix"] = p
    return c


def fichier_partage(cid):
    """Nom de fichier sûr partout (Windows compris) ; même règle que fichierPartage() dans app.js."""
    return re.sub(r"[^a-z0-9-]", lambda m: "_%02x" % ord(m.group()), cid) + ".html"


LIBELLES_EN = {"Unité": "Unit", "Sort": "Spell", "Équipement": "Gear", "Légende": "Legend", "Champ de bataille": "Battlefield",
               "Commun": "Common", "Peu commun": "Uncommon", "Épique": "Epic"}


def pages_partage(toutes, sets):
    """Une petite page par carte dans data/partage/ : quand on colle le lien dans Discord, WhatsApp
    ou un SMS, l'aperçu montre le nom et l'image de la carte, puis la page ouvre la fiche du site.
    Aucun prix dedans : les fichiers ne changent que si la carte change."""
    dossier = os.path.join(DATA, "partage")
    os.makedirs(dossier, exist_ok=True)
    image_nom = {}
    for c in toutes:
        if c.get("image") and c.get("source") == "galerie officielle":
            image_nom.setdefault(norm(c["nom"]), c["image"])
    gardes = set()
    for c in toutes:
        nom_f = fichier_partage(c["id"])
        if nom_f in gardes:
            continue
        gardes.add(nom_f)
        img = c.get("image") or c.get("image_standard") or image_nom.get(norm(c["nom"])) or ""
        if "cmsassets.rgpub.io" in img:
            img += ("&" if "?" in img else "?") + "w=600"
        s = sets.get(c["set"], {})
        e = lambda t: html.escape(str(t or ""), quote=True)
        titre = f'{c["nom"]} ({c["code"]})'
        # En anglais, la langue par défaut du site.
        types = " ".join(LIBELLES_EN.get(t, t) for t in c.get("type") or [])
        desc = ", ".join(x for x in [types, s.get("nom_en"), LIBELLES_EN.get(c.get("rarete"), c.get("rarete"))] if x)
        desc += ". Cardmarket prices, versions and collection on Riftdex."
        cible = "../../#/carte/" + urllib.parse.quote(c["id"], safe="")
        page = f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>{e(titre)}: Riftdex</title>
<meta name="description" content="{e(desc)}">
<meta property="og:site_name" content="Riftdex">
<meta property="og:type" content="website">
<meta property="og:title" content="{e(titre)}">
<meta property="og:description" content="{e(desc)}">
{f'<meta property="og:image" content="{e(img)}">' if img else ''}
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#15122b">
<meta http-equiv="refresh" content="0;url={e(cible)}">
<script>location.replace({json.dumps(cible)})</script>
</head><body><p><a href="{e(cible)}">See {e(c["nom"])} on Riftdex</a></p></body></html>
"""
        chemin = os.path.join(dossier, nom_f)
        try:
            with open(chemin, encoding="utf-8") as f:
                if f.read() == page:
                    continue
        except OSError:
            pass
        with open(chemin, "w", encoding="utf-8", newline="\n") as f:
            f.write(page)
    for f in os.listdir(dossier):
        if f.endswith(".html") and f not in gardes:
            os.remove(os.path.join(dossier, f))
    return len(gardes)


def sans_parentheses(label):
    return re.sub(r"\s*\([^)]*\)$", "", label) if label else label


def main():
    print("Téléchargement de la galerie officielle…")
    fr, en = galerie("fr-fr"), galerie("en-us")
    print("Téléchargement de Riftcodex…")
    rc = riftcodex()

    sets = {}
    for s in fr["sets"]["items"]:
        sets[s["id"]] = {"id": s["id"], "nom": SET_FR.get(s["id"], s["name"]), "nom_en": s["name"],
                         "nb_officiel": s["collectorNumberMax"], "categorie": "extension"}
    for s in en["sets"]["items"]:
        if s["id"] in sets:
            sets[s["id"]]["nom_en"] = s["name"]

    icones = {"domaines": {}, "raretes": {}, "types": {}}
    labels_type, labels_rarete, labels_domaine = dict(TYPE_FR), dict(RARETE_FR), {}

    def valeur(c, k):
        v = c.get(k)
        return v and v.get("value", {}).get("id")

    def texte(c, k):
        v = c.get(k)
        return v and v.get("richText", {}).get("body")

    cartes, vues = [], set()
    for c in fr["cards"]["items"]:
        if c["id"] in vues:  # la galerie répète parfois une carte
            continue
        vues.add(c["id"])
        types = c.get("cardType", {})
        for t in types.get("type", []) + types.get("superType", []):
            labels_type[t["id"]] = sans_parentheses(t["label"])
            if t.get("icon"):
                icones["types"][t["id"]] = t["icon"]["url"]
        r = c.get("rarity", {}).get("value")
        if r:
            labels_rarete[r["id"]] = r["label"]
            if r.get("icon"):
                icones["raretes"][r["id"]] = r["icon"]["url"]
        doms = c.get("domain", {}).get("values", [])
        for d in doms:
            labels_domaine[d["id"]] = d["label"]
            if d.get("icon"):
                icones["domaines"][d["id"]] = d["icon"]["url"]
        sid = c["set"]["value"]["id"]
        hors_serie = c["collectorNumber"] > sets[sid]["nb_officiel"] or not re.search(r"-\d+-\d+$", c["id"]) \
            or c["id"].endswith("-000")
        cartes.append({
            "id": c["id"], "code": c.get("publicCode") or c["id"].upper(), "set": sid,
            "numero": c["collectorNumber"], "nom": c["name"], "sous_titre": c.get("subtitle"),
            "type": [sans_parentheses(t["label"]) for t in types.get("type", [])],
            "super_type": [sans_parentheses(t["label"]) for t in types.get("superType", [])],
            "rarete": r and r["label"], "rarete_id": r and r["id"],
            "domaines": [d["label"] for d in doms], "domaines_id": [d["id"] for d in doms],
            "energie": valeur(c, "energy"), "puissance": valeur(c, "might"), "power": valeur(c, "power"),
            "bonus_puissance": valeur(c, "mightBonus"),
            "texte": texte(c, "text"), "effet": texte(c, "effect"),
            "illustrateurs": [i["label"] for i in c.get("illustrator", {}).get("values", [])],
            "tags": c.get("tags", {}).get("tags", []),
            "image": c["cardImage"]["url"], "orientation": c.get("orientation"),
            "variante": "signature" if "-star-" in c["id"] else "hors-série" if hors_serie else "standard",
            "source": "galerie officielle",
        })

    connues = {c["id"] for c in cartes}
    for sid, nom in PROMOS.items():
        nom_en = next((c["set"]["label"] for c in rc if c["set"]["set_id"] == sid), nom)
        sets[sid] = {"id": sid, "nom": nom, "nom_en": nom_en, "nb_officiel": None,
                     "categorie": "promo"}

    promos = []
    for c in rc:
        # Cartes signées : « ogn-299*-298 » chez Riftcodex, « ogn-299-star-298 » dans la galerie.
        if c["riftbound_id"] in connues or c["riftbound_id"].replace("*", "-star") in connues:
            continue
        cl, a, sid = c["classification"], c["attributes"], c["set"]["set_id"]
        if sid not in sets:
            sets[sid] = {"id": sid, "nom": c["set"]["label"], "nom_en": c["set"]["label"],
                         "nb_officiel": None, "categorie": "extension"}
        meta = c.get("metadata") or {}
        variante = "signature" if meta.get("signature") else "alt-art" if meta.get("alternate_art") \
            else "promo" if sid in PROMOS else "hors-série"
        type_id = (cl.get("type") or "").lower()
        sup_id = (cl.get("supertype") or "").lower()
        rar_id = (cl.get("rarity") or "").lower() or None
        doms = cl.get("domain") or []
        d = {
            "id": c["riftbound_id"], "code": c["riftbound_id"].upper(), "set": sid,
            "numero": c["collector_number"], "nom": c["name"], "sous_titre": None,
            "type": [labels_type.get(type_id, cl["type"])] if type_id else [],
            "super_type": [labels_type.get(sup_id, cl["supertype"])] if sup_id else [],
            "rarete": labels_rarete.get(rar_id, cl.get("rarity")), "rarete_id": rar_id,
            "domaines": [labels_domaine.get(x.lower(), x) for x in doms],
            "domaines_id": [x.lower() for x in doms],
            "energie": a.get("energy"), "puissance": a.get("might"), "power": a.get("power"),
            "bonus_puissance": None, "texte": (c.get("text") or {}).get("rich"), "effet": None,
            "illustrateurs": [c["media"]["artist"]] if c["media"].get("artist") else [],
            "tags": c.get("tags") or [], "image": c["media"]["image_url"],
            "orientation": c.get("orientation"), "variante": variante, "source": "riftcodex",
            "tcgplayer_id": int(c["tcgplayer_id"]) if str(c.get("tcgplayer_id") or "").isdigit() else None,
        }
        (promos if sid in PROMOS else cartes).append(d)

    # Proving Grounds (coffret d'initiation) est rangé avec les promos, à la demande de Julien.
    sets["OGS"]["categorie"] = "promo"
    print("Téléchargement des prix Cardmarket…")
    nouvelles, promos, date_prix = cardmarket(cartes, promos, sets)
    print("Recherche des vraies images des promos (TCGplayer)…")
    deja = {c.get("tcgplayer_id") for c in cartes + nouvelles if c.get("tcgplayer_id")}
    n = images_tcgplayer(nouvelles, deja)
    n += images_dotgg(nouvelles)
    # Jamais de visuel trompeur : sans image exacte, on garde l'image standard à part, en simple lien.
    for c in nouvelles:
        if c.get("image_exacte") is False:
            c["image_standard"], c["image"] = c.get("image"), None
    print(f"  {n} images retrouvées, {sum(1 for c in nouvelles if not c.get('image'))} cartes sans visuel publié")
    for c in nouvelles:
        c.pop("_exp", None)
        (promos if sets[c["set"]]["categorie"] == "promo" else cartes).append(c)

    print(f"  {runes_tcgplayer(cartes, sets)} runes communes ajoutées depuis TCGplayer")
    cle = lambda c: (c["set"], ORDRE_VARIANTE.get(c["variante"], 9) if c["variante"] != "promo" else 0,
                     c["numero"], c["id"])
    cartes.sort(key=cle)
    promos.sort(key=cle)

    os.makedirs(os.path.join(DATA, "cartes"), exist_ok=True)
    par_set = collections.defaultdict(list)
    for c in cartes:
        par_set[c["set"]].append(c)
    for sid, liste in par_set.items():
        sets[sid]["nb_fiches"] = len(liste)
        with open(os.path.join(DATA, "cartes", sid + ".json"), "w", encoding="utf-8") as f:
            json.dump(liste, f, ensure_ascii=False, indent=1)
    nb_promos = collections.Counter(c["set"] for c in promos)
    for sid, s in sets.items():
        if s["categorie"] == "promo" and sid not in par_set:
            s["nb_fiches"] = nb_promos[sid]

    meta = {"genere_le": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
            "prix_du": date_prix,
            "sources": [GALERIE.format("fr-fr"), "https://api.riftcodex.com", "https://www.cardmarket.com"]}
    for sid, s in sets.items():
        # Sans visuel connu (nouvelle extension), on prend l'illustration d'une carte du set.
        exemple = next((c for c in cartes + promos if c["set"] == sid), None)
        s["image"] = SET_ART.get(sid) or (exemple and exemple["image"])
        s["image_est_carte"] = sid not in SET_ART
    print(f"  {boosters(sets)} visuels de boosters")
    # Ordre des séries promo : celles de Cardmarket d'abord, puis Riftcodex.
    ordre_promos = ["OGS"] + [v[0] for v in CM_PROMOS.values()] + list(PROMOS)
    for sid, s in sets.items():
        s["ordre"] = ordre_promos.index(sid) if sid in ordre_promos else 99
    liste_sets = [s for s in sets.values() if s.get("nb_fiches")]
    ids_uniques, ids_foils = prix_unique(cartes + promos)
    with open(os.path.join(DATA, "sets.json"), "w", encoding="utf-8") as f:
        json.dump(dict(meta, sets=liste_sets, icones=icones), f, ensure_ascii=False, indent=1)
    with open(os.path.join(DATA, "promos-en.json"), "w", encoding="utf-8") as f:
        json.dump(promos, f, ensure_ascii=False, indent=1)
    with open(os.path.join(DATA, "toutes-les-cartes.json"), "w", encoding="utf-8") as f:
        json.dump(cartes + promos, f, ensure_ascii=False)
    # data.js : permet d'ouvrir index.html par double-clic, sans serveur.
    with open(os.path.join(DATA, "data.js"), "w", encoding="utf-8") as f:
        f.write("window.RIFTBOUND = ")
        json.dump(dict(meta, sets=liste_sets, icones=icones, compact=1, cartes=[compacter(c) for c in cartes + promos]), f,
                  ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    historique(cartes + promos, date_prix, ids_uniques, ids_foils)
    print(f"  {pages_partage(cartes + promos, sets)} pages de partage")
    print(f"{len(cartes)} cartes, {len(promos)} promos, {len(liste_sets)} sets -> {DATA}")


if __name__ == "__main__":
    main()
