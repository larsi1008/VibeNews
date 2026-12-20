const ARTICLES_PER_PAGE = 5;

const CATEGORY_ICONS = {
  lokal: 'fa-location-dot',
  gesundheit: 'fa-heart-pulse',
  wissenschaft: 'fa-flask',
  umwelt: 'fa-leaf',
  gesellschaft: 'fa-people-group',
  tech: 'fa-microchip',
  gaming: 'fa-gamepad',
  media: 'fa-film'
};

function getCategoryIcon(category) {
  const key = (category || '').toLowerCase();
  for (const [name, iconClass] of Object.entries(CATEGORY_ICONS)) {
    if (key.includes(name)) return iconClass;
  }
  return 'fa-newspaper';
}

let allArticles = [];
let filteredArticles = [];
let currentCategory = 'Alle';
let currentPage = 0;
let isTurning = false;

const sheet = document.getElementById('newspaper-sheet');
const pageGrid = document.getElementById('page-grid');
const pageIndicator = document.getElementById('page-indicator');
const sheetSection = document.getElementById('sheet-section');
const activeFilterBadge = document.getElementById('active-filter-badge');
const editionDate = document.getElementById('edition-date');
const prevBtn = document.getElementById('prev-page');
const nextBtn = document.getElementById('next-page');

const menuToggle = document.getElementById('menu-toggle');
const menuClose = document.getElementById('menu-close');
const sideMenu = document.getElementById('side-menu');
const menuBackdrop = document.getElementById('menu-backdrop');
const categoryButtons = document.querySelectorAll('#category-list button');
const themeToggle = document.getElementById('theme-toggle');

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

categoryButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    categoryButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentCategory = btn.dataset.category;
    currentPage = 0;
    applyFilter();
    renderPage();
    closeMenu();
  });
});

function applyFilter() {
  if (currentCategory === 'Alle') {
    filteredArticles = allArticles;
  } else {
    filteredArticles = allArticles.filter(article => {
      const cat = (article.category || '').toLowerCase();
      return cat.includes(currentCategory.toLowerCase());
    });
  }
  activeFilterBadge.textContent = currentCategory;
  sheetSection.textContent = `Ressort: ${currentCategory}`;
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

function renderPage() {
  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  if (currentPage >= totalPages) currentPage = totalPages - 1;

  pageIndicator.textContent = `Seite ${currentPage + 1} von ${totalPages}`;
  prevBtn.disabled = currentPage === 0;
  nextBtn.disabled = currentPage >= totalPages - 1;

  const start = currentPage * ARTICLES_PER_PAGE;
  const pageArticles = filteredArticles.slice(start, start + ARTICLES_PER_PAGE);

  if (!pageArticles.length) {
    pageGrid.innerHTML = '<p class="status-text">In diesem Ressort gibt es aktuell noch keine Artikel.</p>';
    return;
  }

  pageGrid.innerHTML = '';
  for (const article of pageArticles) {
    const iconClass = getCategoryIcon(article.category);
    const el = document.createElement('div');
    el.className = 'article-item';
    el.innerHTML = `
      <div class="icon-tile">
        <i class="fa-solid ${iconClass}"></i>
      </div>
      <div class="article-body">
        <div class="card-meta">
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
    pageGrid.appendChild(el);
  }
}

function turnPage(direction) {
  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ARTICLES_PER_PAGE));
  const nextPage = currentPage + direction;
  if (isTurning || nextPage < 0 || nextPage >= totalPages) return;

  isTurning = true;
  const animClass = direction > 0 ? 'turning-next' : 'turning-prev';
  sheet.classList.add(animClass);

  setTimeout(() => {
    currentPage = nextPage;
    renderPage();
    sheet.classList.remove(animClass);
    isTurning = false;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, 240);
}

prevBtn.addEventListener('click', () => turnPage(-1));
nextBtn.addEventListener('click', () => turnPage(1));

document.addEventListener('keydown', (e) => {
  if (modal.open || sideMenu.classList.contains('open')) return;
  if (e.key === 'ArrowRight') turnPage(1);
  if (e.key === 'ArrowLeft') turnPage(-1);
});

let touchStartX = 0;
sheet.addEventListener('touchstart', (e) => {
  touchStartX = e.changedTouches[0].screenX;
}, { passive: true });

sheet.addEventListener('touchend', (e) => {
  const diff = e.changedTouches[0].screenX - touchStartX;
  if (Math.abs(diff) > 60) {
    turnPage(diff < 0 ? 1 : -1);
  }
}, { passive: true });

async function loadNews() {
  try {
    const res = await fetch('./data/news.json?t=' + Date.now());
    allArticles = await res.json();
    applyFilter();
    renderPage();
  } catch (err) {
    pageGrid.innerHTML = '<p class="status-text">Fehler beim Laden der Ausgabe.</p>';
    console.error(err);
  }
}

loadNews();
