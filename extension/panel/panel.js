// Panneau latéral : création, modification et publication des annonces.
//
// Stockage (chrome.storage.local) :
//   listings        -> [{ id, title, description, price, condition, sites, photoIds, thumb, updatedAt }]
//   photo_<photoId> -> image en data URL (JPEG redimensionné)

const SITES = {
  vinted: { label: 'Vinted', url: 'https://www.vinted.fr/items/new' },
  leboncoin: { label: 'Leboncoin', url: 'https://www.leboncoin.fr/deposer-une-annonce' },
};
const PHOTO_MAX_SIDE = 1600;
const THUMB_MAX_SIDE = 160;

const $ = (selector) => document.querySelector(selector);

let listings = [];
// Annonce en cours d'édition : { id|null, photos: [{ id, dataUrl, isNew }], originalPhotoIds }
let draft = null;

// ------------------------------------------------------------ utilitaires

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

let statusTimer = null;
function showStatus(text, isError = false) {
  const box = $('#status');
  box.textContent = text;
  box.classList.toggle('error', isError);
  box.hidden = false;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (box.hidden = true), 6000);
}

function formatPrice(price) {
  if (price == null) return 'Prix non renseigné';
  return price.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
}

// Dessine une image (fichier ou data URL) réduite à maxSide, en JPEG.
async function toJpegDataUrl(source, maxSide) {
  let image, width, height;
  if (typeof source === 'string') {
    image = new Image();
    image.src = source;
    await image.decode();
    width = image.naturalWidth;
    height = image.naturalHeight;
  } else {
    image = await createImageBitmap(source);
    width = image.width;
    height = image.height;
  }
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; // fond blanc pour les PNG transparents
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close?.();
  return canvas.toDataURL('image/jpeg', 0.85);
}

// ------------------------------------------------------------------ liste

async function loadListings() {
  const stored = await chrome.storage.local.get('listings');
  listings = stored.listings || [];
}

function renderList() {
  const list = $('#listings');
  list.replaceChildren();
  $('#empty').hidden = listings.length > 0;

  for (const listing of listings) {
    const thumb = listing.thumb
      ? el('img', { className: 'thumb', src: listing.thumb, alt: '' })
      : el('div', { className: 'thumb' });
    const count = listing.photoIds.length;
    const meta = `${formatPrice(listing.price)} · ${count} photo${count > 1 ? 's' : ''}`;
    const lastPublished = listing.publishedAt
      ? `Dernier dépôt : ${new Date(listing.publishedAt).toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })}`
      : 'Jamais déposée';

    const publishBtn = el('button', { type: 'button', className: 'primary', textContent: 'Publier' });
    publishBtn.addEventListener('click', () => publish(listing));
    const editBtn = el('button', { type: 'button', textContent: 'Modifier' });
    editBtn.addEventListener('click', () => openEditor(listing));

    list.append(
      el(
        'li',
        { className: 'card' },
        thumb,
        el(
          'div',
          { className: 'info' },
          el('div', { className: 'title', textContent: listing.title }),
          el('div', { className: 'meta', textContent: meta }),
          el('div', { className: 'meta', textContent: lastPublished })
        ),
        el('div', { className: 'buttons' }, publishBtn, editBtn)
      )
    );
  }
}

function showList() {
  draft = null;
  $('#edit-view').hidden = true;
  $('#list-view').hidden = false;
  $('#new-btn').hidden = false;
  renderList();
}

// ---------------------------------------------------------------- éditeur

async function openEditor(listing = null) {
  draft = { id: listing?.id || null, photos: [], originalPhotoIds: listing?.photoIds || [] };

  if (listing?.photoIds.length) {
    const keys = listing.photoIds.map((id) => `photo_${id}`);
    const stored = await chrome.storage.local.get(keys);
    draft.photos = listing.photoIds
      .filter((id) => stored[`photo_${id}`])
      .map((id) => ({ id, dataUrl: stored[`photo_${id}`], isNew: false }));
  }

  $('#form-title').textContent = listing ? 'Modifier l’annonce' : 'Nouvelle annonce';
  $('#title').value = listing?.title || '';
  $('#description').value = listing?.description || '';
  $('#price').value = listing?.price != null ? String(listing.price).replace('.', ',') : '';
  $('#condition').value = listing?.condition || '';
  const sites = listing?.sites || Object.keys(SITES);
  $('#site-vinted').checked = sites.includes('vinted');
  $('#site-leboncoin').checked = sites.includes('leboncoin');

  resetDeleteButton();
  $('#delete-btn').hidden = !listing;
  $('#list-view').hidden = true;
  $('#new-btn').hidden = true;
  $('#edit-view').hidden = false;
  renderPhotos();
  $('#title').focus();
}

