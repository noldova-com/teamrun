/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const out = path.join(process.cwd(), "_build", "flake-proof", "trace");
mkdirSync(out, { recursive: true });
const log = text => console.log(`TRACE ${new Date().toISOString()} ${text}`);
const run = (file, args, timeout) => new Promise(resolve => {
  const from = Date.now();
  execFile(file, args, { timeout, maxBuffer: 64 << 20, windowsHide: true }, (error, stdout, stderr) =>
    resolve({ text: `${stdout}${stderr}`, failed: error === null ? null : String(error.message).slice(0, 100), took: Date.now() - from }));
});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const system = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const shell = path.join(system, "WindowsPowerShell", "v1.0", "powershell.exe");
const cdb = "C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe";
const symbols = "srv*D:\\sym*https://msdl.microsoft.com/download/symbols";
const holdTime = 8_000;

const programs = [
  ["powershell", shell, ["-NoProfile", "-NonInteractive", "-Command", "[Console]::Out.WriteLine('ready')"]],
  ["cmd", path.join(system, "cmd.exe"), ["/d", "/c", "echo ready"]],
  ["node", process.execPath, ["-p", "1"]],
  ["pwsh", "C:\\Program Files\\PowerShell\\7\\pwsh.exe", ["-NoProfile", "-NonInteractive", "-Command", "'ready'"]],
  ["csc", "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe", ["/help"]]
];
const timeAll = () => Promise.all(programs.map(async ([name, file, args]) => [name, await run(file, args, 60_000)]));
const asText = times => times.map(([name, t]) => `${name} ${t.took}${t.failed === null ? "" : ` (${t.failed.slice(0, 40)})`}`).join(", ");

const stacksOf = async (pid, name) => {
  const result = await run(cdb, ["-pv", "-p", String(pid), "-y", symbols, "-c", "~*kcn 40;.loadby sos clr;~0e !clrstack;q"], 120_000);
  writeFileSync(path.join(out, `${name}.txt`), result.text);
};

log(`warm up: ${asText(await timeAll())}`);
log(`warm up: ${asText(await timeAll())}`);
const warm = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "Start-Sleep 400"], { windowsHide: true, stdio: "ignore" });
await pause(2_000);
await stacksOf(warm.pid, "healthy");
warm.kill();

const tasks = await run(path.join(system, "tasklist.exe"), ["/svc", "/fo", "csv", "/nh"], 60_000);
writeFileSync(path.join(out, "tasks.txt"), tasks.text);
const skipped = /^(?:System|Secure System|Registry|smss|csrss|wininit|winlogon|node|Runner|provjobd|cmd|tasklist|conhost|bash|npm|powershell|pwsh|Memory|LogonUI|hosted)/iu;
const kept = /RpcSs|RpcEptMapper|DcomLaunch|BrokerInfrastructure|SystemEventsBroker|LSM|Dhcp|Dnscache|BFE|mpssvc|nsi|NlaSvc|netprofm|KeyIso|SamSs|WindowsAzure|Rdagent|services\.exe|lsass|LanmanWorkstation|hns|vmcompute|Power|PlugPlay/iu;
const until = Date.now() + 25 * 60_000;
const rows = tasks.text.split(/\r?\n/u).map(t => t.split("\",\"").map(part => part.replaceAll("\"", "").trim())).filter(t => t.length === 3 && Number(t[1]) > 4 && !skipped.test(t[0]) && !kept.test(`${t[0]} ${t[2]}`));
log(`${rows.length} processes to hold`);

for (const [name, pid, services] of rows) {
  if (Date.now() > until) {
    log("out of time");
    break;
  }
  const label = `${name} ${pid} ${services}`;
  const holder = spawn(cdb, ["-pv", "-p", pid, "-c", `.echo HELDNOW;.sleep 0n${holdTime};q`], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let text = "";
  const held = new Promise(resolve => {
    holder.stdout.on("data", chunk => { text += chunk; if (/^HELDNOW/mu.test(text)) resolve(true); });
    holder.on("close", () => resolve(false));
    holder.on("error", () => resolve(false));
  });
  const closed = new Promise(resolve => holder.on("close", resolve));
  if (!await Promise.race([held, pause(30_000).then(() => false)])) {
    log(`not held: ${label}: ${/(?:error|denied|Unable)[^\r\n]*/iu.exec(text)?.[0] ?? ""}`);
    await Promise.race([closed, pause(15_000)]);
    continue;
  }
  const from = Date.now();
  let shellEnded = false;
  const extra = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "[Console]::Out.WriteLine('ready')"], { windowsHide: true, stdio: "ignore" });
  extra.on("close", () => { shellEnded = true; });
  const times = timeAll();
  await pause(4_000);
  if (!shellEnded)
    await stacksOf(extra.pid, `held-${pid}`);
  const done = await times;
  const worst = Math.max(...done.map(t => t[1].took));
  log(`${worst > 3_000 ? "SLOW" : "fine"} while held: ${label}: ${asText(done)}, all after ${Date.now() - from} ms`);
  await Promise.race([closed, pause(15_000)]);
}
log(`at the end: ${asText(await timeAll())}`);
process.exit(0);
