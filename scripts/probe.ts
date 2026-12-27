import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

/* eslint-disable */
const variants: Record<string, string[]> = {
  base: [],
  nogpu: ["--disable-gpu"],
  nocompositing: ["--disable-gpu-compositing", "--disable-gpu-rasterization"],
  novsync: ["--disable-gpu-vsync", "--disable-frame-rate-limit"]
};
const order = ["base", "nogpu", "nocompositing", "novsync", "base", "nogpu"];

export function nextVariant(root: string): Record<string, string> {
  const file = path.join(process.env["RUNNER_TEMP"] ?? os.tmpdir(), "noldova-probe-run");
  const run = existsSync(file) ? Number(readFileSync(file, "utf8")) : 0;
  writeFileSync(file, String(run + 1));
  const name = order[run % order.length] ?? "base";
  const args = variants[name] ?? [];
  const chromium: { executablePath: () => string } = createRequire(path.join(root, "package.json"))("playwright").chromium;
  const headed = chromium.executablePath();
  const found = createRequire(path.join(root, "package.json"))("node:child_process").execFileSync("find", [path.resolve(headed.slice(0, headed.search(/chromium-\d+/))), "-type", "f", "-name", "*headless*shell"], { encoding: "utf8" }).trim().split("\n")[0];
  console.log(`PROBE variant ${name}: ${args.join(" ")} on ${os.platform()} ${os.arch()} ${os.cpus().length} cpus ${os.cpus()[0]?.model}; ${found}`);
  const wrapper = path.join(process.env["RUNNER_TEMP"] ?? os.tmpdir(), "noldova-probe-browser.sh");
  writeFileSync(wrapper, `#!/bin/bash\nexec "${found}" ${args.map(t => `"${t}"`).join(" ")} "$@"\n`);
  chmodSync(wrapper, 0o755);
  return { CHROME_BIN: wrapper, NOLDOVA_PROBE: name };
}

let session: any = null;
let owner: any = null;
let before: Record<string, number> = {};
let started = 0;
let isTraced = false;
let isInformed = false;

async function metrics(): Promise<Record<string, number>> {
  const { metrics: list } = await session.send("Performance.getMetrics");
  return Object.fromEntries(list.map((t: any) => [t.name, t.value]));
}

export async function probeStart({ page }: any, trace: boolean): Promise<void> {
  if (owner !== page) {
    owner = page;
    session = await page.context().newCDPSession(page);
    await session.send("Performance.enable");
    if (!isInformed) {
      isInformed = true;
      try {
        const browser = await page.context().browser().newBrowserCDPSession();
        const info = await browser.send("SystemInfo.getInfo");
        console.log(`PROBE gpu ${JSON.stringify(info.gpu.devices)} ${JSON.stringify(info.gpu.featureStatus)}`);
      }
      catch (error) {
        console.log(`PROBE gpu unknown ${String(error)}`);
      }
    }
  }
  isTraced = trace;
  if (trace)
    await session.send("Tracing.start", { transferMode: "ReturnAsStream", traceConfig: { includedCategories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "cc", "viz", "gpu", "toplevel", "benchmark", "blink"] } });
  before = await metrics();
  started = performance.now();
}

export async function probeEnd(_: any, name: string, frames: number, inTest: number): Promise<void> {
  const wall = performance.now() - started;
  const now = await metrics();
  const used = (key: string): string => (((now[key] ?? 0) - (before[key] ?? 0)) * 1000).toFixed(0);
  console.log(`PROBE test ${process.env["NOLDOVA_PROBE"]} | ${name.slice(-90)} | wall ${wall.toFixed(0)} page ${inTest.toFixed(0)} frames ${frames} task ${used("TaskDuration")} script ${used("ScriptDuration")} style ${used("RecalcStyleDuration")} layout ${used("LayoutDuration")} layouts ${(now["LayoutCount"] ?? 0) - (before["LayoutCount"] ?? 0)} nodes ${now["Nodes"]}`);
  if (!isTraced)
    return;
  const complete = new Promise<string>(resolve => session.once("Tracing.tracingComplete", (event: any) => resolve(event.stream)));
  await session.send("Tracing.end");
  const handle = await complete;
  const chunks: string[] = [];
  for (let eof = false; !eof;) {
    const read = await session.send("IO.read", { handle, size: 10_000_000 });
    chunks.push(read.base64Encoded === true ? Buffer.from(read.data, "base64").toString("utf8") : read.data);
    eof = read.eof;
  }
  const parsed = JSON.parse(chunks.join(""));
  const events: any[] = Array.isArray(parsed) ? parsed : parsed.traceEvents;
  const names = new Map<string, string>();
  for (const event of events)
    if (event.name === "thread_name")
      names.set(`${event.pid}:${event.tid}`, event.args.name);
  const threads = new Map<string, Map<string, { ms: number; count: number; most: number }>>();
  for (const event of events)
    if (event.ph === "X" && event.dur > 0) {
      const thread = `${names.get(`${event.pid}:${event.tid}`) ?? "?"}`;
      const parts = threads.get(thread) ?? new Map();
      threads.set(thread, parts);
      const part = parts.get(event.name) ?? { ms: 0, count: 0, most: 0 };
      parts.set(event.name, part);
      part.ms += event.dur / 1000;
      part.count++;
      part.most = Math.max(part.most, event.dur / 1000);
    }
  for (const [thread, parts] of threads) {
    const top = [...parts].sort((a, b) => b[1].ms - a[1].ms).slice(0, 14);
    if ((top[0]?.[1].ms ?? 0) > 100)
      console.log(`PROBE trace ${process.env["NOLDOVA_PROBE"]} | ${thread}: ${top.map(([key, t]) => `${key} ${t.ms.toFixed(0)}/${t.count}/${t.most.toFixed(0)}`).join("; ")}`);
  }
}
