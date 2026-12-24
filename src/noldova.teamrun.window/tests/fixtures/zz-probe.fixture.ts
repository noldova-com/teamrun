// @ts-nocheck
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";
import { HistoryView } from "./history-view.fixture";

export class ZzProbe {
  static names = ["LayoutCount", "RecalcStyleCount", "LayoutDuration", "RecalcStyleDuration", "ScriptDuration", "TaskDuration", "Nodes"];
  static async metrics() {
    const { metrics } = await cdp().send("Performance.getMetrics");
    return new Map(metrics.map(t => [t.name, t.value]));
  }
  static async start(label) {
    await cdp().send("Performance.enable");
    const probe = new ZzProbe();
    probe.label = label;
    probe.lines = [];
    probe.last = await ZzProbe.metrics();
    probe.frames = [HistoryView.frames, HistoryView.frameTime, HistoryView.stableTime];
    probe.at = performance.now();
    return probe;
  }
  async phase(name) {
    const spent = performance.now() - this.at;
    const now = await ZzProbe.metrics();
    const d = n => now.get(n) - this.last.get(n);
    this.lines.push(`${name}=${spent.toFixed(0)}ms(layout ${d("LayoutCount")}x${(d("LayoutDuration") * 1000).toFixed(0)}ms style ${d("RecalcStyleCount")}x${(d("RecalcStyleDuration") * 1000).toFixed(0)}ms script ${(d("ScriptDuration") * 1000).toFixed(0)}ms nodes ${now.get("Nodes")}) {frames ${HistoryView.frames - this.frames[0]}x${(HistoryView.frameTime - this.frames[1]).toFixed(0)}ms stable ${(HistoryView.stableTime - this.frames[2]).toFixed(0)}ms}`);
    this.frames = [HistoryView.frames, HistoryView.frameTime, HistoryView.stableTime];
    this.last = now;
    this.at = performance.now();
  }
  end() {
    console.info(`PROBE ${this.label} | ${this.lines.join(" | ")}`);
  }
  static async profile(label, work) {
    await cdp().send("Profiler.enable");
    await cdp().send("Profiler.setSamplingInterval", { interval: 500 });
    await cdp().send("Profiler.start");
    await work();
    const { profile } = await cdp().send("Profiler.stop");
    const byId = new Map(profile.nodes.map(t => [t.id, t]));
    const parent = new Map(profile.nodes.flatMap(t => (t.children ?? []).map(u => [u, t.id])));
    const self = new Map(), total = new Map();
    profile.samples.forEach((id, i) => {
      const time = (profile.timeDeltas[i] ?? 0) / 1000;
      const nameOf = t => `${t.callFrame.functionName || "(anonymous)"} ${t.callFrame.url.split("?")[0].split("/").slice(-2).join("/")}:${t.callFrame.lineNumber + 1}`;
      const seen = new Set();
      let first = true;
      for (let at = id; at !== undefined; at = parent.get(at)) {
        const name = nameOf(byId.get(at));
        if (first) self.set(name, (self.get(name) ?? 0) + time);
        first = false;
        if (!seen.has(name)) total.set(name, (total.get(name) ?? 0) + time);
        seen.add(name);
      }
    });
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `PROFILE ${label} ${v.toFixed(0)}ms ${k}`).join("\n");
    console.info(`PROFILE ${label} SELF\n${top(self, 40)}\nPROFILE ${label} TOTAL\n${top(total, 70)}`);
  }
}
