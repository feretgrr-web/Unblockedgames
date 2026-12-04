// CyberVault OS — Cyberpunk desktop OS shell & JSON iframe game launcher

function resolveThumbUrl(url) {
  return url || '';
}

const CUSTOM_STORAGE_KEY = 'arcadevault_custom_games_v1';
const SAVED_STORAGE_KEY = 'arcadevault_saved_ids_v1';

const state = {
  baseGames: [],
  customGames: [],
  savedIds: new Set(),
  category: 'All',
  search: '',
  activeGame: null,
  topZ: 20,
  activeWindow: 'library',
  windows: {
    library: { open: true, minimized: false, maximized: true, label: 'Game Library' },
    player: { open: false, minimized: false, maximized: true, label: 'Game Runner' },
    json: { open: false, minimized: false, maximized: false, label: 'games.json' },
  },
};

const els = {
  windowsLayer: document.getElementById('windowsLayer'),
  libraryWindow: document.getElementById('libraryWindow'),
  gamesGrid: document.getElementById('gamesGrid'),
  loadingState: document.getElementById('loadingState'),
  errorState: document.getElementById('errorState'),
  emptyState: document.getElementById('emptyState'),
  emptyStateMessage: document.getElementById('emptyStateMessage'),
  addFirstGameBtn: document.getElementById('addFirstGameBtn'),
  catalogCount: document.getElementById('catalogCount'),
  searchInput: document.getElementById('searchInput'),
  categoryTabs: document.getElementById('categoryTabs'),
  navCategoryLinks: document.querySelectorAll('[data-nav-category]'),
  randomGameBtn: document.getElementById('randomGameBtn'),
  featuredCard: document.getElementById('featuredCard'),
  featuredThumb: document.getElementById('featuredThumb'),
  featuredMeta: document.getElementById('featuredMeta'),
  featuredTitle: document.getElementById('featuredTitle'),
  featuredDesc: document.getElementById('featuredDesc'),
  featuredPlayBtn: document.getElementById('featuredPlayBtn'),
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
  shortcutLibraryBtn: document.getElementById('shortcutLibraryBtn'),
  shortcutJsonBtn: document.getElementById('shortcutJsonBtn'),
  desktopGameShortcuts: document.getElementById('desktopGameShortcuts'),
  startMenuBtn: document.getElementById('startMenuBtn'),
  startMenu: document.getElementById('startMenu'),
  startMenuList: document.getElementById('startMenuList'),
  taskbarWindows: document.getElementById('taskbarWindows'),
  osClock: document.getElementById('osClock'),
};

const WINDOW_ELEMENTS = {
  library: els.libraryWindow,
  player: els.playerSection,
  json: els.jsonModal,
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

function createIframeElementFromJson(iframeMarkup, fallbackTitle) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(iframeMarkup || ''), 'text/html');
  const parsedFrame = doc.querySelector('iframe');
  if (!parsedFrame) return null;

  const src = parsedFrame.getAttribute('src') || parsedFrame.getAttribute('data-src') || '';
  if (!isSafeUrl(src)) return null;

  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = parsedFrame.getAttribute('title') || fallbackTitle || 'Game Frame';
  iframe.loading = parsedFrame.getAttribute('loading') || 'eager';
  iframe.setAttribute('allowfullscreen', '');
  const rawAllow = parsedFrame.getAttribute('allow') || 'fullscreen';
  iframe.setAttribute('allow', rawAllow.includes('fullscreen') ? rawAllow : `${rawAllow}; fullscreen`);
  const scrolling = parsedFrame.getAttribute('scrolling');
  if (scrolling) iframe.setAttribute('scrolling', scrolling);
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
    const src = found.getAttribute('src') || found.getAttribute('data-src') || '';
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

/* OS Window Manager */
function syncWindowElements() {
  Object.entries(state.windows).forEach(([key, win]) => {
    const el = WINDOW_ELEMENTS[key];
    if (!el) return;
    const visible = win.open && !win.minimized;
    el.classList.toggle('hidden', !visible);
    el.classList.toggle('active-window', state.activeWindow === key && visible);
    el.classList.toggle('window-maximized', Boolean(win.maximized));
    el.classList.toggle('window-floating', !win.maximized);
  });
  renderTaskbar();
}

