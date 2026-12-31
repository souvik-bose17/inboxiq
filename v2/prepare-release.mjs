// Run after npm test and npm run build. Deploy only the resulting directory.
import {
  mkdirSync,
  copyFileSync,
  readdirSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const out = process.argv[2];
if (!out) throw Error("Supply an unused staging directory");
mkdirSync(out);
for (const dir of ["api", "public", ""]) {
  if (dir) mkdirSync(out + "/" + dir);
  for (const name of readdirSync(dir || ".")) {
    const src = (dir ? dir + "/" : "") + name,
      target = out + "/" + src;
    if (name === "vercel.json") {
      writeFileSync(
        target,
        readFileSync(src, "utf8").replace("api/sync.ts", "api/sync.js"),
      );
      continue;
    }
    if (dir === "api" && name.endsWith(".ts"))
      writeFileSync(
        target.replace(/\.ts$/, ".js"),
        stripTypeScriptTypes(readFileSync(src, "utf8")),
      );
    else if (
      dir === "public" ||
      (!dir &&
        (/\.(tsx?|js|css)$/.test(name) ||
          [
            "sample-campaigns.json",
            "package.json",
            "package-lock.json",
            "vercel.json",
            "tsconfig.json",
            "index.html",
          ].includes(name)))
    )
      copyFileSync(src, target);
  }
}
