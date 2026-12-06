// Réglages propres à Leboncoin. Chargé avant filler.js.
//
// Le dépôt Leboncoin se fait en plusieurs étapes : chaque champ est rempli
// au moment où il apparaît à l'écran.
//
// Si un champ reste "en attente" : clic droit sur le champ > Inspecter,
// repère son id / name / data-testid, et ajoute le sélecteur CSS
// correspondant en tête de la liste concernée.
globalThis.DA_SITE = {
  id: 'leboncoin',
  label: 'Leboncoin',

  // Chemin de la page de dépôt (les champs ne sont remplis que là).
  formUrl: /^\/deposer-une-annonce/,

  selectors: {
    title: ['input[name="subject"]', 'input#subject'],
    description: ['textarea[name="body"]', 'textarea#body'],
    price: ['input[name="price"]', 'input[name="price_cents"]', 'input#price'],
    photos: ['input[type="file"][name="photos"]', 'input[type="file"][accept*="image"]'],
  },

  // Leboncoin attend un prix en euros entiers : 12.5 -> "13"
  formatPrice: (price) => String(Math.round(price)),
};
