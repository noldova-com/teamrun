/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { open as openFile } from "node:fs/promises";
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

const serviceStacks = async index => {
  const tasks = await run(path.join(system, "tasklist.exe"), ["/svc", "/fo", "csv", "/nh"], 60_000);
  writeFileSync(path.join(out, `stall-${index}-tasks.txt`), `${tasks.took} ms ${tasks.failed ?? ""}\n${tasks.text}`);
  const asked = await run(wevtutil, ["qe", "Windows PowerShell", "/c:1", "/rd:true", "/f:text"], 60_000);
  log(`stall ${index}: the event log answered in ${asked.took} ms ${asked.failed ?? ""}`);
  for (const service of ["EventLog", "CryptSvc", "Winmgmt", "gpsvc", "StateRepository", "ClipSVC", "Appinfo", "ProfSvc", "RpcSs", "DcomLaunch"]) {
    const line = tasks.text.split(/\r?\n/u).find(t => new RegExp(`[",]${service}[",]`, "u").test(t));
    if (line !== undefined)
      await stacks(Number(line.split("\",\"")[1]), `stall-${index}-service-${service}`);
  }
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
    if (index > 12)
      return;
    void load(`in stall ${index}`);
    void stacks(child.pid, `stall-${index}-first`);
    if (index < 3)
      void serviceStacks(index);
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
const defender = await run(shell, ["-NoProfile", "-NonInteractive", "-Command",
  "Get-MpComputerStatus | Format-List AMRunningMode,AMServiceEnabled,AntivirusEnabled,RealTimeProtectionEnabled,AntivirusSignature*,AMEngineVersion,QuickScan*; Get-MpPreference | Format-List Disable*,ExclusionPath"]);
log(`Defender\n${defender.text} ${defender.failed ?? ""}`);
if (cdb !== null) {
  const healthy = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "Start-Sleep 400"], { windowsHide: true, stdio: "ignore" });
  await pause(3_000);
  await stacks(healthy.pid, "healthy");
  healthy.kill();
}

const sinceBoot = () => `${(os.uptime() / 60).toFixed(2)} min after boot`;
const setUp = [
  [wevtutil, ["sl", "Microsoft-Windows-TaskScheduler/Operational", "/e:true"]],
  [path.join(system, "auditpol.exe"), ["/set", "/subcategory:{0CCE922B-69AE-11D9-BED3-505054503030}", "/success:enable"]]
];
for (const [file, args] of setUp) {
  const set = await run(file, args);
  log(`${path.basename(file)} ${args[0]}: ${set.failed ?? "done"}`);
}
const writes = { C: [], D: [] };
let writing = true;
const write = async (disk, file) => {
  while (writing) {
    const from = Date.now();
    const slow = setTimeout(() => log(`WRITE to ${disk}: still not done after 2 s, ${sinceBoot()}`), 2_000);
    try {
      const handle = await openFile(file, "w");
      await handle.writeFile("probe");
      await handle.sync();
      await handle.close();
    }
    catch (error) { log(`write to ${disk}: ${error.message}`); }
    clearTimeout(slow);
    const took = Date.now() - from;
    writes[disk].push([from, took]);
    if (took > 1_000)
      log(`WRITE to ${disk}: took ${took} ms, ${sinceBoot()}`);
    await pause(500);
  }
};
void write("C", path.join(process.env.LOCALAPPDATA ?? "C:\\", "trace-probe.txt"));
void write("D", "D:\\trace-probe.txt");
let watching = true;
let lastEngine = null;
const engine = () => run(path.join(system, "tasklist.exe"), ["/fi", "imagename eq MsMpEng.exe", "/fo", "csv", "/nh"], 30_000).then(t => t.text.trim().split("\",\"")[1]);
const watch = async () => {
  const seen = new Set();
  while (watching) {
    const minutes = os.uptime() / 60;
    if (minutes > 10 && minutes < 14.5) {
      const shadows = await run(path.join(system, "vssadmin.exe"), ["list", "shadows"], 60_000);
      for (const id of shadows.text.match(/Shadow Copy ID: \{[^}]+\}/gu) ?? [])
        if (!seen.has(id)) {
          seen.add(id);
          log(`SHADOW ${id}, ${sinceBoot()}: ${shadows.text.slice(0, 1500).replaceAll(/\s+/gu, " ")}`);
        }
      if (shadows.took > 2_000)
        log(`vssadmin answered in ${shadows.took} ms, ${sinceBoot()}`);
      const found = await engine();
      if (found !== lastEngine)
        log(`Defender's engine is process ${found}, before ${lastEngine}, ${sinceBoot()}`);
      lastEngine = found;
      await load(sinceBoot());
    }
    await pause(5_000);
  }
};
void watch();