function renderPhotos() {
  const list = $('#photos');
  list.replaceChildren();
  draft.photos.forEach((photo, index) => {
    const tools = el('div', { className: 'tools' });
    if (index > 0) {
      const first = el('button', { type: 'button', textContent: '★', title: 'Mettre en première photo' });
      first.setAttribute('aria-label', 'Mettre en première photo');
      first.addEventListener('click', () => {
        draft.photos.splice(index, 1);
        draft.photos.unshift(photo);
        renderPhotos();
      });
      tools.append(first);
    }
    const remove = el('button', { type: 'button', textContent: '×', title: 'Retirer la photo' });
    remove.setAttribute('aria-label', 'Retirer la photo');
    remove.addEventListener('click', () => {
      draft.photos.splice(index, 1);
      renderPhotos();
    });
    tools.append(remove);

    const item = el('li', {}, el('img', { src: photo.dataUrl, alt: `Photo ${index + 1}` }), tools);
    if (index === 0) item.append(el('span', { className: 'badge', textContent: 'Couverture' }));
    list.append(item);
  });
}

async function addPhotos(fileList) {
  const files = [...fileList].filter((file) => file.type.startsWith('image/'));
  let failed = 0;
  for (const file of files) {
    try {
      const dataUrl = await toJpegDataUrl(file, PHOTO_MAX_SIDE);
      draft.photos.push({ id: crypto.randomUUID(), dataUrl, isNew: true });
    } catch {
      failed++;
    }
  }
  renderPhotos();
  if (failed) showStatus(`${failed} image(s) illisible(s) (format non pris en charge, HEIC par exemple).`, true);
}

function selectedSites() {
  return Object.keys(SITES).filter((site) => $(`#site-${site}`).checked);
}

// Enregistre le brouillon. Renvoie l'annonce, ou null si la saisie est invalide.
async function saveDraft() {
  const title = $('#title').value.trim();
  if (!title) {
    showStatus('Il faut au moins un titre.', true);
    $('#title').focus();
    return null;
  }

  const priceText = $('#price').value.trim().replace(',', '.').replace(/[€\s]/g, '');
  let price = null;
  if (priceText) {
    price = Number(priceText);
    if (!Number.isFinite(price) || price < 0) {
      showStatus('Le prix n’est pas un nombre valide.', true);
      $('#price').focus();
      return null;
    }
  }

  const id = draft.id || crypto.randomUUID();
  const photoIds = draft.photos.map((photo) => photo.id);
  const removed = draft.originalPhotoIds.filter((photoId) => !photoIds.includes(photoId));

  const listing = {
    id,
    title,
    description: $('#description').value.trim(),
    price,
    condition: $('#condition').value,
    sites: selectedSites(),
    photoIds,
    thumb: draft.photos[0] ? await toJpegDataUrl(draft.photos[0].dataUrl, THUMB_MAX_SIDE) : null,
    updatedAt: Date.now(),
    publishedAt: listings.find((other) => other.id === id)?.publishedAt ?? null,
  };

  const toStore = {};
  for (const photo of draft.photos) if (photo.isNew) toStore[`photo_${photo.id}`] = photo.dataUrl;
  listings = [listing, ...listings.filter((other) => other.id !== id)];
  await chrome.storage.local.set({ ...toStore, listings });
  if (removed.length) await chrome.storage.local.remove(removed.map((photoId) => `photo_${photoId}`));

  return listing;
}

async function deleteListing(id) {
  const listing = listings.find((other) => other.id === id);
  if (!listing) return;
  listings = listings.filter((other) => other.id !== id);
  await chrome.storage.local.set({ listings });
  await chrome.storage.local.remove(listing.photoIds.map((photoId) => `photo_${photoId}`));
}

function resetDeleteButton() {
  const button = $('#delete-btn');
  button.dataset.armed = '';
  button.textContent = 'Supprimer l’annonce';
}

// ------------------------------------------------------------ publication

