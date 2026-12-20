// === EINSTELLUNGEN ===
const INITIAL_BATCH = 5;
const SCROLL_BATCH = 5;
const ARTICLES_PER_PAGE = 50;
const UPDATE_INTERVAL_HOURS = 1;
const NEW_BADGE_HOURS = 3;
// =====================

const AVAILABLE_TOPICS = [
  { key: 'lokal',        label: 'Lokale News',  icon: 'fa-location-dot' },
  { key: 'politik',      label: 'Politik',      icon: 'fa-landmark' },
  { key: 'gesundheit',   label: 'Gesundheit',   icon: 'fa-heart-pulse' },
  { key: 'wissenschaft', label: 'Wissenschaft', icon: 'fa-flask' },
  { key: 'umwelt',       label: 'Umwelt',       icon: 'fa-leaf' },
  { key: 'gesellschaft', label: 'Gesellschaft', icon: 'fa-people-group' },
  { key: 'tech',         label: 'Tech',         icon: 'fa-microchip' },
  { key: 'gaming',       label: 'Gaming',       icon: 'fa-gamepad' },
  { key: 'media',        label: 'Media',        icon: 'fa-film' }
];

const CATEGORY_ICONS = Object.fromEntries(AVAILABLE_TOPICS.map(t => [t.key, t.icon]));

function getCategoryKey(category) {
  const key = (category || '').toLowerCase();
  for (const name of Object.keys(CATEGORY_ICONS)) {
    if (key.includes(name)) return name;
  }
  return 'allgemein';
}

function getCategoryIcon(category) {
  return CATEGORY_ICONS[getCategoryKey(category)] || 'fa-newspaper';
}

function isNewArticle(isoString) {
  if (!isoString) return false;
  const ageMs = Date.now() - new Date(isoString).getTime();
  return ageMs >= 0 && ageMs <= NEW_BADGE_HOURS * 60 * 60 * 1000;
}

// Gespeicherte Themen laden (null = erster Besuch!)
const storedTopicsRaw = localStorage.getItem('news-selected-topics');
let selectedTopics = storedTopicsRaw ? JSON.parse(storedTopicsRaw) : AVAILABLE_TOPICS.map(t => t.key);
let draftTopics = new Set(selectedTopics);

let allArticles = [];
let filteredArticles = [];
let currentCategory = 'Mein Feed';
let currentPage = 0;
let loadedOnPage = 0;

// DOM-Elemente
const feedContainer = document.getElementById('feed-container');
const pageGrid = document.getElementById('page-grid');
const pageIndicator = document.getElementById('page-indicator');
const sheetSection = document.getElementById('sheet-section');
const activeFilterBadge = document.getElementById('active-filter-badge');
const editionDate = document.getElementById('edition-date');
const updateTimer = document.getElementById('update-timer');
const scrollSentinel = document.getElementById('scroll-sentinel');
const scrollStatus = document.getElementById('scroll-status');
const paginationBar = document.getElementById('pagination-bar');
const paginationInfo = document.getElementById('pagination-info');
const prevBtn = document.getElementById('prev-page');
const nextBtn = document.getElementById('next-page');

// Burger-Menü & Settings
const menuToggle = document.getElementById('menu-toggle');
const menuClose = document.getElementById('menu-close');
const sideMenu = document.getElementById('side-menu');
const menuBackdrop = document.getElementById('menu-backdrop');
const categoryButtons = document.querySelectorAll('#category-list button');
const openTopicsBtn = document.getElementById('open-topics-btn');
const mutedWordsInput = document.getElementById('muted-words-input');
const themeToggle = document.getElementById('theme-toggle');

// Themen-Modal
const topicsModal = document.getElementById('topics-modal');
const topicsClose = document.getElementById('topics-close');
const topicsGrid = document.getElementById('topics-grid');
const topicsSelectAll = document.getElementById('topics-select-all');
const topicsSave = document.getElementById('topics-save');

// Artikel-Modal
const modal = document.getElementById('article-modal');
const modalClose = document.getElementById('modal-close');
const modalIcon = document.getElementById('modal-icon');
const modalCategory = document.getElementById('modal-category');
const modalSource = document.getElementById('modal-source');
const modalDate = document.getElementById('modal-date');
const modalTitle = document.getElementById('modal-title');
const modalSummary = document.getElementById('modal-summary');
const modalLink = document.getElementById('modal-link');

editionDate.textContent = new Date().toLocaleDateString('de-DE', {
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric'
});

function updateCountdown() {
  const now = new Date();
  const next = new Date(now);
  next.setUTCMinutes(0, 0, 0);

  const currentHour = next.getUTCHours();
  const nextHour = (Math.floor(currentHour / UPDATE_INTERVAL_HOURS) + 1) * UPDATE_INTERVAL_HOURS;
  next.setUTCHours(nextHour);

  const diffMs = Math.max(0, next - now);
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const pad = (n) => String(n).padStart(2, '0');
  const timeStr = hours > 0
    ? `${hours}:${pad(mins)}:${pad(secs)}`
    : `${pad(mins)}:${pad(secs)}`;

  updateTimer.innerHTML = `<i class="fa-regular fa-clock"></i> Nächstes Update in ${timeStr}`;
}
updateCountdown();
setInterval(updateCountdown, 1000);