const test = spawn(process.execPath, ["scripts/test.ts", "--skip-test-details", "--skip-coverage-details", ...process.argv.slice(2)], { stdio: "inherit" });
let running = true;
const ended = new Promise(resolve => { test.on("close", code => { running = false; resolve(code); }); });
const times = [];
let number = 0;
while (running) {
  if (open < 5)
    void probe(++number).then(t => times.push(t));
  await Promise.race([pause(3_000), ended]);
}
log(`the tests ended with ${await ended}`);
for (let waited = 0; open > 0 && waited < 60; waited++)
  await pause(1_000);

watching = false;
const during = async (name, act) => {
  const started = Date.now();
  const taken = [];
  let acting = true;
  const acted = act().then(result => { acting = false; return result; });
  for (let more = 0; acting || more < 5; more += acting ? 0 : 1) {
    if (open < 5)
      void probe(++number).then(t => taken.push(t[2]));
    await pause(400);
    if (Date.now() - started > 240_000)
      break;
  }
  const result = await Promise.race([acted, pause(1_000)]);
  for (let waited = 0; open > 0 && waited < 120; waited++)
    await pause(1_000);
  const slowWrites = disk => Math.max(0, ...writes[disk].filter(t => t[0] >= started).map(t => t[1]));
  taken.sort((a, b) => a - b);
  log(`INDUCED ${name}: ${taken.length} PowerShells, median ${taken[taken.length >> 1]} ms, longest ${taken.at(-1)} ms; longest write C ${slowWrites("C")} ms, D ${slowWrites("D")} ms; it took ${result?.took} ms ${result?.failed ?? ""} ${(result?.text ?? "").slice(-300).replaceAll(/\s+/gu, " ")}`);
};
const mpCmdRun = "C:\\Program Files\\Windows Defender\\MpCmdRun.exe";
const vssadmin = path.join(system, "vssadmin.exe");
await during("nothing", () => pause(15_000).then(() => ({ took: 15_000, failed: null, text: "" })));
await during("shadow copy of C:", () => run(vssadmin, ["create", "shadow", "/for=C:"], 200_000));
const platform = () => run(shell, ["-NoProfile", "-NonInteractive", "-Command", "(Get-MpComputerStatus).AMProductVersion"], 120_000).then(t => t.text.trim());
for (const turn of [1, 2, 3])
  for (const way of ["-RevertPlatform", "-ResetPlatform"]) {
    const before = `${await platform()}, process ${await engine()}`;
    await during(`Defender platform ${way} ${turn}`, async () => {
      const result = await run(mpCmdRun, [way], 200_000);
      await pause(45_000);
      return result;
    });
    log(`platform before ${before}; after ${await platform()}, process ${await engine()}`);
  }
writing = false;

const ready = times.map(t => t[1] ?? t[2]).sort((a, b) => a - b);
log(`${times.length} probes: median ${ready[ready.length >> 1]} ms, 95% ${ready[Math.floor(ready.length * 0.95)]} ms, longest ${ready.at(-1)} ms, ${stalls} over 5 s`);
const since = Math.round((Date.now() - started) / 1000 + os.uptime()) * 1000;
for (const name of ["Microsoft-Windows-Windows Defender/Operational", "Microsoft-Windows-WMI-Activity/Operational", "System", "Application", "Windows PowerShell", "Microsoft-Windows-WindowsUpdateClient/Operational",
  "Microsoft-Windows-TaskScheduler/Operational"]) {
  const events = await run(wevtutil, ["qe", name, `/q:*[System[TimeCreated[timediff(@SystemTime) <= ${since}]]]`, "/f:text", "/c:4000"], 120_000);
  writeFileSync(path.join(out, `events-${name.replaceAll(/[^A-Za-z]/gu, "-")}.txt`), events.text);
  const found = events.text.split(/(?=^Event\[)/mu).filter(t => t.startsWith("Event["));
  log(`${found.length} events in ${name} ${events.failed ?? ""}`);
  if (name.includes("Defender"))
    for (const event of found)
      log(`  ${/Date: (.+)/u.exec(event)?.[1]?.trim()} ${/Event ID: (.+)/u.exec(event)?.[1]?.trim()} ${/Description:\s*(.+)/u.exec(event)?.[1]?.trim()}`);
}
const at = minutes => new Date(Date.now() - os.uptime() * 1000 + minutes * 60_000).toISOString();
const created = await run(wevtutil, ["qe", "Security", `/q:*[System[(EventID=4688) and TimeCreated[@SystemTime>='${at(9)}' and @SystemTime<='${at(13)}']]]`, "/f:text"], 120_000);
const programs = created.text.split(/(?=^Event\[)/mu).filter(t => t.startsWith("Event["))
  .map(t => `${/Date: (\S+)/u.exec(t)?.[1]} ${/New Process Name:\s*(.+)/u.exec(t)?.[1]?.trim()} < ${/Creator Process Name:\s*(.+)/u.exec(t)?.[1]?.trim()}`)
  .filter(t => !/node\.exe|git\.exe|conhost|cdb\.exe|typeperf/iu.test(t));
writeFileSync(path.join(out, "programs.txt"), programs.join("\n"));
log(`${programs.length} programs started ${created.failed ?? ""}`);
process.exit(0);
