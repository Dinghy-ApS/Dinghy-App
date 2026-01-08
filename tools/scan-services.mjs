// tools/scan-services.mjs
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const exts = new Set([".js", ".jsx", ".ts", ".tsx"]);
const ignoreDirs = new Set(["node_modules", ".expo", ".git", "dist", "build", "android", "ios"]);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    if (ignoreDirs.has(name)) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (exts.has(path.extname(p))) out.push(p);
  }
  return out;
}

function addHit(map, key, file, line) {
  if (!map[key]) map[key] = [];
  map[key].push({ file: path.relative(ROOT, file), line: line.trim() });
}

const files = walk(ROOT);

const targets = [
  { label: "providersService", re: /from\s+["'].*\/services\/providersService["']/ },
  { label: "requestsService", re: /from\s+["'].*\/services\/requestsService["']/ },
];

const result = { providersService: {}, requestsService: {}, rawMatches: [] };

for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const lines = src.split("\n");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    for (const t of targets) {
      if (!t.re.test(line)) continue;

      // Find import statement block (kan være multiline)
      let block = line;
      let j = i;
      while (!block.includes(";") && j + 1 < lines.length) {
        j++;
        block += "\n" + lines[j];
      }

      // Gem rå import-blok (til fallback)
      result.rawMatches.push({
        service: t.label,
        file: path.relative(ROOT, f),
        importBlock: block,
      });

      // Prøv at parse destructuring: import { a, b as c } from "..."
      const m = block.match(/import\s*{\s*([^}]+)\s*}\s*from\s*["'][^"']+["']/s);
      if (m) {
        const names = m[1]
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
          .map((x) => x.split(/\s+as\s+/)[0].trim()); // tag original export-navn

        for (const n of names) addHit(result[t.label], n, f, block.replace(/\s+/g, " "));
      } else {
        // default import / namespace import
        addHit(result[t.label], "__non_destructured_import__", f, block.replace(/\s+/g, " "));
      }

      i = j; // skip til enden af import-blokken
    }
  }
}

console.log(JSON.stringify(result, null, 2));