// Ouvre un onglet par site et y attache un "job" : le content script de
// l'onglet le récupère (via background.js) et préremplit le formulaire.
async function publish(listing) {
  const sites = (listing.sites || []).filter((site) => SITES[site]);
  if (!sites.length) {
    showStatus('Coche au moins un site dans l’annonce.', true);
    return;
  }
  for (const [index, site] of sites.entries()) {
    const tab = await chrome.tabs.create({ url: SITES[site].url, active: index === 0 });
    await chrome.storage.session.set({
      [`job_${tab.id}`]: { listingId: listing.id, site, createdAt: Date.now(), photosDone: false },
    });
  }
  // On note la date pour savoir quand l'annonce a été déposée la dernière fois.
  listings = listings.map((other) =>
    other.id === listing.id ? { ...other, publishedAt: Date.now() } : other
  );
  await chrome.storage.local.set({ listings });
  renderList();

  const names = sites.map((site) => SITES[site].label).join(' et ');
  showStatus(`Onglet(s) ouvert(s) : ${names}. Vérifie chaque formulaire puis publie toi-même.`);
}

// ------------------------------------------------------------- sauvegarde

// Télécharge toutes les annonces et leurs photos dans un fichier JSON.
async function exportBackup() {
  const all = await chrome.storage.local.get(null);
  const photos = {};
  for (const [key, value] of Object.entries(all)) {
    if (key.startsWith('photo_')) photos[key] = value;
  }
  const backup = {
    app: 'double-annonce',
    version: 1,
    exportedAt: new Date().toISOString(),
    listings: all.listings || [],
    photos,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: 'application/json' }));
  const link = el('a', { href: url, download: `double-annonce-${backup.exportedAt.slice(0, 10)}.json` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  showStatus(`${backup.listings.length} annonce(s) exportée(s) dans ton dossier Téléchargements.`);
}

// Recharge un fichier de sauvegarde. Les annonces déjà présentes (même id)
// sont remplacées par celles du fichier, les autres sont conservées.
async function importBackup(file) {
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    backup = null;
  }
  if (backup?.app !== 'double-annonce' || !Array.isArray(backup.listings)) {
    showStatus('Ce fichier n’est pas une sauvegarde Double annonce.', true);
    return;
  }

  const imported = backup.listings.filter(
    (item) => item && typeof item.id === 'string' && typeof item.title === 'string' && Array.isArray(item.photoIds)
  );
  const photos = {};
  for (const [key, value] of Object.entries(backup.photos || {})) {
    if (key.startsWith('photo_') && typeof value === 'string' && value.startsWith('data:image/')) {
      photos[key] = value;
    }
  }

  const importedIds = new Set(imported.map((item) => item.id));
  listings = [...imported, ...listings.filter((other) => !importedIds.has(other.id))];
  await chrome.storage.local.set({ ...photos, listings });
  renderList();
  showStatus(`${imported.length} annonce(s) importée(s).`);
}

// -------------------------------------------------------------- événements

$('#new-btn').addEventListener('click', () => openEditor());
$('#cancel-btn').addEventListener('click', showList);

$('#export-btn').addEventListener('click', exportBackup);
$('#import-btn').addEventListener('click', () => $('#import-input').click());
$('#import-input').addEventListener('change', async (event) => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file) await importBackup(file);
});

$('#form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (await saveDraft()) {
    showList();
    showStatus('Annonce enregistrée.');
  }
});

$('#publish-btn').addEventListener('click', async () => {
  const listing = await saveDraft();
  if (!listing) return;
  showList();
  await publish(listing);
});

// Suppression en deux clics, sans boîte de dialogue.
$('#delete-btn').addEventListener('click', async () => {
  const button = $('#delete-btn');
  if (!button.dataset.armed) {
    button.dataset.armed = '1';
    button.textContent = 'Cliquer encore pour confirmer';
    return;
  }
  await deleteListing(draft.id);
  showList();
  showStatus('Annonce supprimée.');
});

$('#photo-input').addEventListener('change', async (event) => {
  await addPhotos(event.target.files);
  event.target.value = '';
});

const dropzone = $('#dropzone');
dropzone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropzone.classList.add('over');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('over'));
dropzone.addEventListener('drop', async (event) => {
  event.preventDefault();
  dropzone.classList.remove('over');
  await addPhotos(event.dataTransfer.files);
});

loadListings().then(showList);
