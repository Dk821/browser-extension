// Only records when the extension was first installed. No tracking, no network requests.
chrome.runtime.onInstalled.addListener(async () => {
  const { installedAt } = await chrome.storage.local.get('installedAt');
  if (!installedAt) await chrome.storage.local.set({ installedAt: Date.now() });
});
