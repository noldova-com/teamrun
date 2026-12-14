/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const started = Date.now();
const out = path.join(process.cwd(), "_build", "flake-proof", "trace");
mkdirSync(out, { recursive: true });
const log = text => console.log(`TRACE ${new Date().toISOString()} ${text}`);
const run = (file, args, timeout = 60_000) => new Promise(resolve => {
  const from = Date.now();
  execFile(file, args, { timeout, maxBuffer: 256 << 20, windowsHide: true }, (error, stdout, stderr) =>
    resolve({ text: `${stdout}${stderr}`, failed: error === null ? null : String(error.message).slice(0, 300), took: Date.now() - from }));
});
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const system = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32");
const shell = path.join(system, "WindowsPowerShell", "v1.0", "powershell.exe");
const wevtutil = path.join(system, "wevtutil.exe");
const debuggers = ["C:\\Program Files (x86)\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe", "C:\\Program Files\\Windows Kits\\10\\Debuggers\\x64\\cdb.exe"];
const cdb = debuggers.find(t => existsSync(t)) ?? null;
const symbols = "srv*D:\\sym*https://msdl.microsoft.com/download/symbols";

const stacks = async (pid, name) => {
  if (cdb === null)
    return;
  const result = await run(cdb, ["-pv", "-p", String(pid), "-y", symbols, "-c", "!runaway 7;~*kcn 40;.loadby sos clr;~*e !clrstack;q"], 240_000);
  writeFileSync(path.join(out, `${name}.txt`), result.text);
  log(`stacks of ${pid} in ${result.took} ms as ${name}.txt ${result.failed ?? ""}`);
};

let stalls = 0;
let open = 0;
const load = async when => {
  const result = await run(path.join(system, "typeperf.exe"), ["\\Process(*)\\% Processor Time", "\\Processor(_Total)\\% Processor Time", "\\System\\Processor Queue Length",
    "\\PhysicalDisk(*)\\Avg. Disk Queue Length", "\\Memory\\Available MBytes", "-sc", "1", "-si", "1"], 30_000);
  const lines = result.text.split(/\r?\n/u).filter(t => t.startsWith("\""));
  const names = (lines[0] ?? "").slice(1, -1).split("\",\"");
  const values = (lines[1] ?? "").slice(1, -1).split("\",\"").map(Number);
  const busy = names.map((t, index) => [t.replace(/^\\\\[^\\]+\\/u, ""), values[index] ?? 0]).slice(1)
    .filter(([name, value]) => value > 3 && !/Idle|Process\(_Total\)/u.test(name) || /Queue|Available|Processor\(/u.test(name));
  log(`load ${when}: ${busy.map(([name, value]) => `${name.replace("\\% Processor Time", "")} ${value.toFixed(0)}`).join(", ")} ${result.failed ?? ""}`);
};

const probe = number => new Promise(resolve => {
  const from = Date.now();
  open++;
  const child = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "[Console]::Out.WriteLine('ready')"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let ready = null;
  child.stdout.on("data", () => { ready ??= Date.now() - from; });
  const slow = setTimeout(() => {
    const index = ++stalls;
    log(`STALL ${index}: probe ${number}, process ${child.pid}, started ${new Date(from).toISOString()}, not ready after ${Date.now() - from} ms, ${open} probes open, uptime ${os.uptime().toFixed(0)} s`);
    if (index > 6)
      return;
    void load(`in stall ${index}`);
    void stacks(child.pid, `stall-${index}-first`);
    void run(path.join(system, "tasklist.exe"), ["/svc"], 60_000).then(t => writeFileSync(path.join(out, `stall-${index}-tasks.txt`), `${t.took} ms ${t.failed ?? ""}\n${t.text}`));
    setTimeout(() => { if (child.exitCode === null) void stacks(child.pid, `stall-${index}-later`); }, 20_000).unref();
  }, 5_000);
  child.on("error", error => { log(`probe ${number} failed: ${error.message}`); });
  child.on("close", code => {
    clearTimeout(slow);
    open--;
    const took = Date.now() - from;
    if (took > 5_000 || number % 20 === 1)
      log(`probe ${number} ready after ${ready} ms, ended after ${took} ms with ${code}`);
    resolve([from, ready, took]);
  });
});

log(`boot ${new Date(Date.now() - os.uptime() * 1000).toISOString()}, ${os.cpus().length} processors, cdb ${cdb}`);
log(`auditing ${JSON.stringify(await run(path.join(system, "auditpol.exe"), ["/set", "/subcategory:{0CCE922B-69AE-11D9-BED3-505054503030}", "/success:enable"]))}`);
const commandLine = await run(path.join(system, "reg.exe"), ["add", "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit", "/v",
  "ProcessCreationIncludeCmdLine_Enabled", "/t", "REG_DWORD", "/d", "1", "/f"]);
log(`command lines ${JSON.stringify(commandLine)}`);
await run(path.join(system, "auditpol.exe"), ["/set", "/subcategory:{0CCE922C-69AE-11D9-BED3-505054503030}", "/success:enable"]);
await run(wevtutil, ["sl", "Security", "/ms:536870912"]);
const defender = await run(shell, ["-NoProfile", "-NonInteractive", "-Command",
  "Get-MpComputerStatus | Format-List AMRunningMode,AMServiceEnabled,AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignature*,AMEngineVersion,QuickScan*; Get-MpPreference | Format-List Disable*,ExclusionPath"]);
log(`Defender\n${defender.text} ${defender.failed ?? ""}`);
if (cdb !== null) {
  const healthy = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "Start-Sleep 400"], { windowsHide: true, stdio: "ignore" });
  await pause(3_000);
  await stacks(healthy.pid, "healthy");
  healthy.kill();
}