function focusWindow(key) {
  const win = state.windows[key];
  const el = WINDOW_ELEMENTS[key];
  if (!win || !el) return;
  win.open = true;
  win.minimized = false;
  state.topZ += 1;
  el.style.zIndex = String(state.topZ);
  state.activeWindow = key;
  syncWindowElements();
}

function minimizeWindow(key) {
  const win = state.windows[key];
  if (!win || !win.open) return;
  win.minimized = true;
  if (state.activeWindow === key) {
    const fallback = Object.keys(state.windows).find(
      (k) => k !== key && state.windows[k].open && !state.windows[k].minimized,
    );
    state.activeWindow = fallback || null;
  }
  syncWindowElements();
}

function toggleMaximizeWindow(key) {
  const win = state.windows[key];
  const el = WINDOW_ELEMENTS[key];
  if (!win || !el) return;
  win.maximized = !win.maximized;
  if (win.maximized) {
    el.style.top = '';
    el.style.left = '';
  }
  focusWindow(key);
}

function closeWindow(key) {
  const win = state.windows[key];
  if (!win) return;
  win.open = false;
  win.minimized = false;
  if (key === 'player') {
    state.activeGame = null;
    els.iframeStage.innerHTML = '';
  }
  if (key === 'json') {
    els.formError.classList.add('hidden');
  }
  if (state.activeWindow === key) {
    const fallback = Object.keys(state.windows).find(
      (k) => k !== key && state.windows[k].open && !state.windows[k].minimized,
    );
    state.activeWindow = fallback || null;
  }
  syncWindowElements();
}

function renderTaskbar() {
  els.taskbarWindows.innerHTML = '';
  Object.entries(state.windows).forEach(([key, win]) => {
    if (!win.open) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = state.activeWindow === key && !win.minimized;
    btn.className = `task-tab${isActive ? ' active' : ''}`;
    btn.textContent = win.label;
    btn.addEventListener('click', () => {
      if (isActive) minimizeWindow(key);
      else focusWindow(key);
    });
    els.taskbarWindows.appendChild(btn);
  });
}

function renderDesktopAndStartMenu() {
  const games = getAllGames();

  // Desktop shortcuts for installed games
  els.desktopGameShortcuts.innerHTML = '';
  games.forEach((game) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'desktop-shortcut';
    btn.title = `Launch ${game.title}`;

    const glyph = document.createElement('span');
    glyph.className = 'shortcut-glyph shortcut-glyph-game';
    glyph.setAttribute('aria-hidden', 'true');
    glyph.textContent = game.title.slice(0, 4).toUpperCase();

    const label = document.createElement('span');
    label.className = 'shortcut-label';
    label.textContent = game.title;

    btn.appendChild(glyph);
    btn.appendChild(label);
    btn.addEventListener('click', () => launchGame(game));
    els.desktopGameShortcuts.appendChild(btn);
  });

  // Start menu list
  els.startMenuList.innerHTML = '';
  const systemItems = [
    { label: 'Game Library', tag: 'SYS', action: () => focusWindow('library') },
    { label: 'JSON Registry (games.json)', tag: 'CFG', action: openJsonModal },
  ];
  systemItems.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'start-menu-item';
    btn.setAttribute('role', 'menuitem');

    const titleSpan = document.createElement('span');
    titleSpan.textContent = item.label;
    const tagSpan = document.createElement('span');
    tagSpan.className = 'start-menu-tag';
    tagSpan.textContent = item.tag;

    btn.appendChild(titleSpan);
    btn.appendChild(tagSpan);
    btn.addEventListener('click', () => {
      closeStartMenu();
      item.action();
    });
    els.startMenuList.appendChild(btn);
  });

  games.forEach((game) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'start-menu-item';
    btn.setAttribute('role', 'menuitem');

    const titleSpan = document.createElement('span');
    titleSpan.textContent = game.title;
    const tagSpan = document.createElement('span');
    tagSpan.className = 'start-menu-tag';
    tagSpan.textContent = game.category || 'APP';

    btn.appendChild(titleSpan);
    btn.appendChild(tagSpan);
    btn.addEventListener('click', () => {
      closeStartMenu();
      launchGame(game);
    });
    els.startMenuList.appendChild(btn);
  });
}

