// Local registration only. No Brevo account tokens or client secrets are sent to InboxIQ here.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, dirname } from "node:path";
const root = join(homedir(), ".inboxiq-brevo-pilot");
const callback = "https://inboxiq-v2.vercel.app/api/brevo";
const scope = "campaigns.email:read";
const dry = process.argv.includes("--check");
if (Number(process.versions.node.split(".")[0]) < 22)
  throw Error("Use Node.js 22 or 24.");
if (dry) {
  console.log("Dry run only. Private OAuth, " + scope + ", " + callback);
  process.exit(0);
}
mkdirSync(root, { recursive: true, mode: 0o700 });
const env = { ...process.env };
for (const key of Object.keys(env))
  if (key.startsWith("BREVO_")) delete env[key];
const install = spawnSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--no-save",
    "@getbrevo/cli@2.6.2",
  ],
  { cwd: root, env, stdio: "inherit", shell: process.platform === "win32" },
);
if (install.status !== 0) throw Error("Install Node.js with npm, then retry.");
const cli = join(
  root,
  "node_modules",
  "@getbrevo",
  "cli",
  "dist",
  "bin",
  "index.js",
);
function run(args, cwd = root, json = false) {
  const r = spawnSync(
    process.execPath,
    [cli, ...args, ...(json ? ["--json"] : [])],
    {
      cwd,
      env,
      stdio: json ? ["ignore", "pipe", "inherit"] : "inherit",
      encoding: "utf8",
    },
  );
  if (r.status !== 0)
    throw Error(
      "Brevo CLI failed. Check the account, network and permissions before retrying.",
    );
  return json ? JSON.parse(r.stdout) : null;
}
run(["login", "--browser"]);
const marker = join(root, "registration.json");
if (!existsSync(marker)) {
  const a = run(
    [
      "app",
      "create",
      "--name",
      "InboxIQ Reporting Pilot",
      "--distribution",
      "private",
      "--redirect-uri",
      callback,
    ],
    root,
    true,
  );
  if (a.scaffoldSkipped || !a.directory || !a.appId)
    throw Error(
      "Inspect your new app in Brevo. A fresh project directory was not created.",
    );
  writeFileSync(marker, JSON.stringify({ id: a.appId, path: a.directory }), {
    mode: 0o600,
    flag: "wx",
  });
}
const record = JSON.parse(readFileSync(marker, "utf8"));
const dir = resolve(root, record.path);
if (dirname(dir) !== root) throw Error("Unexpected project location.");
const file = join(dir, "app-config.json");
const config = JSON.parse(readFileSync(file, "utf8"));
if (
  config.app_id !== record.id ||
  config.auth?.redirect_uris?.length !== 1 ||
  config.auth.redirect_uris[0] !== callback
)
  throw Error("Check the generated app identity and callback URL.");
config.auth.scopes = [scope];
writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
run(["app", "upload", "--yes"], dir);
const info = run(
  ["app", "credentials", "--app-id", String(record.id)],
  dir,
  true,
);
if (info.scopes?.length !== 1 || info.scopes[0] !== scope)
  throw Error("Scope verification failed. Do not activate this app.");
console.log(
  "Verified campaign read only. In a private terminal, confirm the next prompt to display credentials locally. Enter them in Vercel production as BREVO_CLIENT_ID and BREVO_CLIENT_SECRET. Do not share them in chat.",
);
run(
  ["app", "credentials", "--app-id", String(record.id), "--reveal-secret"],
  dir,
);
