import fs from 'fs';
import path from 'path';
import Parser from 'rss-parser';
import { GoogleGenAI } from '@google/genai';

// User-Agent hinzufügen, damit Feeds wie GameStar nicht mit 403 blockieren
const parser = new Parser({
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }
});
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// === DEINE EINSTELLUNGEN ===
const MIN_SCORE = 7;        // Positivitäts-Skala 1-10 (höher = strenger)
const MAX_ARTICLES = 3000;  // Wie viele Artikel maximal gespeichert werden

// Globale & deutsche Quellen (kannst du beliebig erweitern)
const FEEDS = [
  { name: 'Rheinische Post', url: 'https://rp-online.de/feed.rss', lang: 'de' },
  { name: 'Tagesschau', url: 'https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml', lang: 'de' },
  { name: 'Good News Network', url: 'https://www.goodnewsnetwork.org/feed/', lang: 'en' },
  { name: 'ScienceDaily', url: 'https://www.sciencedaily.com/rss/all.xml', lang: 'en' },
  // Tech & Gaming:
  { name: 'heise online', url: 'https://www.heise.de/rss/heise-atom.xml', lang: 'de' },
  { name: 'Golem.de', url: 'https://rss.golem.de/rss.php?feed=RSS2.0', lang: 'de' },
  { name: 'GameStar', url: 'https://www.gamestar.de/rss/gamestar.rss', lang: 'de' },
  { name: 'Rock Paper Shotgun', url: 'https://www.rockpapershotgun.com/feed', lang: 'en' },
  { name: 'PC Gamer', url: 'https://www.pcgamer.com/rss/', lang: 'en' },
  { name: 'IGN', url: 'https://feeds.feedburner.com/ign/all', lang: 'en' },
  { name: 'Polygon', url: 'https://www.polygon.com/rss/index.xml', lang: 'en' }
];
// ===========================

const DATA_FILE = path.join(process.cwd(), 'data', 'news.json');

async function analyzeArticle(sourceName, title, snippet) {
  const prompt = `
Du bist ein ruhiger, sachlicher Nachrichten-Redakteur für eine deutschsprachige, globale Good-News-Seite.
Bewerte diesen Artikel aus "${sourceName}":

Titel: ${title}
Kurztext: ${snippet}

Regeln für die Bewertung:
- Vergib einen "score" von 1 bis 10 (10 = großer positiver Fortschritt, spannende Innovation, nützliche Verbesserung oder erfreuliche Neuigkeit für Menschheit, Medizin, Umwelt, Wissenschaft, Gesellschaft, Tech, Gaming oder Medien).
- AUSSCHLUSSKRITERIEN (setze score auf 1):
  - Promi-, Klatsch- oder Boulevard-News
  - Sport-Ergebnisse, Spielertransfers oder Sportereignisse
  - Kriege, Unfälle, Verbrechen, Skandale, negative Prognosen
  - Reine Werbung oder inhaltsleeres Clickbait

Wenn der Artikel potenziell relevant ist (score >= ${MIN_SCORE}):
- Übersetze und formuliere "honestTitle" auf DEUTSCH: sachlich, ehrlich, ohne Clickbait.
- Übersetze und schreibe "summary" auf DEUTSCH: eine kurze, knackige Zusammenfassung in 1 bis 2 Sätzen für die Vorschaukarte.
- Übersetze und schreibe "detailedSummary" auf DEUTSCH: eine ausführlichere, ruhige Zusammenfassung in 4 bis 6 Sätzen (mit den wichtigsten Hintergründen und warum das eine gute Nachricht ist – ohne Dinge dazuzuerfinden, die nicht im Text stehen).
- Vergib eine kurze deutsche Kategorie – nutze GENAU EINE aus dieser Liste:
  Lokal, Gesundheit, Wissenschaft, Umwelt, Gesellschaft, Tech, Gaming, Media

Antworte AUSSCHLIESSLICH mit gültigem JSON (ohne Markdown-Codeblöcke):
{
  "score": 8,
  "honestTitle": "Sachlicher deutscher Titel",
  "summary": "Kurze 1-2 Satz Vorschau.",
  "detailedSummary": "Ausführlichere Zusammenfassung in 4-6 Sätzen.",
  "category": "Tech"
}
`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    return JSON.parse(response.text.trim());
  } catch (err) {
    console.error(`Fehler bei der KI-Analyse für "${title}":`, err.message);
    return { score: 0 };
  }
}

async function run() {
  let existingNews = [];
  if (fs.existsSync(DATA_FILE)) {
    existingNews = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  }
  const existingUrls = new Set(existingNews.map(item => item.originalUrl));

  const newPositiveArticles = [];

  for (const feedSource of FEEDS) {
    try {
      console.log(`Lese Feed: ${feedSource.name}...`);
      const feed = await parser.parseURL(feedSource.url);
      const latestItems = feed.items.slice(0, 6); // 6 neueste pro Feed

      for (const item of latestItems) {
        if (!item.link || existingUrls.has(item.link)) continue;

        const snippet = item.contentSnippet || item.content || item.summary || '';
        console.log(`Prüfe: ${item.title}`);

        const result = await analyzeArticle(feedSource.name, item.title, snippet);

        if (result.score >= MIN_SCORE && result.honestTitle && result.summary) {
          console.log(`  -> PASS (${result.score}/10): ${result.honestTitle}`);
          newPositiveArticles.push({
            id: Buffer.from(item.link).toString('base64').slice(0, 16),
            source: feedSource.name,
            originalLang: feedSource.lang,
            score: result.score,
            honestTitle: result.honestTitle,
            summary: result.summary,
            detailedSummary: result.detailedSummary || result.summary,
            category: result.category || 'Allgemein',
            originalUrl: item.link,
            publishedAt: item.isoDate || new Date().toISOString()
          });
          existingUrls.add(item.link);
        }

        // Kurze Pause, um das kostenlose API-Limit zu schonen
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (err) {
      console.error(`Feed-Fehler bei ${feedSource.name}:`, err.message);
    }
  }

  const updatedNews = [...newPositiveArticles, ...existingNews]
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
    .slice(0, MAX_ARTICLES);

  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(updatedNews, null, 2), 'utf-8');
  console.log(`Fertig! ${newPositiveArticles.length} neue positive News gespeichert.`);
}

run();
