// Service worker : ouvre le panneau latéral et dit à chaque onglet
// s'il a une annonce à préremplir (un "job").
//
// Un job est créé par le panneau (panel.js) quand on clique sur "Publier" :
//   chrome.storage.session["job_<tabId>"] = { listingId, site, createdAt, photosDone }
// Un content script ne connaît pas son propre numéro d'onglet, d'où ce relais.

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(console.error);

const JOB_TTL_MS = 60 * 60 * 1000; // un job oublié expire au bout d'une heure
const jobKey = (tabId) => `job_${tabId}`;

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const tabId = sender.tab?.id;
  if (tabId == null) return;
  handle(msg, tabId).then(sendResponse, (err) => {
    console.error(err);
    sendResponse(null);
  });
  return true; // réponse asynchrone
});

async function handle(msg, tabId) {
  const key = jobKey(tabId);
  const job = (await chrome.storage.session.get(key))[key];

  switch (msg?.type) {
    case 'getJob':
      if (!job) return null;
      if (Date.now() - job.createdAt > JOB_TTL_MS) {
        await chrome.storage.session.remove(key);
        return null;
      }
      return job;

    case 'photosDone':
      if (!job) return false;
      await chrome.storage.session.set({ [key]: { ...job, photosDone: true } });
      return true;

    case 'endJob':
      await chrome.storage.session.remove(key);
      return true;

    default:
      return null;
  }
}

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(jobKey(tabId));
});
