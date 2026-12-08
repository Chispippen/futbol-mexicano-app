import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(__dirname, '..', 'noticias.json');

const QUERIES = [
  {
    category: 'legionarios',
    badge: '🌍 Mexicanos en el Extranjero',
    q: '("Santiago Giménez" OR "Edson Álvarez" OR "Raúl Jiménez" OR "Johan Vásquez" OR "Julián Quiñones" OR "Hirving Lozano" OR "Chucky Lozano" OR "Obed Vargas" OR "Rodrigo Huescas" OR "Mateo Chávez" OR "Julián Araujo") when:7d'
  },
  {
    category: 'seleccion',
    badge: '🇲🇽 Selección Mexicana',
    q: '("Selección Mexicana" OR "Rafa Márquez Selección") futbol when:7d'
  },
  {
    category: 'internacional',
    badge: '🌎 Clubes MX Internacional',
    q: '("Copa Intercontinental" Toluca OR "Concachampions" clubes mexicanos OR "Mundial de Clubes" mexicanos) when:10d'
  }
];

const PLAYER_TAGS = [
  { key: 'quiñones', tag: 'Julián Quiñones (Al-Qadsiah)' },
  { key: 'quinones', tag: 'Julián Quiñones (Al-Qadsiah)' },
  { key: 'santiago giménez', tag: 'Santiago Giménez (FC Porto)' },
  { key: 'santi giménez', tag: 'Santiago Giménez (FC Porto)' },
  { key: 'santiago gimenez', tag: 'Santiago Giménez (FC Porto)' },
  { key: 'edson álvarez', tag: 'Edson Álvarez (West Ham)' },
  { key: 'edson alvarez', tag: 'Edson Álvarez (West Ham)' },
  { key: 'raúl jiménez', tag: 'Raúl Jiménez (Wolves)' },
  { key: 'raul jimenez', tag: 'Raúl Jiménez (Wolves)' },
  { key: 'johan vásquez', tag: 'Johan Vásquez (Genoa)' },
  { key: 'johan vasquez', tag: 'Johan Vásquez (Genoa)' },
  { key: 'lozano', tag: 'Chucky Lozano (MLS)' },
  { key: 'obed vargas', tag: 'Obed Vargas (Atlético de Madrid)' },
  { key: 'huescas', tag: 'Rodrigo Huescas (FC Copenhague)' },
  { key: 'mateo chávez', tag: 'Mateo Chávez (AZ Alkmaar)' },
  { key: 'mateo chavez', tag: 'Mateo Chávez (AZ Alkmaar)' },
  { key: 'julián araujo', tag: 'Julián Araujo (Bournemouth)' },
  { key: 'julian araujo', tag: 'Julián Araujo (Bournemouth)' },
  { key: 'fidalgo', tag: 'Álvaro Fidalgo (Real Betis)' },
  { key: 'hormiga', tag: 'Armando González (Olympiacos)' },
  { key: 'armando gonzález', tag: 'Armando González (Olympiacos)' },
  { key: 'césar montes', tag: 'César Montes (Lokomotiv)' },
  { key: 'luis chávez', tag: 'Luis Chávez (Dinamo Moscú)' },
  { key: 'padilla', tag: 'Álex Padilla (Athletic Club)' },
  { key: 'carrillo', tag: 'Stephano Carrillo (Feyenoord)' },
  { key: 'berterame', tag: 'Germán Berterame (Inter Miami)' },
  { key: 'héctor herrera', tag: 'Héctor Herrera (Houston Dynamo)' },
  { key: 'selección mexicana', tag: 'Selección Mexicana' },
  { key: 'rafa márquez', tag: 'Selección Mexicana • Rafa Márquez' },
  { key: 'toluca', tag: 'Toluca • Copa Intercontinental' }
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

function detectTag(title, fallbackBadge) {
  const lower = title.toLowerCase();
  for (const p of PLAYER_TAGS) {
    if (lower.includes(p.key)) return p.tag;
  }
  return fallbackBadge;
}

function parseRssItems(xml, category, badge) {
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
    const dt = pubDateStr ? new Date(pubDateStr) : new Date();
    items.push({
      title: cleanTitle,
      source: source || 'Prensa Internacional',
      url: link,
      publishedAt: isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString(),
      category,
      badge,
      tag: detectTag(cleanTitle, badge)
    });
  }
  return items;
}

async function main() {
  const allItems = [];

  for (const qObj of QUERIES) {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(qObj.q)}&hl=es-419&gl=MX&ceid=MX:es-419`;
      const resp = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) FutbolMexicano360/2.0' }
      });
      if (resp.ok) {
        const xml = await resp.text();
        const parsed = parseRssItems(xml, qObj.category, qObj.badge);
        allItems.push(...parsed.slice(0, 14));
      }
    } catch (err) {
      console.error('Error fetching RSS for', qObj.category, err.message);
    }
  }

  // Deduplicate by normalized headline prefix
  const seen = new Set();
  const unique = [];
  for (const item of allItems) {
    const key = item.title.toLowerCase().replace(/[^a-záéíóúñ0-9]/g, '').slice(0, 48);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }

  const byCat = {
    legionarios: unique.filter(x => x.category === 'legionarios').slice(0, 18),
    seleccion: unique.filter(x => x.category === 'seleccion').slice(0, 10),
    internacional: unique.filter(x => x.category === 'internacional').slice(0, 10)
  };
  const balanced = [...byCat.legionarios, ...byCat.seleccion, ...byCat.internacional];
  balanced.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

  const payload = {
    updatedAt: new Date().toISOString(),
    count: balanced.length,
    highlights: [
      {
        player: "Julián Quiñones (Al-Qadsiah)",
        summary: "Histórico: superó el récord de Hugo Sánchez (43 goles en 1989) al llegar a 44 goles en el año natural 2026 con gol de chilena en la Champions de Asia.",
        type: "Récord Internacional"
      },
      {
        player: "Obed Vargas (Atlético de Madrid)",
        summary: "El Valencia de Javier 'Vasco' Aguirre solicitó formalmente al Atlético de Madrid su préstamo para el mercado invernal de enero 2027.",
        type: "Mercado Europeo"
      },
      {
        player: "Santiago Giménez (FC Porto)",
        summary: "Sufrió una contusión en el tobillo izquierdo en Portugal y está en duda para Champions League; en Italia y Portugal reportan análisis sobre su préstamo del AC Milan.",
        type: "Reporte Médico / Club"
      },
      {
        player: "Raúl Jiménez & Edson Álvarez (Inglaterra)",
        summary: "Raúl Jiménez se recupera de cirugía de rodilla para volver en enero de 2027 con Wolves; Edson Álvarez volvió a sumar minutos en West Ham bajo el DT Scott Parker.",
        type: "Inglaterra"
      },
      {
        player: "Hirving 'Chucky' Lozano (MLS)",
        summary: "LA Galaxy anunció que no ejercerá la opción de compra; reporta de vuelta con San Diego FC con futuro por definirse para 2027.",
        type: "Mercado MLS"
      },
      {
        player: "Selección Mexicana (DT Rafa Márquez)",
        summary: "Confirmado partido de preparación México vs Guatemala el 31 de enero de 2027 en Texas con base de Liga MX, rumbo al duelo ante EE. UU. en Nations League en marzo.",
        type: "Selección Nacional"
      }
    ],
    articles: balanced
  };

  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`Saved ${payload.articles.length} live news articles to ${OUT_FILE}`);
}

main();
