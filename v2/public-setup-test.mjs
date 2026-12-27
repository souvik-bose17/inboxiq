import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
test("public Brevo setup is separate, resumable and never accepts terms", (t) => {
  const home = mkdtempSync(join(tmpdir(), "iq-public-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const cli = join(
    home,
    ".inboxiq-brevo-pilot",
    "node_modules",
    "@getbrevo",
    "cli",
  );
  mkdirSync(join(cli, "dist", "bin"), { recursive: true });
  writeFileSync(
    join(cli, "package.json"),
    JSON.stringify({ version: "2.6.2" }),
  );
  writeFileSync(
    join(cli, "dist", "bin", "index.js"),
    `
 const fs=require('node:fs'), p=require('node:path'), home=require('node:os').homedir();
 const args=process.argv.slice(2), file=p.join(home,'remote.json'), cmd=args[1];
 fs.appendFileSync(p.join(home,'calls'),args.join(' ')+'\\n');
 const remote=()=>JSON.parse(fs.readFileSync(file));
 if(cmd==='list')console.log(JSON.stringify(fs.existsSync(file)?[remote()]:[]));
 else if(cmd==='create'){
 const d='inboxiq-public';fs.mkdirSync(d);
 const a={app_id:'fixture',name:args[args.indexOf('--name')+1],client_id:'example',distribution_type:args[args.indexOf('--distribution')+1],redirect_uris:[args[args.indexOf('--redirect-uri')+1]],scopes:['contacts:write']};
 fs.writeFileSync(file,JSON.stringify(a));
 fs.writeFileSync(p.join(d,'app-config.json'),JSON.stringify({app_name:a.name,app_id:a.app_id,distribution_type:a.distribution_type,app_type:'oauth',auth:{redirect_uris:a.redirect_uris,scopes:a.scopes}}));
 }else if(cmd==='upload'){
 const cfg=JSON.parse(fs.readFileSync('app-config.json'));
 fs.writeFileSync(file,JSON.stringify({...remote(),scopes:cfg.auth.scopes}));
 }else if(!['submit','status'].includes(cmd))process.exit(1);
 `,
  );
  const call = (arg) =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./InboxIQ-Brevo-Public.mjs", import.meta.url)),
        arg,
      ],
      {
        env: { ...process.env, HOME: home, USERPROFILE: home },
        encoding: "utf8",
      },
    );
  const log = () => readFileSync(join(home, "calls"), "utf8");
  const file = join(home, "remote.json"),
    remote = () => JSON.parse(readFileSync(file));
  for (const arg of ["--prepare", "--prepare", "--status"]) {
    const r = call(arg);
    assert.equal(r.status, 0, r.stderr);
  }
  assert.equal(log().match(/app create/g).length, 1);
  assert.doesNotMatch(log(), /submit/);
  assert.deepEqual(remote().scopes, ["campaigns.email:read"]);
  assert.deepEqual(remote().redirect_uris, [
    "https://inboxiq-v2.vercel.app/api/sync",
  ]);
  assert.equal(call("--submit").status, 0);
  for (const bad of [
    { scopes: ["campaigns.email:read", "contacts:write"] },
    { redirect_uris: ["https://example.org"] },
    { distribution_type: "private" },
  ]) {
    const good = remote();
    writeFileSync(file, JSON.stringify({ ...good, ...bad }));
    assert.equal(call("--submit").status, 1);
    writeFileSync(file, JSON.stringify(good));
  }
  assert.equal(log().match(/app submit/g).length, 1);
  assert.doesNotMatch(log(), /--accept|--yes|--reveal/);
});
test("HubSpot local registration selects the intended account and rejects modified permissions", (t) => {
  const home = mkdtempSync(join(tmpdir(), "iq-hs-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const root = join(home, ".inboxiq-hubspot"),
    cli = join(root, "node_modules", "@hubspot", "cli");
  mkdirSync(join(cli, "bin"), { recursive: true });
  writeFileSync(
    join(cli, "package.json"),
    JSON.stringify({ version: "8.21.0" }),
  );
  writeFileSync(
    join(cli, "bin", "hs.js"),
    "require('node:fs').appendFileSync(require('node:path').join(require('node:os').homedir(),'calls'),process.argv.slice(2).join(' ')+'\\n')",
  );
  const call = (mode, id = "123456") =>
    spawnSync(
      process.execPath,
      [
        fileURLToPath(new URL("./InboxIQ-HubSpot.mjs", import.meta.url)),
        mode,
        id,
      ],
      {
        env: { ...process.env, HOME: home, USERPROFILE: home },
        encoding: "utf8",
      },
    );
  assert.equal(call("--setup", "-wrong").status, 1);
  const setup = call("--setup");
  assert.equal(setup.status, 0, setup.stderr);
  const logs = () =>
    readFileSync(join(home, "calls"), "utf8").trim().split("\n");
  assert.deepEqual(logs(), [
    "account auth --sensitive --account 123456",
    "project validate --account 123456",
    "project upload --account 123456",
    "project open --account 123456",
  ]);
  const config = join(root, "project", "src", "app", "app-hsmeta.json");
  const app = JSON.parse(readFileSync(config));
  assert.equal(app.config.distribution, "marketplace");
  assert.deepEqual(app.config.auth.requiredScopes, [
    "oauth",
    "crm.objects.contacts.read",
  ]);
  assert.deepEqual(app.config.auth.redirectUrls, [
    "https://inboxiq-v2.vercel.app/api/sync",
  ]);
  app.config.auth.requiredScopes.push("crm.objects.contacts.write");
  writeFileSync(config, JSON.stringify(app));
  assert.equal(call("--upload").status, 1);
  assert.equal(logs().length, 4);
});