function formatDateTime(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  const datePart = d.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
  const timePart = d.toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit'
  });
  return `${datePart} · ${timePart} Uhr`;
}

// Menü
function openMenu() {
  sideMenu.classList.add('open');
  menuBackdrop.hidden = false;
}
function closeMenu() {
  sideMenu.classList.remove('open');
  menuBackdrop.hidden = true;
}
menuToggle.addEventListener('click', openMenu);
menuClose.addEventListener('click', closeMenu);
menuBackdrop.addEventListener('click', closeMenu);

// Dark/Light Mode (Standard: dark)
const savedTheme = localStorage.getItem('news-theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
updateThemeButton(savedTheme);

function updateThemeButton(theme) {
  themeToggle.innerHTML = theme === 'dark'
    ? '<i class="fa-solid fa-sun"></i> Hell-Modus aktivieren'
    : '<i class="fa-solid fa-moon"></i> Dark-Modus aktivieren';
}
themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme');
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('news-theme', next);
  updateThemeButton(next);
});

// Themen-Auswahlfenster (Onboarding & Bearbeiten)
function renderTopicsGrid() {
  topicsGrid.innerHTML = '';
  for (const topic of AVAILABLE_TOPICS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'topic-chip' + (draftTopics.has(topic.key) ? ' selected' : '');
    chip.setAttribute('data-cat', topic.key);
    chip.innerHTML = `<i class="fa-solid ${topic.icon}"></i><span>${topic.label}</span>`;
    chip.addEventListener('click', () => {
      if (draftTopics.has(topic.key)) {
        draftTopics.delete(topic.key);
      } else {
        draftTopics.add(topic.key);
      }
      chip.classList.toggle('selected');
    });
    topicsGrid.appendChild(chip);
  }
}

function openTopicsModal() {
  draftTopics = new Set(selectedTopics);
  renderTopicsGrid();
  topicsModal.showModal();
}

openTopicsBtn.addEventListener('click', () => {
  closeMenu();
  openTopicsModal();
});

topicsClose.addEventListener('click', () => topicsModal.close());
topicsModal.addEventListener('click', (e) => {
  if (e.target === topicsModal) topicsModal.close();
});

topicsSelectAll.addEventListener('click', () => {
  draftTopics = new Set(AVAILABLE_TOPICS.map(t => t.key));
  renderTopicsGrid();
});

topicsSave.addEventListener('click', () => {
  selectedTopics = Array.from(draftTopics);
  localStorage.setItem('news-selected-topics', JSON.stringify(selectedTopics));
  topicsModal.close();

  // Direkt auf "Mein Feed" wechseln
  currentCategory = 'Mein Feed';
  categoryButtons.forEach(b => b.classList.toggle('active', b.dataset.category === 'Mein Feed'));
  resetAndRender();
});

// Stummgeschaltete Begriffe
let mutedWordsRaw = localStorage.getItem('news-muted-words') || '';
mutedWordsInput.value = mutedWordsRaw;
mutedWordsInput.addEventListener('input', () => {
  mutedWordsRaw = mutedWordsInput.value;
  localStorage.setItem('news-muted-words', mutedWordsRaw);
  resetAndRender();
});

// Kategorie-Wechsel im Menü
categoryButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    categoryButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.category;
    closeMenu();
    resetAndRender();
  });
});

function applyFilter() {
  const mutedList = mutedWordsRaw
    .split(',')
    .map(w => w.trim().toLowerCase())
    .filter(Boolean);

  filteredArticles = allArticles.filter(article => {
    const catKey = getCategoryKey(article.category);
    const text = `${article.honestTitle || ''} ${article.summary || ''} ${article.detailedSummary || ''}`.toLowerCase();

    if (mutedList.some(word => text.includes(word))) return false;

    if (currentCategory === 'Mein Feed') {
      return selectedTopics.includes(catKey);
    }

    if (currentCategory !== 'Alle') {
      return (article.category || '').toLowerCase().includes(currentCategory.toLowerCase());
    }

    return true;
  });

  activeFilterBadge.textContent = currentCategory;
  sheetSection.textContent = currentCategory === 'Mein Feed'
    ? `Mein Feed (${selectedTopics.length} Themen)`
    : `Ressort: ${currentCategory}`;
}

function openModal(article) {
  const iconClass = getCategoryIcon(article.category);
  modalIcon.innerHTML = `<i class="fa-solid ${iconClass}"></i>`;
  modalCategory.textContent = article.category || 'Allgemein';
  modalSource.textContent = article.originalLang === 'en'
    ? `${article.source} (übersetzt)`
    : article.source;
  modalDate.textContent = formatDateTime(article.publishedAt);
  modalTitle.textContent = article.honestTitle;
  modalSummary.textContent = article.detailedSummary || article.summary;
  modalLink.href = article.originalUrl;
  modalLink.innerHTML = `Originalartikel bei ${article.source} öffnen <i class="fa-solid fa-arrow-up-right-from-square"></i>`;
  modal.showModal();
}

