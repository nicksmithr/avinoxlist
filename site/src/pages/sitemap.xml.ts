import type { APIRoute } from 'astro';
import { getAllBikeOptions, getAllBrands } from '../lib/db';
import { env } from 'cloudflare:workers';

export const GET: APIRoute = async () => {
  const bikes = await getAllBikeOptions(env.DB);
  const brands = await getAllBrands(env.DB);
  const base = 'https://avinoxlist.com';
  const today = new Date().toISOString().slice(0, 10);

  interface SitemapEntry { loc: string; changefreq: string; priority: string }
  const entries: SitemapEntry[] = [];

  entries.push({ loc: base + '/', changefreq: 'daily', priority: '1.0' });

  for (const brand of brands) {
    entries.push({ loc: `${base}/brands/${brand.slug}`, changefreq: 'weekly', priority: '0.8' });
  }

  for (const b of bikes) {
    entries.push({ loc: `${base}/bikes/${b.slug}`, changefreq: 'weekly', priority: '0.8' });
  }

  entries.push({ loc: `${base}/compare/`, changefreq: 'weekly', priority: '0.7' });
  entries.push({ loc: `${base}/value`, changefreq: 'weekly', priority: '0.7' });

  const byBrand: Record<string, typeof bikes> = {};
  for (const b of bikes) {
    (byBrand[b.brand] ??= []).push(b);
  }
  for (const brandBikes of Object.values(byBrand)) {
    for (let i = 0; i < brandBikes.length; i++) {
      for (let j = i + 1; j < brandBikes.length; j++) {
        const [a, b] = brandBikes[i].slug < brandBikes[j].slug
          ? [brandBikes[i].slug, brandBikes[j].slug]
          : [brandBikes[j].slug, brandBikes[i].slug];
        entries.push({ loc: `${base}/compare/${a}-vs-${b}`, changefreq: 'monthly', priority: '0.5' });
      }
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map(e => `  <url>
    <loc>${e.loc}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority}</priority>
  </url>`).join('\n')}
</urlset>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml' },
  });
};
