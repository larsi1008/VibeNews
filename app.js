const grid = document.getElementById('news-grid');
const modal = document.getElementById('article-modal');
const modalClose = document.getElementById('modal-close');
const modalCategory = document.getElementById('modal-category');
const modalSource = document.getElementById('modal-source');
const modalTitle = document.getElementById('modal-title');
const modalSummary = document.getElementById('modal-summary');
const modalLink = document.getElementById('modal-link');

function formatDate(isoString) {
  if (!isoString) return '';
  return new Date(isoString).toLocaleDateString('de-DE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function openModal(article) {
  modalCategory.textContent = article.category || 'Allgemein';
  modalSource.textContent = article.originalLang === 'en'
    ? `${article.source} (übersetzt)`
    : article.source;
  modalTitle.textContent = article.honestTitle;
  modalSummary.textContent = article.summary;
  modalLink.href = article.originalUrl;
  modalLink.textContent = `Originalartikel bei ${article.source} öffnen ↗`;
  modal.showModal();
}

modalClose.addEventListener('click', () => modal.close());
modal.addEventListener('click', (e) => {
  if (e.target === modal) modal.close();
});

async function loadNews() {
  try {
    const res = await fetch('./data/news.json?t=' + Date.now());
    const articles = await res.json();

    if (!articles.length) {
      grid.innerHTML = '<p class="status-text">Aktuell sind noch keine gefilterten News vorhanden.</p>';
      return;
    }

    grid.innerHTML = '';

    for (const article of articles) {
      const card = document.createElement('article');
      card.className = 'card';
      card.innerHTML = `
        <div class="card-meta">
          <span class="badge">${article.category || 'Allgemein'}</span>
          <span class="source">${article.source}</span>
        </div>
        <h2>${article.honestTitle}</h2>
        <div class="card-date">${formatDate(article.publishedAt)}</div>
      `;
      card.addEventListener('click', () => openModal(article));
      grid.appendChild(card);
    }
  } catch (err) {
    grid.innerHTML = '<p class="status-text">Fehler beim Laden der Nachrichten.</p>';
    console.error(err);
  }
}

loadNews();
