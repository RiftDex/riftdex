// Réglages des comptes Riftdex (Supabase). Ces deux valeurs sont publiques par conception :
// chaque utilisateur ne peut lire et modifier que sa propre sauvegarde (règles RLS, voir scripts/comptes.sql).
// Ne mettez JAMAIS ici la clé « secret » ou « service_role ».
window.RIFTDEX_COMPTES = {
  url: "",          // Project URL, par exemple https://abcdefgh.supabase.co
  cle: "",          // clé publishable (sb_publishable_…) ou clé anon
  site: "https://riftdex.github.io/riftdex/", // adresse où renvoient les liens reçus par e-mail
};
