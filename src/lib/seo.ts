// Public origin of the shop. Canonical URLs, og:url and the sitemap all point here.
export const SITE_URL = "https://sms.safealias.xyz";

// Indexable pages, in the order they appear in /sitemap.xml. Private token links
// (/a, /e, /k, /n), checkout, login and admin stay out on purpose.
export const SITEMAP_PAGES: ReadonlyArray<{
  path: string;
  changefreq: "daily" | "weekly" | "monthly" | "yearly";
  priority: number;
}> = [
  { path: "/", changefreq: "weekly", priority: 1.0 },
  { path: "/angebote", changefreq: "daily", priority: 0.9 },
  { path: "/esim", changefreq: "weekly", priority: 0.9 },
  { path: "/alias-email", changefreq: "weekly", priority: 0.8 },
  { path: "/secrets", changefreq: "monthly", priority: 0.7 },
  { path: "/berater", changefreq: "monthly", priority: 0.6 },
  { path: "/berater/sms-nummer", changefreq: "monthly", priority: 0.6 },
  { path: "/regeln", changefreq: "yearly", priority: 0.3 },
  { path: "/impressum", changefreq: "yearly", priority: 0.2 },
  { path: "/datenschutz", changefreq: "yearly", priority: 0.2 },
];

export function absoluteUrl(path: string): string {
  return path === "/" ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/** og:url meta and canonical link for an indexable page. */
export function pageSeo(path: string) {
  const url = absoluteUrl(path);
  return {
    meta: [{ property: "og:url", content: url }],
    links: [{ rel: "canonical", href: url }],
  };
}

export function sitemapXml(): string {
  const urls = SITEMAP_PAGES.map(
    (page) =>
      `  <url>\n    <loc>${absoluteUrl(page.path)}</loc>\n    <changefreq>${page.changefreq}</changefreq>\n    <priority>${page.priority.toFixed(1)}</priority>\n  </url>`,
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