function toggleStartMenu() {
  const isOpen = !els.startMenu.classList.contains('hidden');
  els.startMenu.classList.toggle('hidden', isOpen);
  els.startMenuBtn.setAttribute('aria-expanded', String(!isOpen));
}

function closeStartMenu() {
  els.startMenu.classList.add('hidden');
  els.startMenuBtn.setAttribute('aria-expanded', 'false');
}

function initWindowDragging() {
  document.querySelectorAll('[data-drag-handle]').forEach((handle) => {
    handle.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const key = handle.getAttribute('data-drag-handle');
      const win = state.windows[key];
      const el = WINDOW_ELEMENTS[key];
      if (!win || !el) return;
      focusWindow(key);
      if (win.maximized) return;

      const layerRect = els.windowsLayer.getBoundingClientRect();
      const winRect = el.getBoundingClientRect();
      const offsetX = e.clientX - winRect.left;
      const offsetY = e.clientY - winRect.top;

      function onMove(ev) {
        const nextLeft = Math.max(0, Math.min(layerRect.width - 180, ev.clientX - layerRect.left - offsetX));
        const nextTop = Math.max(0, Math.min(layerRect.height - 80, ev.clientY - layerRect.top - offsetY));
        el.style.left = `${nextLeft}px`;
        el.style.top = `${nextTop}px`;
      }

      function onUp() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      }

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  });

  Object.entries(WINDOW_ELEMENTS).forEach(([key, el]) => {
    if (!el) return;
    el.addEventListener('pointerdown', () => {
      if (state.activeWindow !== key) focusWindow(key);
    });
  });
}

/* Catalog Data & Rendering */
async function fetchGamesCatalog() {
  els.loadingState.classList.remove('hidden');
  els.errorState.classList.add('hidden');
  els.gamesGrid.classList.add('hidden');

  try {
    const candidates = ['./games.json', './public/games.json', '/games.json'];
    let data = null;
    for (const url of candidates) {
      try {
        const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
        if (!res.ok) continue;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) continue;
        const parsed = await res.json();
        if (Array.isArray(parsed)) {
          data = parsed;
          break;
        }
      } catch {
        // Try next candidate path
      }
    }
    if (!Array.isArray(data)) throw new Error('Could not load games.json');
    state.baseGames = data;
    els.loadingState.classList.add('hidden');
    els.gamesGrid.classList.remove('hidden');
    renderFeatured();
    renderCatalog();
    renderJsonPreview();
    renderDesktopAndStartMenu();
  } catch {
    els.loadingState.classList.add('hidden');
    els.errorState.classList.remove('hidden');
  }
}

