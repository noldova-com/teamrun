// @ts-nocheck
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

export class ZzEach {
  static frames = 0;
  static frameTime = 0;
  static last = null;
  static at = 0;
  static async metricsAsync() {
    await cdp().send("Performance.enable");
    const { metrics } = await cdp().send("Performance.getMetrics");
    return new Map(metrics.map(t => [t.name, t.value]));
  }
}
export const zzRegister = () => {
beforeEach(async () => {
  ZzEach.last = await ZzEach.metricsAsync();
  ZzEach.frames = 0;
  ZzEach.frameTime = 0;
  ZzEach.at = performance.now();
});
afterEach(async context => {
  const spent = performance.now() - ZzEach.at;
  const now = await ZzEach.metricsAsync();
  const d = n => now.get(n) - ZzEach.last.get(n);
  if (spent > 400)
    console.info(`EACH ${spent.toFixed(0)}ms script ${(d("ScriptDuration") * 1000).toFixed(0)} layout ${d("LayoutCount")}x${(d("LayoutDuration") * 1000).toFixed(0)} style ${d("RecalcStyleCount")}x${(d("RecalcStyleDuration") * 1000).toFixed(0)} frames ${ZzEach.frames}x${ZzEach.frameTime.toFixed(0)} | ${context.task.name.slice(0, 110)}`);
});
};
