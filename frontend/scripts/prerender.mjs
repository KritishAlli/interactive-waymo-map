// Runs after `vite build` (see the build script in package.json). Writes the fare guide
// from src/fareGuide.js into static HTML so search engines see real content without running
// the map:
//   dist/index.html            home page, all cities
//   dist/<slug>.html           one page per city (/los-angeles etc.), own title + canonical
//   dist/sitemap.xml           every page above
// React replaces the static content on mount; About.jsx renders the same content in the
// panel, so the page keeps it after JavaScript runs.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SITE_URL, CITY_PAGES, CITY_LIST, ALL_CITY_FARES, GENERAL_FAQ, cityFaq, cityFares, RATES_UPDATED,
  BOOKING_FEE, MINIMUM_FARE, PEAK_NOTE,
} from '../src/fareGuide.js';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const template = readFileSync(join(DIST, 'index.html'), 'utf8');
const today = new Date().toISOString().slice(0, 10);

const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// replace exactly one match, or fail the build: a silent miss would ship wrong metadata
function swap(html, pattern, replacement) {
  const matches = html.match(new RegExp(pattern.source, 'g')) || [];
  if (matches.length !== 1) throw new Error(`prerender: expected 1 match for ${pattern}, got ${matches.length}`);
  return html.replace(pattern, () => replacement);
}

const S = {
  main: 'position:fixed;inset:0;overflow-y:auto;background-color:var(--app-bg,#e9ecf1);color:var(--text-secondary,#5b6472);font-family:Figtree,-apple-system,BlinkMacSystemFont,\'Segoe UI\',system-ui,sans-serif;font-size:15px;line-height:1.5',
  hero: 'min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:0 24px;text-align:center;box-sizing:border-box',
  h1: 'margin:0;font-size:30px;font-weight:700;letter-spacing:-0.02em;line-height:1.15;color:var(--text,#0e1621)',
  lede: 'margin:0;max-width:420px;font-size:16px',
  article: 'max-width:640px;margin:0 auto;padding:24px 16px 48px',
  h2: 'margin:24px 0 8px;font-size:20px;color:var(--text,#0e1621)',
  h3: 'margin:16px 0 4px;font-size:16px;color:var(--text,#0e1621)',
  table: 'width:100%;border-collapse:collapse;margin:0 0 8px',
  cell: 'padding:4px 8px 4px 0;border-bottom:1px solid var(--border,#d4d9e1);text-align:left',
  a: 'color:var(--accent-text,#006e62)',
};

function table(head, rows) {
  const th = head.map((h) => `<th scope="col" style="${S.cell}">${esc(h)}</th>`).join('');
  const tr = rows.map((r) => `<tr>${r.map((c) => `<td style="${S.cell}">${c}</td>`).join('')}</tr>`).join('');
  return `<table style="${S.table}"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}

function renderMain({ h1, lede, city }) {
  const featured = city ? cityFares(city) : null;
  const faq = city ? [...cityFaq(city), ...GENERAL_FAQ] : GENERAL_FAQ;
  const parts = [];

  if (featured) {
    parts.push(`<h2 style="${S.h2}">Example ${esc(featured.label)} Waymo fares</h2>`);
    parts.push(table(['Trip', 'Estimated fare'],
      featured.examples.map((e) => [`${e.miles} miles, ~${e.minutes} min`, `${esc(e.low)} – ${esc(e.high)}`])));
  }
  parts.push(`<h2 style="${S.h2}">Waymo rates by city</h2>`);
  parts.push(table(['City', 'Per mile', 'Per minute', '5-mile trip'],
    ALL_CITY_FARES.map((c) => [
      `<a style="${S.a}" href="/${c.slug}">${esc(c.label)}</a>`, c.perMile, c.perMinute, c.examples[1].estimate,
    ])));
  parts.push(`<p style="margin:0">Plus a ${BOOKING_FEE} booking fee, ${MINIMUM_FARE} minimum. Standard time of day; trips cost ${PEAK_NOTE} and 15% less at night. Rates updated ${esc(RATES_UPDATED)}.${city ? ` <a style="${S.a}" href="/">All cities</a>.` : ''}</p>`);
  parts.push(`<h2 style="${S.h2}">Frequently asked questions</h2>`);
  for (const { q, a } of faq) parts.push(`<h3 style="${S.h3}">${esc(q)}</h3><p style="margin:0">${esc(a)}</p>`);
  parts.push('<p style="margin:24px 0 0;font-size:13px">Unofficial project. Not affiliated with Waymo.</p>');

  return `<main style="${S.main}">
        <div style="${S.hero}">
          <h1 style="${S.h1}">${esc(h1)}</h1>
          <p style="${S.lede}">${esc(lede)}</p>
          <noscript><p style="margin:0">The map needs JavaScript to run.</p></noscript>
        </div>
        <article style="${S.article}">${parts.join('\n')}</article>
      </main>`;
}

function faqJsonLd(faq) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

function renderPage({ path, title, description, h1, lede, city }) {
  const url = SITE_URL + path;
  let html = template;
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`);
  html = swap(html, /<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(description)}" />`);
  html = swap(html, /<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`);
  html = swap(html, /<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  html = swap(html, /<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(title)}" />`);
  html = swap(html, /<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(description)}" />`);
  html = swap(html, /<meta name="twitter:title" content="[^"]*" \/>/, `<meta name="twitter:title" content="${esc(title)}" />`);
  html = swap(html, /<meta name="twitter:description" content="[^"]*" \/>/, `<meta name="twitter:description" content="${esc(description)}" />`);
  html = swap(html, /<main[\s\S]*?<\/main>/, renderMain({ h1, lede, city }));
  html = swap(html, /<\/head>/, `  ${faqJsonLd(city ? [...cityFaq(city), ...GENERAL_FAQ] : GENERAL_FAQ)}\n  </head>`);
  return html;
}

const pages = [
  {
    path: '/',
    file: 'index.html',
    title: 'Waymo Fares Calculator – Estimate Waymo Ride Prices (2026)',
    description: `How much does Waymo cost? Estimate Waymo robotaxi fares by city, see per-mile and per-minute rates, and check if an address is in a Waymo service area in SF, LA, Phoenix, Miami, Dallas and ${CITY_PAGES.length - 5} more cities.`,
    h1: 'Waymo Fare Calculator',
    lede: `Estimate Waymo robotaxi fares and check whether an address is inside a Waymo service area in ${CITY_LIST}.`,
    city: null,
  },
  ...CITY_PAGES.map((city) => {
    const c = cityFares(city);
    return {
      path: `/${city.slug}`,
      file: `${city.slug}.html`,
      title: `Waymo Fares in ${city.label} – ${city.label} Waymo Price Calculator (2026)`,
      description: `How much is a Waymo in ${city.label}? About ${c.perMile}/mile plus ${c.perMinute}/minute and a ${BOOKING_FEE} booking fee; a 5-mile trip is about ${c.examples[1].estimate}. Estimate your ${city.label} Waymo fare and see the service area map.`,
      h1: `${city.label} Waymo Fare Calculator`,
      lede: `Estimate Waymo fares in ${city.region} and check whether an address is inside the ${city.label} Waymo service area.`,
      city,
    };
  }),
];

for (const page of pages) {
  const out = join(DIST, page.file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderPage(page));
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url>\n    <loc>${SITE_URL}${p.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
writeFileSync(join(DIST, 'sitemap.xml'), sitemap);

console.log(`prerender: wrote ${pages.length} pages and sitemap.xml`);
