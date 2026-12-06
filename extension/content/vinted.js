// Réglages propres à Vinted. Chargé avant filler.js.
//
// Si un champ reste "en attente" sur la page de dépôt : clic droit sur le
// champ > Inspecter, repère son id / name / data-testid, et ajoute le
// sélecteur CSS correspondant en tête de la liste concernée.
globalThis.DA_SITE = {
  id: 'vinted',
  label: 'Vinted',

  // Chemin de la page de dépôt (les champs ne sont remplis que là).
  formUrl: /^\/items\/new/,

  selectors: {
    title: ['input#title', 'input[name="title"]', '[data-testid="title--input"]'],
    description: [
      'textarea#description',
      'textarea[name="description"]',
      '[data-testid="description--input"]',
    ],
    price: ['input#price', 'input[name="price"]', '[data-testid="price-input--input"]'],
    photos: ['input[type="file"][data-testid="add-photos-input"]', 'input[type="file"][name="photos"]'],
  },

  // 12.5 -> "12,50"
  formatPrice: (price) => price.toFixed(2).replace('.', ','),
};
