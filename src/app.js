// ArcadeVault — Vanilla JS catalog & iframe loader driven by /games.json

const CUSTOM_STORAGE_KEY = 'arcadevault_custom_games_v1';
const SAVED_STORAGE_KEY = 'arcadevault_saved_ids_v1';

const state = {
  baseGames: [],
  customGames: [],
  savedIds: new Set(),
  category: 'All',
  search: '',
  activeGame: null,
};

const els = {
  gamesGrid: document.getElementById('gamesGrid'),
  loadingState: document.getElementById('loadingState'),
  errorState: document.getElementById('errorState'),
  emptyState: document.getElementById('emptyState'),
  catalogCount: document.getElementById('catalogCount'),
  searchInput: document.getElementById('searchInput'),
  categoryTabs: document.getElementById('categoryTabs'),
  navCategoryLinks: document.querySelectorAll('[data-nav-category]'),
  randomGameBtn: document.getElementById('randomGameBtn'),
  featuredThumb: document.getElementById('featuredThumb'),
  featuredMeta: document.getElementById('featuredMeta'),
  featuredTitle: document.getElementById('featuredTitle'),
  featuredDesc: document.getElementById('featuredDesc'),
  featuredPlayBtn: document.getElementById('featuredPlayBtn'),
  heroSection: document.getElementById('heroSection'),
  playerSection: document.getElementById('playerSection'),
  playerTitle: document.getElementById('playerTitle'),
  playerSubtitle: document.getElementById('playerSubtitle'),
  playerDescription: document.getElementById('playerDescription'),
  iframeStage: document.getElementById('iframeStage'),
  backToCatalogBtn: document.getElementById('backToCatalogBtn'),
  reloadGameBtn: document.getElementById('reloadGameBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  retryLoadBtn: document.getElementById('retryLoadBtn'),
  clearFiltersBtn: document.getElementById('clearFiltersBtn'),
  jsonModal: document.getElementById('jsonModal'),
  openJsonBtn: document.getElementById('openJsonBtn'),
  footerJsonBtn: document.getElementById('footerJsonBtn'),
  closeJsonBtn: document.getElementById('closeJsonBtn'),
  addGameForm: document.getElementById('addGameForm'),
  gameTitleInput: document.getElementById('gameTitleInput'),
  gameCategoryInput: document.getElementById('gameCategoryInput'),
  gameControlsInput: document.getElementById('gameControlsInput'),
  gameDescInput: document.getElementById('gameDescInput'),
  gameIframeInput: document.getElementById('gameIframeInput'),
  formError: document.getElementById('formError'),
  resetCustomBtn: document.getElementById('resetCustomBtn'),
  jsonPreview: document.getElementById('jsonPreview'),
  copyJsonBtn: document.getElementById('copyJsonBtn'),
  downloadJsonBtn: document.getElementById('downloadJsonBtn'),
  brandLink: document.getElementById('brandLink'),
};

function loadLocalPrefs() {
  try {
    const rawCustom = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (rawCustom) {
      const parsed = JSON.parse(rawCustom);
      if (Array.isArray(parsed)) state.customGames = parsed;
    }
  } catch {
    state.customGames = [];
  }

  try {
    const rawSaved = localStorage.getItem(SAVED_STORAGE_KEY);
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (Array.isArray(parsed)) state.savedIds = new Set(parsed);
    }
  } catch {
    state.savedIds = new Set();
  }
}

function getAllGames() {
  return [...state.baseGames, ...state.customGames];
}

function isSafeUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || trimmed.startsWith('./')) return true;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Parses a stored iframe HTML string from games.json and builds a clean,
 * validated HTMLIFrameElement without injecting arbitrary HTML scripts.
 */
function createIframeElementFromJson(iframeMarkup, fallbackTitle) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(iframeMarkup || ''), 'text/html');
  const parsedFrame = doc.querySelector('iframe');
  if (!parsedFrame) return null;

  const src = parsedFrame.getAttribute('src') || '';
  if (!isSafeUrl(src)) return null;

  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = parsedFrame.getAttribute('title') || fallbackTitle || 'Game Frame';
  iframe.loading = parsedFrame.getAttribute('loading') || 'eager';
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('allow', parsedFrame.getAttribute('allow') || 'fullscreen');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  return iframe;
}