function renderFeatured() {
  const games = getAllGames();
  els.randomGameBtn.disabled = games.length === 0;
  if (!games.length) {
    els.featuredCard.classList.add('hidden');
    return;
  }
  const featured = games[0];
  els.featuredCard.classList.remove('hidden');
  els.featuredTitle.textContent = featured.title;
  els.featuredMeta.textContent = `Featured · ${featured.category} · ${featured.controls || 'Keyboard'}`;
  els.featuredDesc.textContent = featured.description || '';
  const mediaEl = els.featuredThumb.closest('.featured-media');
  if (featured.thumbnail) {
    els.featuredThumb.src = resolveThumbUrl(featured.thumbnail);
    els.featuredThumb.alt = `${featured.title} cover artwork`;
    if (mediaEl) mediaEl.classList.remove('hidden');
  } else if (mediaEl) {
    mediaEl.classList.add('hidden');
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
    img.src = resolveThumbUrl(game.thumbnail);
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
  const allGames = getAllGames();
  const filtered = getFilteredGames();
  els.gamesGrid.innerHTML = '';

  const label = filtered.length === 1 ? '1 entry' : `${filtered.length} entries`;
  els.catalogCount.textContent = label;

  if (filtered.length === 0) {
    if (allGames.length === 0) {
      els.emptyStateMessage.textContent = 'No games registered in games.json. Add an iframe module to launch.';
      els.addFirstGameBtn.classList.remove('hidden');
      els.clearFiltersBtn.classList.add('hidden');
    } else {
      els.emptyStateMessage.textContent = 'No modules match your current search or filter.';
      els.addFirstGameBtn.classList.add('hidden');
      els.clearFiltersBtn.classList.remove('hidden');
    }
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
    desc.textContent = game.description || 'Playable iframe module loaded from games.json.';

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'btn btn-primary btn-play';
    playBtn.textContent = 'Execute';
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
  state.windows.player.label = game.title;
  els.playerTitle.textContent = `${game.title} — Runner`;
  els.playerSubtitle.textContent = `${game.category} · ${game.controls || 'Keyboard / Mouse'}`;
  els.playerDescription.textContent = game.description || '';

  els.iframeStage.innerHTML = '';
  els.iframeStage.appendChild(iframe);

  focusWindow('player');
}

function closePlayer() {
  closeWindow('player');
  focusWindow('library');
}

function renderJsonPreview() {
  els.jsonPreview.textContent = JSON.stringify(getAllGames(), null, 2);
}

function openJsonModal() {
  renderJsonPreview();
  focusWindow('json');
  els.gameTitleInput.focus();
}

function closeJsonModal() {
  closeWindow('json');
}

function updateClock() {
  const now = new Date();
  els.osClock.textContent = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/* Event Listeners */
document.querySelectorAll('[data-win-action]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const action = btn.getAttribute('data-win-action');
    const target = btn.getAttribute('data-win-target');
    if (action === 'minimize') minimizeWindow(target);
    else if (action === 'maximize') toggleMaximizeWindow(target);
    else if (action === 'close') closeWindow(target);
  });
});

els.shortcutLibraryBtn.addEventListener('click', () => focusWindow('library'));
els.shortcutJsonBtn.addEventListener('click', openJsonModal);

els.startMenuBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleStartMenu();
});

document.addEventListener('click', (e) => {
  if (!els.startMenu.classList.contains('hidden')) {
    if (!els.startMenu.contains(e.target) && e.target !== els.startMenuBtn) {
      closeStartMenu();
    }
  }
});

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
      focusWindow('library');
      setCategory(cat);
    }
  });
});

els.brandLink.addEventListener('click', (e) => {
  e.preventDefault();
  focusWindow('library');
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
els.addFirstGameBtn.addEventListener('click', openJsonModal);
els.closeJsonBtn.addEventListener('click', closeJsonModal);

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
  renderFeatured();
  renderCatalog();
  renderJsonPreview();
  renderDesktopAndStartMenu();
});

els.resetCustomBtn.addEventListener('click', () => {
  state.customGames = [];
  localStorage.removeItem(CUSTOM_STORAGE_KEY);
  renderFeatured();
  renderCatalog();
  renderJsonPreview();
  renderDesktopAndStartMenu();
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
  if (e.key === 'Escape') {
    if (!els.startMenu.classList.contains('hidden')) {
      closeStartMenu();
    } else if (state.windows.json.open && !state.windows.json.minimized) {
      closeJsonModal();
    }
  } else if (
    e.key === '/' &&
    document.activeElement?.tagName !== 'INPUT' &&
    document.activeElement?.tagName !== 'TEXTAREA' &&
    state.windows.library.open &&
    !state.windows.library.minimized
  ) {
    e.preventDefault();
    focusWindow('library');
    els.searchInput.focus();
  }
});

/* Initialize OS */
loadLocalPrefs();
initWindowDragging();
syncWindowElements();
updateClock();
setInterval(updateClock, 1000);
fetchGamesCatalog();