modalClose.addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.close();
});

const revealObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) {
      entry.target.classList.add('revealed');
      revealObserver.unobserve(entry.target);
    }
  }
}, { threshold: 0.08 });

function createArticleCard(article) {
  const catKey = getCategoryKey(article.category);
  const iconClass = getCategoryIcon(article.category);
  const newBadgeHtml = isNewArticle(article.publishedAt)
    ? '<span class="new-badge">Neu</span>'
    : '';

  const el = document.createElement('div');
  el.className = 'article-item';
  el.setAttribute('data-cat', catKey);
  el.innerHTML = `
    <div class="icon-tile">
      <i class="fa-solid ${iconClass}"></i>
    </div>
    <div class="article-body">
      <div class="card-meta">
        ${newBadgeHtml}
        <span class="badge">${article.category || 'Allgemein'}</span>
        <span class="source">${article.source}</span>
      </div>
      <h2>${article.honestTitle}</h2>
      <p class="article-excerpt">${article.summary}</p>
      <div class="article-date">
        <i class="fa-regular fa-clock"></i> ${formatDateTime(article.publishedAt)}
      </div>
    </div>
  `;
  el.addEventListener('click', () => openModal(article));
  revealObserver.observe(el);
  return el;
}

function getCurrentPageArticles() {
  const start = currentPage * ARTICLES_PER_PAGE;
  return filteredArticles.slice(start, start + ARTICLES_PER_PAGE);
}

function updateControls() {
  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  const pageArticles = getCurrentPageArticles();

  pageIndicator.textContent = `Seite ${currentPage + 1} von ${totalPages}`;

  if (loadedOnPage < pageArticles.length) {
    scrollStatus.textContent = `Zeige ${loadedOnPage} von ${pageArticles.length} Artikeln – scrolle weiter für mehr.`;
  } else if (pageArticles.length > 0 && currentPage < totalPages - 1) {
    scrollStatus.textContent = `Alle ${pageArticles.length} Artikel dieser Seite geladen.`;
  } else {
    scrollStatus.textContent = '';
  }

  const showPagination = totalPages > 1 && (loadedOnPage >= pageArticles.length || currentPage > 0);
  paginationBar.hidden = !showPagination;
  prevBtn.disabled = currentPage === 0;
  nextBtn.disabled = currentPage >= totalPages - 1;
  paginationInfo.textContent = `Seite ${currentPage + 1} / ${totalPages}`;
}

function appendNextBatch(count) {
  const pageArticles = getCurrentPageArticles();
  if (loadedOnPage >= pageArticles.length) return;

  const nextItems = pageArticles.slice(loadedOnPage, loadedOnPage + count);
  for (const article of nextItems) {
    pageGrid.appendChild(createArticleCard(article));
  }
  loadedOnPage += nextItems.length;
  updateControls();
}

function renderCurrentPage() {
  const pageArticles = getCurrentPageArticles();
  pageGrid.innerHTML = '';
  loadedOnPage = 0;

  if (!pageArticles.length) {
    const emptyMsg = currentCategory === 'Mein Feed' && selectedTopics.length === 0
      ? 'Du hast noch keine Themen für „Mein Feed“ ausgewählt. Öffne oben links das Menü und klicke auf „Themen anpassen“.'
      : 'In diesem Ressort gibt es aktuell noch keine Artikel.';
    pageGrid.innerHTML = `<p class="status-text">${emptyMsg}</p>`;
    scrollStatus.textContent = '';
    paginationBar.hidden = true;
    pageIndicator.textContent = 'Seite 1 von 1';
    return;
  }

  appendNextBatch(INITIAL_BATCH);
}

function resetAndRender() {
  currentPage = 0;
  applyFilter();
  renderCurrentPage();
}

function goToPage(targetPage) {
  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  if (targetPage < 0 || targetPage >= totalPages) return;

  feedContainer.classList.add('switching');
  setTimeout(() => {
    currentPage = targetPage;
    renderCurrentPage();
    feedContainer.classList.remove('switching');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, 180);
}

prevBtn.addEventListener('click', () => goToPage(currentPage - 1));
nextBtn.addEventListener('click', () => goToPage(currentPage + 1));

const observer = new IntersectionObserver((entries) => {
  if (entries[0].isIntersecting) {
    appendNextBatch(SCROLL_BATCH);
  }
}, { rootMargin: '0px' });
observer.observe(scrollSentinel);

async function loadNews() {
  try {
    const res = await fetch('./data/news.json?t=' + Date.now());
    allArticles = await res.json();
    applyFilter();
    renderCurrentPage();

    // Beim allerersten Besuch automatisch das Themen-Auswahlfenster öffnen
    if (!storedTopicsRaw) {
      openTopicsModal();
    }
  } catch (err) {
    pageGrid.innerHTML = '<p class="status-text">Fehler beim Laden der Ausgabe.</p>';
    console.error(err);
  }
}

loadNews();
