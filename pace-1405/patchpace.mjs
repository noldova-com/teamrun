import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
const OUT = path.resolve("_build/h1326/rt.log");
mkdirSync(path.dirname(OUT), { recursive: true });
const root = "app/node_modules/@noldova/desktop.runtime";
const find = (dir, name) => { for (const t of readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, t.name); if (t.isDirectory() && t.name !== "node_modules") { const f = find(p, name); if (f) return f; } else if (t.name === name) return p; } return null; };
const host = find(root, "runtime-host.js"), method = find(root, "window-state-write-method.js");
console.log("PROBE", host, method);
if (!host) process.exit(1);
appendFileSync(host, `
;{
  const OUT = ${JSON.stringify(OUT)};
  const fs = process.getBuiltinModule("node:fs"), { Session } = process.getBuiltinModule("node:inspector"), { monitorEventLoopDelay } = process.getBuiltinModule("node:perf_hooks");
  const log = t => fs.appendFileSync(OUT, new Date().toISOString() + " rt " + process.pid + " " + t + "\\n");
  globalThis.probeLog = log;
  log("started " + process.argv.slice(1).join(" ").slice(-200));
  const s = new Session(); s.connect(); s.post("Profiler.enable"); s.post("Profiler.setSamplingInterval", { interval: 5000 }); s.post("Profiler.start");
  let tens = 0, last = performance.now(), held = 0, worst = 0, cpu = process.cpuUsage();
  setInterval(() => { const now = performance.now(), lag = now - last - 100; last = now; if (lag > 30) { held += lag; worst = Math.max(worst, lag); } if (lag > 500) log("lag " + Math.round(lag)); }, 100).unref();
  setInterval(() => s.post("Profiler.stop", (error, answer) => {
    s.post("Profiler.start");
    const used = process.cpuUsage(cpu); cpu = process.cpuUsage();
    {
      const { nodes, samples, timeDeltas } = answer.profile, byId = new Map(nodes.map(t => [t.id, t])), self = new Map();
      samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + timeDeltas[i] / 1000));
      const key = t => t.callFrame.functionName + " " + t.callFrame.url.split("/").slice(-2).join("/") + ":" + t.callFrame.lineNumber;
      const own = new Map(), all = new Map();
      const walk = (n, path) => { let sum = self.get(n.id) ?? 0; const k = key(n); own.set(k, (own.get(k) ?? 0) + sum); const isNew = !path.has(k); if (isNew) path.add(k); for (const c of n.children ?? []) sum += walk(byId.get(c), path); if (isNew) { path.delete(k); all.set(k, (all.get(k) ?? 0) + sum); } return sum; };
      walk(nodes[0], new Set());
      const top = m => [...m].sort((a, b) => b[1] - a[1]).slice(0, 14).map(t => Math.round(t[1]) + " " + t[0]).join(" | ");
      log("held " + Math.round(held) + " worst " + Math.round(worst) + " cpu " + Math.round((used.user + used.system) / 1000) + " rss " + Math.round(process.memoryUsage().rss / 1e6) + " heap " + Math.round(process.memoryUsage().heapUsed / 1e6));
      if (++tens % 12 === 0) { log("  all " + top(all)); log("  own " + top(own)); }
    }
    held = 0; worst = 0;
  }), 10_000).unref();
}
`);

import { writeFileSync } from "node:fs";
{ const file = find("app/node_modules/@noldova/teamrun.core", "request-dispatcher.js"); let t = readFileSync(file, "utf8"); const a = "const payload = await this.invoke(request.method, request.payload, signal);";
  if (t.split(a).length !== 2) { console.log("PROBE missing dispatch"); process.exit(1); }
  t = t.replace(a, () => 'const probeAt = performance.now(), probeDraft = request.method.startsWith("Draft"); if (probeDraft) globalThis.probeLog?.(`req ${request.method} arrived`); const payload = await this.invoke(request.method, request.payload, signal).finally(() => { const ms = Math.round(performance.now() - probeAt); if (probeDraft || ms > 1000) globalThis.probeLog?.(`req ${request.method} answered ${ms}`); });'); writeFileSync(file, t); }
{ const file = find("app/node_modules/@noldova/teamrun.core", "messages.service.js"); appendFileSync(file, `
{ const update = MessagesService.prototype.updateAsync;
  MessagesService.prototype.updateAsync = function (message, transaction) {
    if (transaction) return update.call(this, message, transaction);
    const probe = globalThis.probeSaves ??= { open: 0, most: 0, count: 0, wait: 0 }; const at = performance.now(); probe.open++; probe.most = Math.max(probe.most, probe.open);
    if (!globalThis.probeSaveTimer) globalThis.probeSaveTimer = setInterval(() => { globalThis.probeLog?.("saves in 10 s " + probe.count + ", most waiting " + probe.most + ", mean time " + Math.round(probe.wait / Math.max(1, probe.count))); probe.count = probe.wait = 0; probe.most = probe.open; }, 10000).unref();
    return update.call(this, message, transaction).finally(() => { probe.open--; probe.count++; probe.wait += performance.now() - at; });
  };
}
`); }
