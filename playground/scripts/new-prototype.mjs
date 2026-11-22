#!/usr/bin/env node
// Scaffolds a prototype folder: npm run new -- <slug> "Title"
import fs from "node:fs";
import path from "node:path";

const [slug, title] = process.argv.slice(2);
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
  console.error('Usage: npm run new -- <kebab-case-slug> "Title"');
  process.exit(1);
}
const dir = path.join(import.meta.dirname, "..", "app", "prototypes", slug);
if (fs.existsSync(dir)) {
  console.error(`app/prototypes/${slug} already exists`);
  process.exit(1);
}
fs.mkdirSync(dir, { recursive: true });
const name = title ?? slug;
const component = slug.split("-").map((s) => s[0].toUpperCase() + s.slice(1)).join("");
const now = new Date().toISOString();
const w = (f, c) => fs.writeFileSync(path.join(dir, f), c);

w("metadata.json", JSON.stringify({
  title: name, description: "TODO", tags: [], createdAt: now.slice(0, 10), updatedAt: now, hidden: false, public: false,
}, null, 2) + "\n");
w("types.ts", "export {};\n");
w("data.ts", `export const SLUG = "${slug}";\n`);
w(`${slug}-view.tsx`, `"use client";\n\nexport function ${component}View() {\n  return (\n    <main className="mx-auto max-w-2xl px-4 pb-16 pt-16">\n      <h1 className="text-xl font-semibold">${name}</h1>\n    </main>\n  );\n}\n`);
w("page.tsx", `import { ${component}View } from "./${slug}-view";\n\nexport default function ${component}Page() {\n  return <${component}View />;\n}\n`);
w("HOW_IT_WORKS.md", `# ${name}\n\n## What It Does\nTODO\n\n## Architecture\n\`\`\`\nTODO\n\`\`\`\n\n## Frontend / API\n- TODO\n\n## Key Dependencies\n- TODO\n\n## Component Tree\n\`\`\`\npage.tsx\n└─ ${component}View\n\`\`\`\n\n## Error Handling\n- TODO\n\n## File Structure\n\`\`\`\n${slug}/\n├─ page.tsx\n├─ ${slug}-view.tsx\n├─ data.ts\n├─ types.ts\n├─ metadata.json\n└─ HOW_IT_WORKS.md\n\`\`\`\n`);
console.log(`Created app/prototypes/${slug}. Replace every TODO.`);
