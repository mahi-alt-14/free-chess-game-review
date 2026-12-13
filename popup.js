const DEFAULT_SETTINGS = {
  platform: 'chessigma',
  openInNewTab: true
};

const radios = document.querySelectorAll('input[name="platform"]');
const openInNewTabCheckbox = document.getElementById('openInNewTab');
const statusEl = document.getElementById('status');

let statusTimer = null;

function showSaved() {
  statusEl.textContent = 'Saved';
  statusEl.classList.add('is-visible');
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusEl.classList.remove('is-visible');
  }, 1500);
}

chrome.storage.sync.get(DEFAULT_SETTINGS, (settings) => {
  const activePlatform = settings.platform || 'chessigma';
  radios.forEach((radio) => {
    radio.checked = radio.value === activePlatform;
  });
  openInNewTabCheckbox.checked = settings.openInNewTab !== false;
});

radios.forEach((radio) => {
  radio.addEventListener('change', () => {
    if (radio.checked) {
      chrome.storage.sync.set({ platform: radio.value }, showSaved);
    }
  });
});

openInNewTabCheckbox.addEventListener('change', () => {
  chrome.storage.sync.set({ openInNewTab: openInNewTabCheckbox.checked }, showSaved);
});
