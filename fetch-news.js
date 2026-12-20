import fs from 'fs';
import path from 'path';
import Parser from 'rss-parser';
import { GoogleGenAI } from '@google/genai';

const parser = new Parser();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Hier kannst du später beliebig weitere RSS-Feeds hinzufügen:
const FEEDS = [
  { name: 'Rheinische Post', url: 'https://rp-online.de/feed.rss' },
  { name: 'Tagesschau', url: 'https://www.tagesschau.de/infoservices/alle-meldungen-100~rss2.xml' }
];

const DATA_FILE = path.join(process.cwd(), 'data', 'news.json');
const MAX_ARTICLES = 30; // Wie viele positive News maximal gespeichert werden

async function analyzeArticle(sourceName, title, snippet) {
  const prompt = `
Du bist ein ruhiger, konstruktiver Nachrichten-Redakteur.
Bewerte diesen Nachrichtenartikel aus der Quelle "${sourceName}".

Titel: ${title}
Kurztext: ${snippet}

Deine Aufgaben:
1. Ist die Nachricht eindeutig POSITIV, konstruktiv, ermutigend oder beschreibt einen echten Fortschritt (z. B. Medizin, Gesellschaft, Umwelt, Wissenschaft, Alltag)? Keine Kriege, keine Unfälle, keine Skandale, keine negativen Prognosen, kein Clickbait.
2. Wenn JA: Schreibe einen ehrlichen, sachlichen Titel ohne Clickbait.
3. Wenn JA: Fasse die Nachricht in 2 bis 3 klaren, ruhigen Sätzen zusammen (nur basierend auf den gegebenen Infos).

Antworte AUSSCHLIESSLICH mit gültigem JSON in diesem Format (ohne Markdown-Codeblöcke):
{
  "isPositive": true,
  "honestTitle": "Sachlicher Titel hier",
  "summary": "Kurze Zusammenfassung hier",
  "category": "Gesundheit"
}
Wenn die Nachricht nicht positiv ist, gib zurück:
{ "isPositive": false }
`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const text = response.text.trim();
    return JSON.parse(text);
  } catch (err) {
    console.error(`Fehler bei der KI-Analyse für "${title}":`, err.message);
    return { isPositive: false };
  }
}

async function run() {
  // Bestehende News laden, damit wir nichts doppelt abfragen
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

      // Wir prüfen pro Lauf immer die 8 neuesten Artikel pro Quelle (spart API-Kontingent)
      const latestItems = feed.items.slice(0, 8);

      for (const item of latestItems) {
        if (!item.link || existingUrls.has(item.link)) continue;

        const snippet = item.contentSnippet || item.content || item.summary || '';
        console.log(`Prüfe: ${item.title}`);

        const result = await analyzeArticle(feedSource.name, item.title, snippet);

        if (result.isPositive && result.honestTitle && result.summary) {
          console.log(`  -> POSITIV: ${result.honestTitle}`);
          newPositiveArticles.push({
            id: Buffer.from(item.link).toString('base64').slice(0, 16),
            source: feedSource.name,
            honestTitle: result.honestTitle,
            summary: result.summary,
            category: result.category || 'Allgemein',
            originalUrl: item.link,
            publishedAt: item.isoDate || new Date().toISOString()
          });
          existingUrls.add(item.link);
        }

        // Kurze Pause (1 Sekunde), damit wir das kostenlose API-Limit nicht reißen
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (err) {
      console.error(`Feed-Fehler bei ${feedSource.name}:`, err.message);
    }
  }

  // Neue Artikel nach oben sortieren und Liste auf MAX_ARTICLES begrenzen
  const updatedNews = [...newPositiveArticles, ...existingNews]
    .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
    .slice(0, MAX_ARTICLES);

  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(updatedNews, null, 2), 'utf-8');
  console.log(`Fertig! ${newPositiveArticles.length} neue positive News gespeichert.`);
}

run();
