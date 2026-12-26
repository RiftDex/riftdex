# Skills du projet

Guides chargés par Claude Code quand il travaille sur ce dépôt. Copies non modifiées, relues le 2026-12-26 ; chaque dossier contient sa licence. Ce dossier n'est pas publié sur le site (voir `.github/workflows/prix-quotidiens.yml`).

| Skill | Source | Version (commit) | Licence |
| --- | --- | --- | --- |
| apple-design | https://github.com/emilkowalski/skills | 82d613b20ae1ef6e8c1951232d8f8edabf784f95 | MIT |
| animation-performance | https://github.com/emilkowalski/skills | 82d613b20ae1ef6e8c1951232d8f8edabf784f95 | MIT |
| programmatic-seo | https://github.com/coreyhaines31/marketingskills | 52e78c716af775e50b80f72025413872aa0b09b5 | MIT |
| webapp-testing | https://github.com/anthropics/skills | 719bc4d770751e89b8937629f83a2f87bcdef070 | Apache 2.0 |

Remarque pour `webapp-testing` : ses exemples sont en Python, mais l'environnement cloud du projet n'a que Playwright pour Node. Le lanceur fonctionne avec les deux ; rediriger la sortie du serveur évite qu'il se bloque :

```bash
python3 .claude/skills/webapp-testing/scripts/with_server.py --server "exec python3 -m http.server 8123 >/dev/null 2>&1" --port 8123 -- node mon-test.js
```
