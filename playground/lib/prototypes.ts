import fs from "node:fs";
import path from "node:path";

export type PrototypeMeta = {
  title: string;
  description: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  hidden: boolean;
  public: boolean;
};

export type Prototype = PrototypeMeta & {
  slug: string;
  hasThumbnail: boolean;
};

const PROTOTYPES_DIR = path.join(process.cwd(), "app", "prototypes");
const THUMBNAILS_DIR = path.join(process.cwd(), "public", "thumbnails");
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSlug(slug: string): boolean {
  return SLUG.test(slug);
}

function readMeta(slug: string): PrototypeMeta | null {
  try {
    const raw = fs.readFileSync(path.join(PROTOTYPES_DIR, slug, "metadata.json"), "utf8");
    const m = JSON.parse(raw) as Partial<PrototypeMeta>;
    if (typeof m.title !== "string") return null;
    return {
      title: m.title,
      description: typeof m.description === "string" ? m.description : "",
      tags: Array.isArray(m.tags) ? m.tags.filter((t): t is string => typeof t === "string") : [],
      createdAt: typeof m.createdAt === "string" ? m.createdAt : "1970-01-01",
      updatedAt: typeof m.updatedAt === "string" ? m.updatedAt : m.createdAt ?? "1970-01-01",
      hidden: m.hidden === true,
      public: m.public === true,
    };
  } catch {
    return null;
  }
}

function hasThumbnail(slug: string): boolean {
  return (
    fs.existsSync(path.join(THUMBNAILS_DIR, `${slug}.light.jpg`)) &&
    fs.existsSync(path.join(THUMBNAILS_DIR, `${slug}.dark.jpg`))
  );
}

/** Every prototype, most recently updated first. */
export function getPrototypes(): Prototype[] {
  let entries: string[] = [];
  try {
    entries = fs.readdirSync(PROTOTYPES_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && isValidSlug(d.name))
      .map((d) => d.name);
  } catch {
    return [];
  }
  const list: Prototype[] = [];
  for (const slug of entries) {
    const meta = readMeta(slug);
    if (meta) list.push({ ...meta, slug, hasThumbnail: hasThumbnail(slug) });
  }
  return list.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function getPrototype(slug: string): Prototype | null {
  if (!isValidSlug(slug)) return null;
  const meta = readMeta(slug);
  return meta ? { ...meta, slug, hasThumbnail: hasThumbnail(slug) } : null;
}

/** Only prototypes explicitly flagged public. Everything else is null (404). */
export function getPublicPrototype(slug: string): Prototype | null {
  const p = getPrototype(slug);
  return p && p.public ? p : null;
}

export function getPublicPrototypes(): Prototype[] {
  return getPrototypes().filter((p) => p.public);
}

export function hasOgAssets(slug: string) {
  const dir = path.join(process.cwd(), "public", "og");
  return {
    image: fs.existsSync(path.join(dir, `${slug}.png`)),
    video: fs.existsSync(path.join(dir, `${slug}.mp4`)),
  };
}
