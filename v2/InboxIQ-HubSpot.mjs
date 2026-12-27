// Run locally with Node 22+. No personal keys in this script, project, or command line.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  lstatSync,
  readdirSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
const base = "https://inboxiq-v2.vercel.app";
const project = {
  name: "InboxIQ Reporting",
  srcDir: "src",
  platformVersion: "2026.03",
};
const app = {
  uid: "inboxiq_reporting",
  type: "app",
  config: {
    name: "InboxIQ Reporting",
    description:
      "Track total contacts, leads and customers in a shared InboxIQ report. Read-only, with daily and manual refresh.",
    logo: "/app/inboxiq.png",
    distribution: "marketplace",
    auth: {
      type: "oauth",
      redirectUrls: [base + "/api/sync"],
      requiredScopes: ["oauth", "crm.objects.contacts.read"],
      optionalScopes: [],
      conditionallyRequiredScopes: [],
    },
    permittedUrls: { fetch: ["https://api.hubapi.com"], iframe: [], img: [] },
    support: {
      supportUrl: base + "/support.html",
      documentationUrl: base + "/hubspot.html",
    },
  },
};
const root = join(homedir(), ".inboxiq-hubspot"),
  work = join(root, "project"),
  src = join(work, "src"),
  dir = join(src, "app");
const cli = join(root, "node_modules", "@hubspot", "cli"),
  bin = join(cli, "bin", "hs.js");
function ensure(ok, msg) {
  if (!ok) throw Error(msg);
}
function put(file, data) {
  if (existsSync(file)) {
    ensure(
      !lstatSync(file).isSymbolicLink() &&
        readFileSync(file).equals(Buffer.from(data)),
      "Local file differs. Preserve your changes and inspect " + file,
    );
  } else writeFileSync(file, data, { flag: "wx", mode: 0o600 });
}
function invoke(cmd, args, cwd, win = false) {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: win });
  ensure(
    r.status === 0,
    "Command stopped. Review the HubSpot message above before continuing.",
  );
}
async function main() {
  const [action = "--check", account] = process.argv.slice(2);
  ensure(
    Number(process.versions.node.split(".")[0]) >= 22,
    "Use Node 22 or later.",
  );
  ensure(
    ["--check", "--setup", "--upload", "--info"].includes(action),
    "Choose --check, --setup, --upload or --info.",
  );
  if (action !== "--check")
    ensure(
      /^[1-9][0-9]{1,14}$/.test(account || ""),
      "Provide the numeric HubSpot account ID only.",
    );
  for (const p of [root, work, src, dir]) {
    if (existsSync(p))
      ensure(lstatSync(p).isDirectory(), "Unexpected link or file at " + p);
    else mkdirSync(p, { mode: 0o700 });
  }
  const local = fileURLToPath(new URL("./public/inboxiq.png", import.meta.url));
  const png = join(dir, "inboxiq.png");
  let logo;
  if (existsSync(png)) {
    ensure(!lstatSync(png).isSymbolicLink(), "Linked logo");
    logo = readFileSync(png);
  } else if (existsSync(local)) logo = readFileSync(local);
  else {
    const r = await fetch(base + "/inboxiq.png", {
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    ensure(r.ok, "Cannot load public logo.");
    logo = Buffer.from(await r.arrayBuffer());
  }
  ensure(
    createHash("sha256").update(logo).digest("hex") ===
      "8b769be271beab76938837e4e9ff7d8008f3a7dec30a75f2b719036ff25e85dd",
    "Logo differs from expected file. Stop.",
  );
  put(png, logo);
  put(join(work, "hsproject.json"), JSON.stringify(project, null, 2) + "\n");
  put(join(dir, "app-hsmeta.json"), JSON.stringify(app, null, 2) + "\n");
  ensure(
    readdirSync(src).length === 1 && readdirSync(dir).length === 2,
    "Unexpected source files. Stop before uploading.",
  );
  console.log(
    "InboxIQ Reporting | Marketplace OAuth | " +
      app.config.auth.requiredScopes.join(", ") +
      " | " +
      base +
      "/api/sync",
  );
  if (action === "--check") return;
  if (!existsSync(bin)) {
    put(
      join(root, "package.json"),
      JSON.stringify({ name: "inboxiq-hubspot-tools", private: true }) + "\n",
    );
    const win = process.platform === "win32";
    invoke(
      win ? "npm.cmd" : "npm",
      [
        "install",
        "--no-audit",
        "--no-fund",
        "--no-save",
        "--ignore-scripts",
        "@hubspot/cli@8.21.0",
      ],
      root,
      win,
    );
  }
  ensure(
    JSON.parse(readFileSync(join(cli, "package.json"), "utf8")).version ===
      "8.21.0",
    "Unexpected HubSpot CLI version.",
  );
  const run = (...args) =>
    invoke(process.execPath, [bin, ...args, "--account", account], work);
  if (action === "--info") return run("project", "info");
  if (action === "--setup") {
    console.log(
      "Authenticate only with the official HubSpot CLI. A personal access key belongs in its private prompt, never in chat or in Vercel.",
    );
    run("account", "auth", "--sensitive");
  }
  run("project", "validate");
  console.log(
    "Confirm only the InboxIQ Reporting project in HubSpot account " +
      account +
      ". No Marketplace listing is submitted.",
  );
  run("project", "upload");
  run("project", "open");
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
