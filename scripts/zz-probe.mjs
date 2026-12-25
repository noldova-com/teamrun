// Probe for teamrun#2437, never merged: how long a tiny Electron app takes to start on a hosted Mac, before, during and after a macOS malware rules update.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
const mode = process.argv[2] ?? "idle";
const electron = createRequire(path.resolve("app/package.json"))("electron");
const dir = mkdtempSync(path.join(tmpdir(), "probe-"));
writeFileSync(path.join(dir, "package.json"), '{"name":"probe","main":"main.js"}');
writeFileSync(path.join(dir, "main.js"), 'const {app,BrowserWindow}=require("electron");console.log("main");app.whenReady().then(async()=>{console.log("ready");const w=new BrowserWindow({width:300,height:200});await w.loadURL("data:text/html,hi");console.log("window");app.exit(0)});');
const run = (c, a, t = 60_000) => { const r = spawnSync(c, a, { encoding: "utf8", timeout: t, maxBuffer: 1 << 28 }); return (r.stdout ?? "") + (r.stderr ?? "") + (r.error ? ` ${r.error.message}` : ""); };
const now = () => new Date().toISOString().slice(11, 23);
const say = t => console.log(`${now()} ${t}`);
const services = () => run("ps", ["-A", "-o", "pid=,etime=,time=,pcpu=,ucomm="]).split("\n").filter(t => /xprotect|syspolicyd|trustd|cachedelete|mds_stores|softwareupdate|mobileasset/i.test(t)).map(t => t.trim().replace(/\s+/g, " ")).join(" | ");
const start = () => new Promise(done => {
  const from = Date.now(); const marks = [];
  const child = spawn(electron, [dir, `--user-data-dir=${path.join(dir, "data")}`, "--use-mock-keychain"], { stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", d => { for (const w of String(d).trim().split("\n")) marks.push(`${w} ${Date.now() - from}`); });
  const hung = setTimeout(() => {
    say(`HUNG 20 s, marks: ${marks.join(", ")}`);
    say(run("ps", ["-o", "pid,stat,etime,time,wchan,command", "-p", String(child.pid)]).slice(0, 600));
    say(run("sudo", ["sample", String(child.pid), "2", "-mayDie"], 60_000).slice(0, 9000));
    for (const n of ["syspolicyd", "XprotectService", "trustd"]) say(`sample ${n}\n` + run("sudo", ["sample", n, "1", "-mayDie"], 60_000).slice(0, 5000));
  }, 20_000);
  const end = setTimeout(() => child.kill("SIGKILL"), 90_000);
  child.on("exit", (c, s) => { clearTimeout(hung); clearTimeout(end); done(`${Date.now() - from} ms exit ${c ?? s} (${marks.join(", ")})`); });
});
const from = new Date(Date.now() - 1000 * 60 * 25);
say(`mode ${mode}`);
say(run("sysctl", ["kern.boottime"]).trim());
for (const a of [["version"], ["status"], ["check"]]) say(`xprotect ${a}: ${run("sudo", ["xprotect", ...a]).trim()}`);
say(`settings: ${run("defaults", ["read", "/Library/Preferences/com.apple.SoftwareUpdate"]).replace(/\s+/g, " ").slice(0, 1200)}`);
say(services());
const until = Date.now() + 14 * 60_000; let i = 0; let updated = mode !== "update";
while (Date.now() < until) {
  if (!updated && Date.now() > until - 11 * 60_000) {
    updated = true;
    say("the forced update starts");
    const u = spawn("sudo", ["xprotect", "update"], { stdio: ["ignore", "pipe", "pipe"] });
    const f = Date.now(); u.stdout.on("data", d => say(`update: ${String(d).trim()}`)); u.stderr.on("data", d => say(`update err: ${String(d).trim()}`));
    u.on("exit", c => say(`the forced update ended with ${c} after ${Date.now() - f} ms`));
  }
  const r = await start(); i++;
  say(`start ${i}: ${r}${i % 12 === 0 ? "\n   " + services() : ""}`);
  await new Promise(t => setTimeout(t, 3000));
}
say(`xprotect version at the end: ${run("sudo", ["xprotect", "version"]).trim()}`);
const local = t => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")} ${t.toTimeString().slice(0, 8)}`;
const log = run("sudo", ["log", "show", "--style", "compact", "--start", local(from), "--predicate",
  'process == "XProtectUpdateService" OR process == "XprotectService" OR process == "xprotect" OR (process == "syspolicyd" AND (eventMessage CONTAINS[c] "xprotect" OR eventMessage CONTAINS[c] "electron" OR eventMessage CONTAINS[c] "timeout" OR eventMessage CONTAINS[c] "error"))'], 240_000).split("\n");
say(`log lines ${log.length}`);
console.log(log.length > 260 ? [...log.slice(0, 130), "...", ...log.slice(-130)].map(t => t.slice(0, 300)).join("\n") : log.map(t => t.slice(0, 300)).join("\n"));
