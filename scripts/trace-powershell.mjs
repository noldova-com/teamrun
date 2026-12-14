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
  const late = setTimeout(() => resolve({ text: "", failed: `${path.basename(file)} never ended`, took: Date.now() - from }), timeout + 15_000);
  execFile(file, args, { timeout, maxBuffer: 256 << 20, windowsHide: true }, (error, stdout, stderr) => {
    clearTimeout(late);
    resolve({ text: `${stdout}${stderr}`, failed: error === null ? null : String(error.message).slice(0, 300), took: Date.now() - from });
  });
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
const services = new Map();
const nameService = async pid => {
  const known = services.get(pid);
  if (known !== undefined)
    return known;
  const tasks = await run(path.join(system, "tasklist.exe"), ["/svc", "/fi", `pid eq ${pid}`, "/fo", "csv", "/nh"], 30_000);
  const name = tasks.text.trim().split("\",\"")[2]?.replaceAll("\"", "") ?? "unknown";
  services.set(pid, name);
  return name;
};
const inspected = new Map();
const inspect = async (pid, name) => {
  const times = inspected.get(pid) ?? 0;
  if (times > 1)
    return;
  inspected.set(pid, times + 1);
  await stacks(pid, `busy-${name.replaceAll(/[^A-Za-z]/gu, "-")}-${pid}-${times + 1}`);
};
const load = async when => {
  const result = await run(path.join(system, "typeperf.exe"), ["\\Process(*)\\% Processor Time", "\\Process(*)\\ID Process", "\\Processor(_Total)\\% Processor Time", "\\System\\Processor Queue Length",
    "\\PhysicalDisk(*)\\Avg. Disk Queue Length", "\\Memory\\Available MBytes", "-sc", "1", "-si", "1"], 30_000);
  const lines = result.text.split(/\r?\n/u).filter(t => t.startsWith("\""));
  const names = (lines[0] ?? "").slice(1, -1).split("\",\"");
  const values = (lines[1] ?? "").slice(1, -1).split("\",\"").map(Number);
  const counters = names.map(t => t.replace(/^\\\\[^\\]+\\/u, ""));
  for (const [index, counter] of counters.entries()) {
    if (!/^Process\(svchost.*% Processor Time$/u.test(counter) || !(values[index] > 40))
      continue;
    const pid = values[counters.indexOf(counter.replace("% Processor Time", "ID Process"))];
    const name = await nameService(pid);
    log(`BUSY ${when}: ${name}, process ${pid}, ${values[index].toFixed(0)}%`);
    void inspect(pid, name);
  }
  const busy = names.map((t, index) => [t.replace(/^\\\\[^\\]+\\/u, ""), values[index] ?? 0]).slice(1)
    .filter(([name]) => !name.endsWith("ID Process"))
    .filter(([name, value]) => value > 3 && !/Idle|Process\(_Total\)/u.test(name) || /Queue|Available|Processor\(/u.test(name));
  log(`load ${when}: ${busy.map(([name, value]) => `${name.replace("\\% Processor Time", "")} ${value.toFixed(0)}`).join(", ")} ${result.failed ?? ""}`);
};

const probe = number => new Promise(resolve => {
  const from = Date.now();
  const during = phase;
  open++;
  const child = spawn(shell, ["-NoProfile", "-NonInteractive", "-Command", "[Console]::Out.WriteLine('ready')"], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let ready = null;
  child.stdout.on("data", () => { ready ??= Date.now() - from; });
  const slow = setTimeout(() => {
    const index = ++stalls;
    console.log(`::warning title=STALL ${index}::${new Date(from).toISOString()}, ${sinceBoot()}, ${open} probes open`);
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
    record("PowerShells", during, ready ?? took);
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
let phase = "nothing";
const phases = new Map();
const vssadmin = path.join(system, "vssadmin.exe");
const walker = spawn(shell, ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", path.join(process.cwd(), "scripts", "walk-volume.ps1")], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
let walking = false;
let walkerReady = false;
walker.stderr.on("data", data => log(`walker: ${String(data).trim().slice(0, 400)}`));
walker.stdin.on("error", () => {});
walker.stdout.on("data", data => {
  for (const line of String(data).split(/\r?\n/u).filter(Boolean))
    log(`walk: ${line}`);
  walkerReady = true;
  if (walking)
    walker.stdin.write("walk\n");
});
const record = (kind, name, took) => {
  const key = `${name}: ${kind}`;
  phases.set(key, [...phases.get(key) ?? [], took]);
};
const writes = { C: [], D: [] };
let writing = true;
const write = async (disk, file) => {
  while (writing) {
    const from = Date.now();
    const during = phase;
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
    record(`writes to ${disk}`, during, took);
    if (took > 1_000)
      log(`WRITE to ${disk}: took ${took} ms, ${sinceBoot()}`);
    await pause(500);
  }
};
void write("C", path.join(process.env.LOCALAPPDATA ?? "C:\\", "trace-probe.txt"));
void write("D", "D:\\trace-probe.txt");
let watching = true;
const induce = async () => {
  while (!walkerReady && watching)
    await pause(1_000);
  while (watching)
    for (const next of ["nothing", "walk", "shadow", "walk and shadow"]) {
      if (!watching)
        return;
      phase = next;
      log(`PHASE ${next}, ${sinceBoot()}`);
      const walks = next.startsWith("walk");
      if (walks && !walking)
        walker.stdin.write("walk\n");
      walking = walks;
      const end = Date.now() + 40_000;
      if (next.endsWith("shadow")) {
        await pause(3_000);
        const made = await run(vssadmin, ["create", "shadow", "/for=C:"], 200_000);
        log(`shadow made in ${made.took} ms while ${next} ${made.failed ?? ""}`);
      }
      await pause(Math.max(0, end - Date.now()));
    }
};
void induce();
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
const ended = new Promise(resolve => {
  test.on("close", code => { running = false; resolve(code); });
  setTimeout(() => {
    running = false;
    resolve("the trace's own limit");
    void run(path.join(system, "taskkill.exe"), ["/t", "/f", "/pid", String(test.pid)], 30_000);
  }, Math.max(5 * 60_000, (20 * 60 - os.uptime()) * 1000));
});
const times = [];
let number = 0;
while (running) {
  if (open < 5)
    void probe(++number).then(t => times.push(t));
  const minutes = os.uptime() / 60;
  await Promise.race([pause(minutes > 10 && minutes < 14 ? 1_000 : 3_000), ended]);
}
log(`the tests ended with ${await ended}, ${sinceBoot()}`);
for (let waited = 0; open > 0 && waited < 60; waited++)
  await pause(1_000);

watching = false;
writing = false;
walking = false;
walker.kill();
for (const [key, all] of [...phases].sort((a, b) => a[0].localeCompare(b[0]))) {
  const sorted = all.sort((a, b) => a - b);
  log(`PHASES ${key}: ${sorted.length}, median ${sorted[sorted.length >> 1]} ms, 95% ${sorted[Math.floor(sorted.length * 0.95)]} ms, longest ${sorted.at(-1)} ms`);
}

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
