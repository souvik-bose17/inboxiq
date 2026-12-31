// Runs on the computer with the signed-in Brevo pilot CLI. No API keys needed.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  lstatSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const name = "InboxIQ Public",
  scope = "campaigns.email:read",
  callback = "https://inboxiq-v2.vercel.app/api/sync";
const cliRoot = join(
  homedir(),
  ".inboxiq-brevo-pilot",
  "node_modules",
  "@getbrevo",
  "cli",
);
const root = join(homedir(), ".inboxiq-public-brevo"),
  dir = join(root, "inboxiq-public");
const config = join(dir, "app-config.json");
const env = { ...process.env };
for (const k in env) if (k.startsWith("BREVO_")) delete env[k];
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function read(file) {
  return JSON.parse(readFileSync(file, "utf8"));
}
function run(args, cwd = root, json = false) {
  const r = spawnSync(
    process.execPath,
    [
      join(cliRoot, "dist", "bin", "index.js"),
      ...args,
      ...(json ? ["--json"] : []),
    ],
    {
      cwd,
      env,
      encoding: "utf8",
      stdio: json ? ["ignore", "pipe", "inherit"] : "inherit",
    },
  );
  check(
    r.status === 0,
    "Brevo command stopped. If login expired run this helper with --login, decline automatic creation, then retry.",
  );
  if (json) return JSON.parse(r.stdout);
}
const only = (items, value) =>
  Array.isArray(items) && items.length === 1 && items[0] === value;
function apps() {
  const all = run(["app", "list"], root, true);
  check(Array.isArray(all), "Unexpected app list. Stop and check Brevo.");
  return all.filter((a) => String(a.name).toLowerCase() === name.toLowerCase());
}
function verify(c) {
  const matches = apps(),
    a = matches[0];
  check(
    matches.length === 1 &&
      a.app_id === c.app_id &&
      a.distribution_type === "public",
    "Public app does not match this account. No further changes made.",
  );
  return a;
}
function main() {
  const action = process.argv[2] || "--prepare";
  check(
    ["--login", "--check", "--prepare", "--submit", "--status"].includes(
      action,
    ) && process.argv.length <= 3,
    "Choose --prepare, --check, --login, --status or --submit.",
  );
  check(
    read(join(cliRoot, "package.json")).version === "2.6.2",
    "Expected the pilot installation of Brevo CLI 2.6.2.",
  );
  console.log(name, "| public OAuth with PKCE |", callback, "|", scope);
  if (action === "--check") return;
  mkdirSync(root, { recursive: true, mode: 0o700 });
  for (const path of [root, dir, config])
    if (existsSync(path))
      check(!lstatSync(path).isSymbolicLink(), "Unexpected linked path.");
  if (action === "--login") {
    console.log("Choose No if prompted to create an app during login.");
    return run(["login", "--browser"]);
  }
  if (!existsSync(config)) {
    check(
      action === "--prepare",
      "No local public app yet. Run --prepare first.",
    );
    check(
      !existsSync(dir) && apps().length === 0,
      "Existing public project found. Resume that directory instead of creating another.",
    );
    console.log(
      "Review the developer terms yourself. Choose OAuth and press Enter for the default directory. Decline any extra setup. Do not authorize the default contact scopes.",
    );
    run([
      "app",
      "create",
      "--name",
      name,
      "--distribution",
      "public",
      "--redirect-uri",
      callback,
    ]);
    check(
      existsSync(config),
      "Stopped. No config in the default directory. If you chose another directory, inspect that project before retrying.",
    );
  }
  const c = read(config);
  check(
    c.app_name === name &&
      c.app_type === "oauth" &&
      c.distribution_type === "public" &&
      c.app_id &&
      only(c.auth?.redirect_uris, callback) &&
      !c.ui_app &&
      !c.brevo_function &&
      !c.auth.type,
    "Unexpected name, distribution, app type or redirect. Stopping.",
  );
  let a = verify(c);
  if (action === "--prepare") {
    if (!only(c.auth.scopes, scope)) {
      c.auth.scopes = [scope];
      writeFileSync(config, JSON.stringify(c, null, 2) + "\n");
    }
    console.log(
      "Review the upload summary. Confirm only campaign read access and the InboxIQ /api/sync callback.",
    );
    run(["app", "upload"], dir);
    a = verify(c);
  }
  check(
    only(c.auth.scopes, scope) &&
      only(a.scopes, scope) &&
      only(a.redirect_uris, callback) &&
      a.client_id,
    "Remote access is not verified. Do not submit. Check app status, upload and callback.",
  );
  console.log(
    "Read-only public configuration verified. After approval use BREVO_PUBLIC_CLIENT_ID =",
    a.client_id,
  );
  if (action === "--submit") return run(["app", "submit"], dir);
  if (action === "--status") return run(["app", "status"], dir);
  console.log(
    "Preparation complete. No submission made. Review the app and run with --submit when ready.",
  );
}
try {
  main();
} catch (e) {
  console.error(
    e instanceof SyntaxError
      ? "Unexpected CLI or configuration format."
      : e.message,
  );
  process.exitCode = 1;
}
