// Content script commun aux deux sites. Il ne fait rien tant que le panneau
// n'a pas créé de "job" pour cet onglet (bouton "Publier").
//
// Quand un job existe : il surveille la page, remplit titre / description /
// prix / photos dès que les champs apparaissent, et affiche un petit encart
// de suivi en bas à droite. Il ne clique JAMAIS sur le bouton de publication.

(async () => {
  const site = globalThis.DA_SITE;
  if (!site) return;

  let job;
  try {
    job = await chrome.runtime.sendMessage({ type: 'getJob' });
  } catch {
    return; // extension rechargée entre-temps
  }
  if (!job || job.site !== site.id) return;

  const { listings = [] } = await chrome.storage.local.get('listings');
  const listing = listings.find((l) => l.id === job.listingId);
  if (!listing) return;

  // ---------------------------------------------------------------- champs

  const fields = [
    {
      key: 'title',
      label: 'Titre',
      tag: 'input',
      hint: /titre|title|subject/i,
      value: () => listing.title || '',
    },
    {
      key: 'description',
      label: 'Description',
      tag: 'textarea',
      hint: /description|body/i,
      value: () => listing.description || '',
    },
    {
      key: 'price',
      label: 'Prix',
      tag: 'input',
      hint: /prix|price/i,
      value: (el) => {
        if (listing.price == null) return '';
        // Un <input type="number"> refuse la virgule.
        return el?.type === 'number' ? String(listing.price) : site.formatPrice(listing.price);
      },
    },
  ];

  const photoIds = listing.photoIds || [];

  // pending | filled | kept | empty
  const status = {};
  for (const f of fields) status[f.key] = f.value() ? 'pending' : 'empty';
  status.photos = !photoIds.length ? 'empty' : job.photosDone ? 'filled' : 'pending';
  let photosNote = '';

  // ------------------------------------------------------ trouver un champ

  const isVisible = (el) => el.getClientRects().length > 0;

  function describe(el) {
    const labels = [...(el.labels || [])].map((l) => l.textContent);
    const labelledBy = (el.getAttribute('aria-labelledby') || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => document.getElementById(id)?.textContent || '');
    return [
      el.name,
      el.id,
      el.placeholder,
      el.getAttribute('aria-label'),
      el.dataset.testid,
      ...labels,
      ...labelledBy,
    ]
      .filter(Boolean)
      .join(' ');
  }

  function findField(field) {
    // 1. Sélecteurs connus du site (content/vinted.js, content/leboncoin.js)
    for (const selector of site.selectors[field.key] || []) {
      const el = document.querySelector(selector);
      if (el && isVisible(el) && !el.disabled && !el.readOnly) return el;
    }
    // 2. Secours : on devine d'après le nom, le placeholder ou le libellé
    const query =
      field.tag === 'textarea'
        ? 'textarea'
        : 'input:not([type]), input[type="text"], input[type="number"], input[type="tel"]';
    for (const el of document.querySelectorAll(query)) {
      if (!isVisible(el) || el.disabled || el.readOnly) continue;
      if (el.closest('header, nav, [role="search"]')) continue;
      if (field.hint.test(describe(el))) return el;
    }
    return null;
  }

  function findFileInput() {
    for (const selector of site.selectors.photos || []) {
      const el = document.querySelector(selector);
      if (el && !el.disabled) return el;
    }
    for (const el of document.querySelectorAll('input[type="file"]')) {
      if (el.disabled) continue;
      if (!el.accept || /image|jpe?g|png/i.test(el.accept)) return el;
    }
    return null;
  }

  // ------------------------------------------------------ remplir un champ

  // Les deux sites sont en React : il faut passer par le setter natif puis
  // émettre un événement "input", sinon React ignore la nouvelle valeur.
  function setValue(el, value) {
    const proto =
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    el.focus();
    setter.call(el, value);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  }

  function dataUrlToFile(dataUrl, name) {
    const comma = dataUrl.indexOf(',');
    const mime = /^data:(.*?)[;,]/.exec(dataUrl)?.[1] || 'image/jpeg';
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], name, { type: mime });
  }

  // On ne peut pas donner un chemin à un champ d'upload : on reconstruit
  // des objets File et on les pose dans le champ via un DataTransfer.
  async function fillPhotos(input) {
    const keys = photoIds.map((id) => `photo_${id}`);
    const stored = await chrome.storage.local.get(keys);
    const files = keys
      .map((key, i) => (stored[key] ? dataUrlToFile(stored[key], `photo-${i + 1}.jpg`) : null))
      .filter(Boolean);
    if (!files.length) {
      status.photos = 'empty';
      return;
    }

    const sent = input.multiple ? files : files.slice(0, 1);
    const transfer = new DataTransfer();
    for (const file of sent) transfer.items.add(file);
    input.files = transfer.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));

    status.photos = 'filled';
    photosNote =
      sent.length < files.length
        ? `${sent.length}/${files.length} envoyée(s), ajoute les autres à la main`
        : `${sent.length} envoyée(s)`;
    chrome.runtime.sendMessage({ type: 'photosDone' }).catch(() => {});
  }

  // ------------------------------------------------------------- l'encart

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647;';
  const root = host.attachShadow({ mode: 'closed' });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    .card { font: 13px/1.4 system-ui, sans-serif; width: 270px; padding: 12px 14px;
      background: #1c1d22; color: #f2f2f4; border-radius: 12px;
      box-shadow: 0 6px 24px rgba(0,0,0,.35); }
    .head { font-weight: 600; margin-bottom: 2px; }
    .sub { color: #a9abb6; margin-bottom: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    ul { list-style: none; margin: 0 0 8px; padding: 0; }
    li { display: flex; justify-content: space-between; gap: 8px; padding: 2px 0; }
    .state { color: #a9abb6; text-align: right; }
    .state.ok { color: #6ee7a0; }
    .note { color: #d6d7de; background: #2a2c34; border-radius: 8px; padding: 6px 8px; margin-bottom: 10px; }
    .actions { display: flex; gap: 8px; }
    button { flex: 1; font: inherit; padding: 6px 8px; border-radius: 8px; border: 1px solid #454752;
      background: #2a2c34; color: inherit; cursor: pointer; }
    button:hover { background: #363944; }
  `);
  root.adoptedStyleSheets = [sheet];
  const card = document.createElement('div');
  card.className = 'card';
  root.append(card);

  const STATE_TEXT = {
    pending: 'en attente',
    filled: 'rempli ✓',
    kept: 'déjà rempli, non modifié',
    empty: 'non renseigné',
  };

  function node(tag, className, text) {
    const n = document.createElement(tag);
    if (className) n.className = className;
    if (text != null) n.textContent = text;
    return n;
  }

  function render(onForm) {
    card.replaceChildren();
    card.append(node('div', 'head', `Double annonce · ${site.label}`));
    card.append(node('div', 'sub', listing.title || '(sans titre)'));

    const list = node('ul');
    const rows = [...fields.map((f) => [f.label, status[f.key], '']), ['Photos', status.photos, photosNote]];
    for (const [label, state, note] of rows) {
      const li = node('li');
      li.append(node('span', '', label));
      const ok = state === 'filled';
      li.append(node('span', ok ? 'state ok' : 'state', ok && note ? `${note} ✓` : STATE_TEXT[state]));
      list.append(li);
    }
    card.append(list);

    const condition = listing.condition ? `, état (${listing.condition})` : ', état';
    card.append(
      node(
        'div',
        'note',
        onForm
          ? `À choisir à la main : catégorie, marque, taille${condition}. Vérifie puis publie toi-même.`
          : 'Ouvre la page de dépôt d’annonce pour lancer le remplissage.'
      )
    );

    const actions = node('div', 'actions');
    const refill = node('button', '', 'Re-remplir');
    refill.addEventListener('click', () => {
      force = true;
      for (const f of fields) if (status[f.key] !== 'empty') status[f.key] = 'pending';
      if (status.photos !== 'empty') status.photos = 'pending';
      photosNote = '';
      scan();
    });
    const done = node('button', '', 'Terminer');
    done.addEventListener('click', stop);
    actions.append(refill, done);
    card.append(actions);
  }

  // ----------------------------------------------------------- la boucle

  let busy = false;
  let stopped = false;
  let force = false; // après "Re-remplir" : on écrase aussi les champs déjà remplis
  let timer = null;

  async function scan() {
    if (busy || stopped) return;
    busy = true;
    try {
      if (!host.isConnected) document.documentElement.append(host);
      const onForm = site.formUrl.test(location.pathname);
      if (onForm) {
        for (const field of fields) {
          if (status[field.key] !== 'pending') continue;
          const el = findField(field);
          if (!el) continue;
          if (el.value.trim() && !force) {
            status[field.key] = 'kept';
            continue;
          }
          setValue(el, field.value(el));
          status[field.key] = 'filled';
        }
        if (status.photos === 'pending') {
          const input = findFileInput();
          if (input) await fillPhotos(input);
        }
      }
      render(onForm);
    } catch (err) {
      console.error('[Double annonce]', err);
    } finally {
      busy = false;
    }
  }

  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(scan, 300);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  const interval = setInterval(scan, 1500);

  function stop() {
    stopped = true;
    observer.disconnect();
    clearInterval(interval);
    clearTimeout(timer);
    host.remove();
    chrome.runtime.sendMessage({ type: 'endJob' }).catch(() => {});
  }

  scan();
})();
