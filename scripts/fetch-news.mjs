import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_WEBAPP = path.resolve(__dirname, '..', 'noticias.json');
const OUT_ROOT = path.resolve(__dirname, '..', '..', 'noticias.json');

const ESPN_NEWS_ENDPOINTS = [
  { sport: 'futbol', badge: '🇲🇽 Fútbol MX / Europa', url: 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/mex.1/news?lang=es&region=mx&limit=20' },
  { sport: 'euro',   badge: '🏆 Champions League', url: 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/news?lang=es&region=mx&limit=18' },
  { sport: 'euro',   badge: '🟠 UEFA Europa League', url: 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/uefa.europa/news?lang=es&region=mx&limit=15' },
  { sport: 'euro',   badge: '🇪🇸 LaLiga / Copa del Rey', url: 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/esp.1/news?lang=es&region=mx&limit=12' },
  { sport: 'euro',   badge: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 Premier / FA Cup', url: 'https://site.web.api.espn.com/apis/site/v2/sports/soccer/eng.1/news?lang=es&region=mx&limit=12' },
  { sport: 'nfl',    badge: '🏈 NFL', url: 'https://site.web.api.espn.com/apis/site/v2/sports/football/nfl/news?lang=es&region=mx&limit=25' },
  { sport: 'nba',    badge: '🏀 NBA', url: 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/nba/news?lang=es&region=mx&limit=25' },
  { sport: 'mlb',    badge: '⚾ MLB', url: 'https://site.web.api.espn.com/apis/site/v2/sports/baseball/mlb/news?lang=es&region=mx&limit=25' },
  { sport: 'nhl',    badge: '🏒 NHL', url: 'https://site.web.api.espn.com/apis/site/v2/sports/hockey/nhl/news?lang=es&region=mx&limit=35' },
  { sport: 'f1',     badge: '🏎️ Fórmula 1', url: 'https://site.web.api.espn.com/apis/site/v2/sports/racing/f1/news?lang=es&region=mx&limit=25' }
];

const GOOGLE_RSS_QUERIES = [
  {
    sport: 'futbol',
    category: 'legionarios',
    badge: '🌍 Mexicanos en Europa',
    q: '("Santiago Giménez" OR "Edson Álvarez" OR "Raúl Jiménez" OR "Johan Vásquez" OR "Julián Quiñones" OR "Julián Araujo" OR "Obed Vargas" OR "Rodrigo Huescas" OR "Mateo Chávez" OR "Chucky Lozano") when:3d'
  },
  {
    sport: 'futbol',
    category: 'seleccion',
    badge: '🇲🇽 Selección y Liga MX',
    q: '("Selección Mexicana" OR "Liga MX" fichajes OR "Clausura 2027") futbol when:2d'
  },
  {
    sport: 'euro',
    category: 'euro',
    badge: '🇪🇺 Fútbol Europeo',
    q: '("Champions League" OR "Europa League" OR "Premier League" OR LaLiga OR "Copa del Rey" OR "FA Cup" OR "Serie A" OR Bundesliga) futbol when:2d'
  },
  {
    sport: 'nfl',
    category: 'nfl',
    badge: '🏈 NFL',
    q: '(NFL Playoffs OR "Semana 16" NFL OR "Semana 17" NFL OR Cowboys OR Chiefs OR Lions) when:2d'
  },
  {
    sport: 'nba',
    category: 'nba',
    badge: '🏀 NBA',
    q: '(NBA partidos OR NBA resultados OR Lakers OR Celtics OR Cavaliers OR Warriors) when:2d'
  },
  {
    sport: 'mlb',
    category: 'mlb',
    badge: '⚾ MLB Grandes Ligas',
    q: '(MLB OR "Grandes Ligas" OR Cooperstown OR Dodgers OR Yankees) beisbol when:3d'
  },
  {
    sport: 'nhl',
    category: 'nhl',
    badge: '🏒 NHL Hockey',
    q: '(NHL hockey OR Rangers OR Bruins OR Avalanche OR Oilers OR Panthers) when:3d'
  },
  {
    sport: 'f1',
    category: 'f1',
    badge: '🏎️ Fórmula 1',
    q: '("Checo Pérez" OR "Fórmula 1" OR Cadillac F1 OR Ferrari F1 OR Verstappen) when:3d'
  }
];

function decodeXml(str) {
  return (str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function parseRssItems(xml, sport, category, badge) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/g;
  let match;
  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const rawTitle = decodeXml((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
    const link = decodeXml((block.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || '');
    const pubDateStr = decodeXml((block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || '');
    let source = decodeXml((block.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || '');

    let cleanTitle = rawTitle;
    if (source && cleanTitle.endsWith(' - ' + source)) {
      cleanTitle = cleanTitle.slice(0, -(' - ' + source).length).trim();
    } else if (!source && cleanTitle.includes(' - ')) {
      const idx = cleanTitle.lastIndexOf(' - ');
      source = cleanTitle.slice(idx + 3).trim();
      cleanTitle = cleanTitle.slice(0, idx).trim();
    }

    if (!cleanTitle || !link) continue;
    // Skip future schedule stub pages
    if (/\b\d{1,2}\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\s+202[78]\b/i.test(cleanTitle)) continue;

    const dt = pubDateStr ? new Date(pubDateStr) : new Date();
    items.push({
      sport,
      category,
      title: cleanTitle,
      summary: '',
      image: '',
      isEditorial: true,
      source: source || 'Prensa Deportiva',
      url: link,
      publishedAt: isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString(),
      badge,
      tag: badge
    });
  }
  return items;
}

async function main() {
  const bySport = { futbol: [], euro: [], nfl: [], nba: [], mlb: [], nhl: [], f1: [] };

  // 1. Pull ESPN Spanish rich articles
  for (const ep of ESPN_NEWS_ENDPOINTS) {
    try {
      const r = await fetch(ep.url);
      if (!r.ok) continue;
      const data = await r.json();
      for (const art of (data.articles || [])) {
        const desc = (art.description || '').trim();
        const isStory = art.type === 'dStory' || art.type === 'HeadlineNews' || art.type === 'Story' || (art.type || '').includes('Recap');
        if (!isStory && desc.length < 15) continue;
        const img = (art.images && art.images[0] && art.images[0].url) || '';
        const href = (art.links && art.links.web && art.links.web.href) || 'https://www.espn.com.mx/';
        bySport[ep.sport].push({
          sport: ep.sport,
          category: ep.sport === 'futbol' ? 'legionarios' : ep.sport,
          title: (art.headline || '').trim(),
          summary: desc === '-' ? '' : desc,
          image: img,
          isEditorial: isStory,
          source: 'ESPN Deportes',
          url: href,
          publishedAt: art.published || new Date().toISOString(),
          badge: ep.badge,
          tag: ep.badge
        });
      }
    } catch (e) {
      console.error('ESPN err:', ep.sport, e.message);
    }
  }

  // 2. Pull Google News MX/Latinoamérica RSS
  for (const gq of GOOGLE_RSS_QUERIES) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(gq.q)}&hl=es-419&gl=MX&ceid=MX:es-419`;
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 ChichaScore/2.0' } });
      if (!r.ok) continue;
      const xml = await r.text();
      const parsed = parseRssItems(xml, gq.sport, gq.category, gq.badge);
      bySport[gq.sport].push(...parsed.slice(0, 10));
    } catch (e) {
      console.error('Google RSS err:', gq.sport, e.message);
    }
  }

  // Deduplicate & sort each sport by importance + recency
  const finalBySport = {};
  const flatArticles = [];

  for (const sp of Object.keys(bySport)) {
    const seen = new Set();
    const list = [];
    for (const item of bySport[sp]) {
      const key = (item.title || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '').slice(0, 44);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push(item);
    }

    list.sort((a, b) => {
      const ageHoursA = Math.max(0, (Date.now() - new Date(a.publishedAt).getTime()) / 3600000);
      const ageHoursB = Math.max(0, (Date.now() - new Date(b.publishedAt).getTime()) / 3600000);
      const scoreA = (a.isEditorial ? 25 : 0) + (a.summary ? 18 : 0) + (a.image ? 8 : 0) - ageHoursA * 1.1;
      const scoreB = (b.isEditorial ? 25 : 0) + (b.summary ? 18 : 0) + (b.image ? 8 : 0) - ageHoursB * 1.1;
      return scoreB - scoreA;
    });

    finalBySport[sp] = list.slice(0, 16);
    if (sp === 'futbol') {
      flatArticles.push(...finalBySport[sp]);
    }
  }

  // Build dynamic top highlights for futbol (also backwards-compatible with desktop widget)
  const highlights = finalBySport.futbol
    .filter(x => x.summary && x.summary.length > 20)
    .slice(0, 6)
    .map(x => ({
      player: x.title,
      summary: x.summary,
      type: x.source
    }));

  const payload = {
    updatedAt: new Date().toISOString(),
    count: Object.values(finalBySport).reduce((acc, arr) => acc + arr.length, 0),
    highlights,
    bySport: finalBySport,
    articles: flatArticles
  };

  fs.writeFileSync(OUT_WEBAPP, JSON.stringify(payload, null, 2), 'utf8');
  try { fs.writeFileSync(OUT_ROOT, JSON.stringify(payload, null, 2), 'utf8'); } catch {}
  console.log('Generated multi-sport noticias.json:', Object.fromEntries(Object.entries(finalBySport).map(([k, v]) => [k, v.length])));
}

main();
