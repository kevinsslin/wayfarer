export interface MapSource {
  id: string;
  name: string;
  url: string;
  attribution: string;
  maxZoom: number;
  minZoom?: number;
  subdomains?: string[];
}

export const DEFAULT_MAP_SOURCE: MapSource = {
  id: "default", name: "Street Map",
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  maxZoom: 19, minZoom: 0,
};

/** Normalize saved sources without discarding an existing custom tile URL. */
export function mapSourcesFrom(value: unknown, legacyUrl: unknown, legacyAttribution: unknown): MapSource[] {
  const sources: MapSource[] = [];
  const ids = new Set<string>();
  if (Array.isArray(value)) for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const raw = item as Record<string, unknown>;
    if (typeof raw.url !== "string") continue;
    let id = typeof raw.id === "string" && raw.id.trim() ? raw.id : `map-${sources.length + 1}`;
    while (ids.has(id)) id += "-copy";
    ids.add(id);
    const maxZoom = zoom(raw.maxZoom, 19);
    const domains = Array.isArray(raw.subdomains) ? raw.subdomains : typeof raw.subdomains === "string" ? raw.subdomains.split(",") : [];
    const subdomains = domains.filter((s): s is string => typeof s === "string" && /^[a-z\d-]+$/i.test(s));
    sources.push({
      id, name: typeof raw.name === "string" && raw.name.trim() ? raw.name : `Map ${sources.length + 1}`,
      url: raw.url, attribution: typeof raw.attribution === "string" ? raw.attribution : "",
      maxZoom, minZoom: Math.min(zoom(raw.minZoom, 0), maxZoom),
      ...(subdomains.length ? { subdomains } : {}),
    });
  }
  if (sources.length) return sources;
  const url = typeof legacyUrl === "string" && legacyUrl ? legacyUrl : DEFAULT_MAP_SOURCE.url;
  return [{ ...DEFAULT_MAP_SOURCE, url, name: url === DEFAULT_MAP_SOURCE.url ? DEFAULT_MAP_SOURCE.name : "Custom map",
    attribution: typeof legacyAttribution === "string" ? legacyAttribution : DEFAULT_MAP_SOURCE.attribution }];
}

function zoom(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 30 ? value : fallback;
}

/** An existing pane keeps its choice; an absent/deleted choice uses the configured default. */
export function pickMapSource(sources: MapSource[], defaultId: string, wanted: unknown): MapSource {
  return sources.find((s) => s.id === wanted) ?? sources.find((s) => s.id === defaultId) ?? sources[0] ?? DEFAULT_MAP_SOURCE;
}

const ENTITY = /^&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i;

/**
 * An attribution reduced to text and http(s) links before Leaflet sets it as HTML.
 * Obsidian pages can reach the file system, so a tile source (possibly synced from
 * another device) must not bring scripts, event handlers or other markup with it.
 * Entities such as `&copy;` are kept; any other tag is dropped, and script/style
 * blocks are dropped with their content.
 */
export function safeAttribution(html: string): string {
  const escapeText = (s: string) => s.replace(/&/g, (m, i: number) => (ENTITY.test(s.slice(i)) ? m : "&amp;")).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const escapeAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, "");
  const links: boolean[] = [];
  let out = "";
  for (const m of cleaned.matchAll(/<(\/?)([a-z][\w-]*)([^>]*)>|([^<]+)|</gi)) {
    if (m[4] !== undefined || m[0] === "<") { out += escapeText(m[4] ?? "<"); continue; }
    if (m[2].toLowerCase() !== "a") continue;
    if (m[1]) { if (links.pop()) out += "</a>"; continue; }
    const attr = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3]);
    const href = (attr?.[1] ?? attr?.[2] ?? attr?.[3] ?? "").trim().replace(/&amp;/gi, "&");
    const ok = /^https?:\/\//i.test(href);
    links.push(ok);
    if (ok) out += `<a href="${escapeAttr(href)}" target="_blank" rel="noopener">`;
  }
  return out + links.filter(Boolean).map(() => "</a>").join("");
}
