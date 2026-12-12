import { useEffect } from "react";

const SITE = "https://affixworld.com";
const SITE_NAME = "Affix";
const DEFAULT_TITLE =
  "Affix ~ Premium Stays, Rental Rides & Royale Wear | Kenya";
const DEFAULT_DESC =
  "Kenya's premium lifestyle platform — book furnished stays in Nairobi, hire self-drive cars, and shop Royale Wear fashion. Secure payments, instant booking.";
const DEFAULT_IMAGE = `${SITE}/affix-social-share.png`;
const DEFAULT_KEYWORDS =
  "furnished stays Kenya, holiday homes Nairobi, car hire Kenya, self-drive rental Nairobi, Royale Wear fashion Kenya, Affix stays rides wear, holiday apartments Kenya, rent a car Nairobi";

function setMeta(attr: string, key: string, value: string) {
  let el = document.querySelector(
    `meta[${attr}="${key}"]`
  ) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = value;
}

function setLink(rel: string, href: string) {
  let el = document.querySelector(
    `link[rel="${rel}"]`
  ) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.rel = rel;
    document.head.appendChild(el);
  }
  (el as HTMLLinkElement).href = href;
}

interface SeoOptions {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  path?: string;
  type?: string;
  schema?: object | null;
}

export function useSeo({
  title,
  description,
  keywords,
  image,
  path,
  type = "website",
  schema,
}: SeoOptions = {}) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    const desc = description ?? DEFAULT_DESC;
    const kw = keywords ?? DEFAULT_KEYWORDS;
    const img = image ?? DEFAULT_IMAGE;
    const canonical = `${SITE}${path ?? window.location.pathname}`;

    document.title = fullTitle;

    setMeta("name", "description", desc);
    setMeta("name", "keywords", kw);

    // Open Graph
    setMeta("property", "og:title", fullTitle);
    setMeta("property", "og:description", desc);
    setMeta("property", "og:image", img);
    setMeta("property", "og:image:secure_url", img);
    setMeta("property", "og:image:type", "image/png");
    setMeta("property", "og:image:width", "1200");
    setMeta("property", "og:image:height", "630");
    setMeta("property", "og:image:alt", "Affix — Stay, Ride and Wear");
    setMeta("property", "og:url", canonical);
    setMeta("property", "og:type", type);
    setMeta("property", "og:site_name", SITE_NAME);
    setMeta("property", "og:locale", "en_KE");

    // Twitter Card
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", fullTitle);
    setMeta("name", "twitter:description", desc);
    setMeta("name", "twitter:image", img);

    setLink("canonical", canonical);

    // JSON-LD
    document.querySelector('script[data-seo="jsonld"]')?.remove();
    if (schema) {
      const s = document.createElement("script");
      s.type = "application/ld+json";
      s.setAttribute("data-seo", "jsonld");
      s.textContent = JSON.stringify(schema);
      document.head.appendChild(s);
    }
  }, [title, description, keywords, image, path, type, JSON.stringify(schema)]);
}
