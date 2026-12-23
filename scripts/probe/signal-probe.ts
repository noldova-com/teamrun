/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import childProcess, { ChildProcess } from "node:child_process";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";

const LOG = "/tmp/noldova-signal-probe.log";
const BASELINE = "/tmp/noldova-signal-probe.baseline";
const TOOL = /(?:^|[\s/;&|("'])(?:kill|pkill|killall|ps)(?:\s|$)/u;
const send = process.kill.bind(process);
const endChild = ChildProcess.prototype.kill;
const startChild: Function = Reflect.get(ChildProcess.prototype, "spawn");
const startSync = childProcess.spawnSync;
const entry = path.basename(String(process.argv[1]));
const earlier = new Set(existsSync(BASELINE) ? readFileSync(BASELINE, "utf8").split("\n").map(t => t.trim().replace(/\s+/gu, " ")) : []);

function write(text: string): void {
  appendFileSync(LOG, `${new Date().toISOString().slice(11, 23)} ${process.pid} ${text}\n`);
}

function callers(): string {
  return String(new Error().stack).split("\n").slice(3, 9).map(t => t.trim().replace(/\(?(?:file:\/\/)?\/\S*\/(src|node_modules|_build)\//u, "$1/")).join(" < ");
}

function rows(): ReadonlyMap<number, { parent: number; group: number; start: string; command: string }> {
  const text = startSync("ps", ["-axww", "-o", "pid=,ppid=,pgid=,lstart=,command="], { encoding: "utf8", maxBuffer: 50_000_000 }).stdout;
  return new Map(text.split("\n").map(t => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$/u.exec(t)).filter(t => t !== null)
    .map(t => [Number(t[1]), { parent: Number(t[2]), group: Number(t[3]), start: String(t[4]).replace(/\s+/gu, " "), command: String(t[5]) }]));
}

function check(kind: string, id: number, signal: unknown): void {
  const all = rows();
  const own = new Set<number>();
  for (let at: number | undefined = process.pid; at !== undefined && at > 0 && !own.has(at); at = all.get(at)?.parent)
    own.add(at);
  const targets = id < -1 ? [...all].filter(([, t]) => t.group === -id) : [...all].filter(([t]) => t === id);
  const reasons = [
    ...!Number.isSafeInteger(id) || Math.abs(id) <= 1 ? ["no program's id"] : [],
    ...targets.flatMap(([t, u]) => [
      ...own.has(t) ? [`${t} is the test process or its ancestor`] : [],
      ...earlier.has(`${t} ${u.start}`) ? [`${t} ran before the tests`] : [],
      ...t !== process.pid && u.command.includes(entry) ? [`${t} is another test process`] : []
    ])
  ];
  const shown = targets.map(([t, u]) => `${t} group ${u.group} parent ${u.parent} ${u.command.slice(0, 90)}`).join("; ");
  write(`${reasons.length > 0 ? "REFUSED" : "SIGNAL"} ${kind} ${id} ${String(signal)} own group ${String(all.get(process.pid)?.group)} [${shown}] ${reasons.join(", ")} ${callers()}`);
  if (reasons.length > 0)
    throw new RangeError(`The probe refused ${kind}(${id}, ${String(signal)}): ${reasons.join(", ")}.`);
}

function noteTool(file: unknown, args: unknown): void {
  const line = [String(file), ...Array.isArray(args) ? args.map(String) : []].join(" ");
  if (TOOL.test(line))
    write(`TOOL ${line.replaceAll("\n", " ").slice(0, 200)}`);
}

process.kill = (id, signal) => {
  if (signal !== 0 || !Number.isSafeInteger(id) || id === 0)
    check("process.kill", id, signal);
  return send(id, signal);
};
ChildProcess.prototype.kill = function (signal) {
  if (this.pid !== undefined && this.exitCode === null && this.signalCode === null && signal !== 0)
    check("ChildProcess.kill", this.pid, signal);
  return endChild.call(this, signal);
};
Reflect.set(ChildProcess.prototype, "spawn", function (this: ChildProcess, options: { file: unknown; args: unknown }) {
  noteTool(options.file, options.args);
  return startChild.call(this, options);
});
for (const name of ["spawnSync", "execFileSync", "execSync"]) {
  const start = Reflect.get(childProcess, name);
  Reflect.set(childProcess, name, (...given: unknown[]) => {
    noteTool(given[0], given[1]);
    return Reflect.apply(start, childProcess, given);
  });
}
syncBuiltinESMExports();

export function noteStart(test: string): void {
  write(`START ${test}`);
}