const test = spawn(process.execPath, ["scripts/test.ts", "--skip-test-details", "--skip-coverage-details"], { stdio: "inherit" });
let running = true;
const ended = new Promise(resolve => { test.on("close", code => { running = false; resolve(code); }); });
const times = [];
let number = 0;
let beat = 0;
while (running) {
  if (open < 5)
    void probe(++number).then(t => times.push(t));
  if (beat++ % 10 === 0)
    void load("now");
  await Promise.race([pause(3_000), ended]);
}
log(`the tests ended with ${await ended}`);
for (let waited = 0; open > 0 && waited < 60; waited++)
  await pause(1_000);

const ready = times.map(t => t[1] ?? t[2]).sort((a, b) => a - b);
log(`${times.length} probes: median ${ready[ready.length >> 1]} ms, 95% ${ready[Math.floor(ready.length * 0.95)]} ms, longest ${ready.at(-1)} ms, ${stalls} over 5 s`);
const since = Math.round((Date.now() - started) / 1000 + os.uptime()) * 1000;
for (const name of ["Microsoft-Windows-Windows Defender/Operational", "Microsoft-Windows-WMI-Activity/Operational", "System", "Application", "Microsoft-Windows-WindowsUpdateClient/Operational",
  "Microsoft-Windows-TaskScheduler/Operational"]) {
  const events = await run(wevtutil, ["qe", name, `/q:*[System[TimeCreated[timediff(@SystemTime) <= ${since}]]]`, "/f:text", "/c:4000"], 120_000);
  writeFileSync(path.join(out, `events-${name.replaceAll(/[^A-Za-z]/gu, "-")}.txt`), events.text);
  const found = events.text.split(/(?=^Event\[)/mu).filter(t => t.startsWith("Event["));
  log(`${found.length} events in ${name} ${events.failed ?? ""}`);
  if (name.includes("Defender"))
    for (const event of found)
      log(`  ${/Date: (.+)/u.exec(event)?.[1]?.trim()} ${/Event ID: (.+)/u.exec(event)?.[1]?.trim()} ${/Description:\s*(.+)/u.exec(event)?.[1]?.trim()}`);
}
const audit = await run(wevtutil, ["qe", "Security", `/q:*[System[(EventID=4688 or EventID=4689) and TimeCreated[timediff(@SystemTime) <= ${since}]]]`, "/f:xml"], 300_000);
const field = (event, name) => new RegExp(`Name=['"]${name}['"]>([^<]*)<`, "u").exec(event)?.[1] ?? "";
const alive = new Map();
let most = 0;
const rows = [];
for (const event of audit.text.split("<Event ").slice(1)) {
  const at = Date.parse(/SystemTime=['"]([^'"]+)/u.exec(event)?.[1] ?? "");
  const isStart = /<EventID[^>]*>4688</u.test(event);
  const name = path.win32.basename(field(event, isStart ? "NewProcessName" : "ProcessName")).toLowerCase();
  const id = Number(field(event, isStart ? "NewProcessId" : "ProcessId"));
  if (isStart) {
    alive.set(id, { at, name, parent: path.win32.basename(field(event, "ParentProcessName")), command: field(event, "CommandLine").slice(0, 160) });
    most = Math.max(most, [...alive.values()].filter(t => t.name === "powershell.exe").length);
  }
  else {
    const row = alive.get(id);
    alive.delete(id);
    if (row !== undefined)
      rows.push({ ...row, id, took: at - row.at });
  }
}
rows.sort((a, b) => a.at - b.at);
writeFileSync(path.join(out, "processes.txt"), rows.map(t => `${new Date(t.at).toISOString()} ${t.took} ms ${t.name} ${t.id} from ${t.parent} ${t.command}`).join("\n"));
const shells = rows.filter(t => t.name === "powershell.exe");
log(`${rows.length} processes ran, ${shells.length} of them powershell.exe, at most ${most} at once ${audit.failed ?? ""}`);