function normalizeIframeInput(rawInput, title) {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().includes('<iframe')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(trimmed, 'text/html');
    const found = doc.querySelector('iframe');
    if (!found) return null;
    const src = found.getAttribute('src') || '';
    if (!isSafeUrl(src)) return null;
    const safeTitle = (found.getAttribute('title') || title || 'Custom Game').replace(/"/g, '&quot;');
    return `<iframe src="${src}" title="${safeTitle}" loading="lazy" allow="fullscreen" allowfullscreen></iframe>`;
  }

  if (isSafeUrl(trimmed)) {
    const safeTitle = (title || 'Custom Game').replace(/"/g, '&quot;');
    return `<iframe src="${trimmed}" title="${safeTitle}" loading="lazy" allow="fullscreen" allowfullscreen></iframe>`;
  }

  return null;
}

async function fetchGamesCatalog() {
  els.loadingState.classList.remove('hidden');
  els.errorState.classList.add('hidden');
  els.gamesGrid.classList.add('hidden');

  try {
    const res = await fetch('./games.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data)) throw new Error('Invalid catalog format');
    state.baseGames = data;
    els.loadingState.classList.add('hidden');
    els.gamesGrid.classList.remove('hidden');
    renderFeatured();
    renderCatalog();
    renderJsonPreview();
  } catch {
    els.loadingState.classList.add('hidden');
    els.errorState.classList.remove('hidden');
  }
}

function renderFeatured() {
  const games = getAllGames();
  if (!games.length) return;
  const featured = games[0];
  els.featuredTitle.textContent = featured.title;
  els.featuredMeta.textContent = `Featured · ${featured.category} · ${featured.controls || 'Keyboard'}`;
  els.featuredDesc.textContent = featured.description || '';
  if (featured.thumbnail) {
    els.featuredThumb.src = featured.thumbnail;
    els.featuredThumb.alt = `${featured.title} cover artwork`;
  }
  els.featuredPlayBtn.onclick = () => launchGame(featured);
}

function getFilteredGames() {
  const q = state.search.trim().toLowerCase();
  return getAllGames().filter((game) => {
    const matchesCat =
      state.category === 'All'
        ? true
        : state.category === 'Saved'
          ? state.savedIds.has(game.id)
          : game.category === state.category;
    if (!matchesCat) return false;
    if (!q) return true;
    const haystack = `${game.title} ${game.category} ${game.controls || ''} ${game.description || ''}`.toLowerCase();
    return haystack.includes(q);
  });
}

function buildThumbnailNode(game) {
  const wrap = document.createElement('div');
  wrap.className = 'card-thumb';

  if (game.thumbnail) {
    const img = document.createElement('img');
    img.src = game.thumbnail;
    img.alt = `${game.title} cover art`;
    img.setAttribute('referrerpolicy', 'no-referrer');
    img.loading = 'lazy';
    img.onerror = () => {
      img.remove();
      wrap.appendChild(createFallbackThumb(game.title));
    };
    wrap.appendChild(img);
  } else {
    wrap.appendChild(createFallbackThumb(game.title));
  }

  return wrap;
}

function createFallbackThumb(title) {
  const fb = document.createElement('div');
  fb.className = 'thumb-fallback';
  fb.textContent = title;
  return fb;
}

function renderCatalog() {
  const filtered = getFilteredGames();
  els.gamesGrid.innerHTML = '';

  const label = filtered.length === 1 ? '1 game' : `${filtered.length} games`;
  els.catalogCount.textContent = label;

  if (filtered.length === 0) {
    els.emptyState.classList.remove('hidden');
    return;
  }
  els.emptyState.classList.add('hidden');

  filtered.forEach((game) => {
    const card = document.createElement('article');
    card.className = 'game-card';

    card.appendChild(buildThumbnailNode(game));

    const body = document.createElement('div');
    body.className = 'card-body';

    const title = document.createElement('h3');
    title.className = 'card-title';
    title.textContent = game.title;

    const meta = document.createElement('p');
    meta.className = 'meta-line';
    const metaParts = [game.category, game.controls || 'Browser', game.mode || 'Unblocked'].filter(Boolean);
    meta.textContent = metaParts.join(' · ');

    const desc = document.createElement('p');
    desc.className = 'card-desc';
    desc.textContent = game.description || 'Playable iframe game loaded from games.json.';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'btn btn-primary btn-play';
    playBtn.textContent = 'Play Game';
    playBtn.addEventListener('click', () => launchGame(game));

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    const isSaved = state.savedIds.has(game.id);
    saveBtn.className = `btn btn-secondary btn-save${isSaved ? ' saved' : ''}`;
    saveBtn.textContent = isSaved ? 'Saved' : 'Save';
    saveBtn.setAttribute('aria-label', isSaved ? `Remove ${game.title} from saved` : `Save ${game.title}`);
    saveBtn.addEventListener('click', () => toggleSaved(game.id));

    actions.appendChild(playBtn);
    actions.appendChild(saveBtn);

    body.appendChild(title);
    body.appendChild(meta);
    body.appendChild(desc);
    body.appendChild(actions);

    card.appendChild(body);
    els.gamesGrid.appendChild(card);
  });
}

function toggleSaved(gameId) {
  if (state.savedIds.has(gameId)) {
    state.savedIds.delete(gameId);
  } else {
    state.savedIds.add(gameId);
  }
  localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([...state.savedIds]));
  renderCatalog();
}

function setCategory(category) {
  state.category = category;
  els.categoryTabs.querySelectorAll('.tab-btn').forEach((btn) => {
    const active = btn.getAttribute('data-category') === category;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
  els.navCategoryLinks.forEach((link) => {
    const active = link.getAttribute('data-nav-category') === category;
    link.classList.toggle('active', active);
  });
  renderCatalog();
}

function launchGame(game) {
  const iframe = createIframeElementFromJson(game.iframe, game.title);
  if (!iframe) return;

  state.activeGame = game;
  els.playerTitle.textContent = game.title;
  els.playerSubtitle.textContent = `${game.category} · ${game.controls || 'Keyboard / Mouse'}`;
  els.playerDescription.textContent = game.description || '';

  els.iframeStage.innerHTML = '';
  els.iframeStage.appendChild(iframe);

  els.heroSection.classList.add('hidden');
  els.playerSection.classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function closePlayer() {
  state.activeGame = null;
  els.iframeStage.innerHTML = '';
  els.playerSection.classList.add('hidden');
  els.heroSection.classList.remove('hidden');
}

function renderJsonPreview() {
  els.jsonPreview.textContent = JSON.stringify(getAllGames(), null, 2);
}

function openJsonModal() {
  renderJsonPreview();
  els.jsonModal.classList.remove('hidden');
  els.gameTitleInput.focus();
}

function closeJsonModal() {
  els.jsonModal.classList.add('hidden');
  els.formError.classList.add('hidden');
}

// Event Listeners
els.searchInput.addEventListener('input', (e) => {
  state.search = e.target.value;
  renderCatalog();
});

els.categoryTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-category]');
  if (!btn) return;
  setCategory(btn.getAttribute('data-category'));
});

els.navCategoryLinks.forEach((link) => {
  link.addEventListener('click', () => {
    const cat = link.getAttribute('data-nav-category');
    if (cat) {
      closePlayer();
      setCategory(cat);
    }
  });
});

els.brandLink.addEventListener('click', () => {
  closePlayer();
  setCategory('All');
});

els.randomGameBtn.addEventListener('click', () => {
  const games = getAllGames();
  if (!games.length) return;
  const pick = games[Math.floor(Math.random() * games.length)];
  launchGame(pick);
});

els.backToCatalogBtn.addEventListener('click', closePlayer);

els.reloadGameBtn.addEventListener('click', () => {
  if (state.activeGame) launchGame(state.activeGame);
});

els.fullscreenBtn.addEventListener('click', () => {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else {
    els.iframeStage.requestFullscreen?.().catch(() => {});
  }
});

els.retryLoadBtn.addEventListener('click', fetchGamesCatalog);

els.clearFiltersBtn.addEventListener('click', () => {
  state.search = '';
  els.searchInput.value = '';
  setCategory('All');
});

els.openJsonBtn.addEventListener('click', openJsonModal);
els.footerJsonBtn.addEventListener('click', openJsonModal);
els.closeJsonBtn.addEventListener('click', closeJsonModal);

els.jsonModal.addEventListener('click', (e) => {
  if (e.target === els.jsonModal) closeJsonModal();
});

els.addGameForm.addEventListener('submit', (e) => {
  e.preventDefault();
  els.formError.classList.add('hidden');

  const title = els.gameTitleInput.value.trim();
  const category = els.gameCategoryInput.value;
  const controls = els.gameControlsInput.value.trim() || 'Keyboard / Mouse';
  const description = els.gameDescInput.value.trim() || 'Custom iframe game added to local catalog.';
  const rawIframe = els.gameIframeInput.value;

  const normalizedIframe = normalizeIframeInput(rawIframe, title);
  if (!normalizedIframe) {
    els.formError.textContent = 'Enter a valid <iframe> tag or http(s) / relative embed URL.';
    els.formError.classList.remove('hidden');
    return;
  }

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'custom-game';

  const newEntry = {
    id: `${slug}-${Date.now()}`,
    title,
    category,
    controls,
    mode: 'Custom',
    description,
    thumbnail: '',
    iframe: normalizedIframe,
  };

  state.customGames.push(newEntry);
  localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(state.customGames));

  els.addGameForm.reset();
  renderCatalog();
  renderJsonPreview();
});

els.resetCustomBtn.addEventListener('click', () => {
  state.customGames = [];
  localStorage.removeItem(CUSTOM_STORAGE_KEY);
  renderCatalog();
  renderJsonPreview();
});

els.copyJsonBtn.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(getAllGames(), null, 2));
    els.copyJsonBtn.textContent = 'Copied';
    setTimeout(() => {
      els.copyJsonBtn.textContent = 'Copy JSON';
    }, 1500);
  } catch {
    els.copyJsonBtn.textContent = 'Copy Failed';
  }
});

els.downloadJsonBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(getAllGames(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'games.json';
  a.click();
  URL.revokeObjectURL(url);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !els.jsonModal.classList.contains('hidden')) {
    closeJsonModal();
  } else if (e.key === '/' && document.activeElement !== els.searchInput && els.jsonModal.classList.contains('hidden')) {
    if (!els.heroSection.classList.contains('hidden')) {
      e.preventDefault();
      els.searchInput.focus();
    }
  }
});

// Initialize
loadLocalPrefs();
fetchGamesCatalog();
