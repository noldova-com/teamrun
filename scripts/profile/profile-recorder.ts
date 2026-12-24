/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import "@noldova/context.core";
import type { CDPSession, Frame, Page } from "playwright";

import { CpuProfile } from "./cpu-profile.ts";
import { EventWindow } from "./event-window.ts";
import { FrameStatistics } from "./frame-statistics.ts";
import type { IPagePerformance } from "./interfaces/i-page-performance.ts";
import type { ISourceMap } from "./interfaces/i-source-map.ts";
import type { ISourceMapModule } from "./interfaces/i-source-map-module.ts";
import { LayoutTrace } from "./layout-trace.ts";
import { ProfileException } from "./profile.exception.ts";
import type { ProfileNode } from "./profile.node.ts";
import { ProfileSources } from "./profile-sources.ts";

export class ProfileRecorder {
  private static readonly SAMPLING_MICROSECONDS: number = 200;
  private static readonly TOP_SCRIPTS: number = 8;
  private static readonly ERROR_LENGTH: number = 400;
  private static readonly TOP_SELF: number = 12;
  private static readonly TOP_TOTAL: number = 15;
  private static readonly APP_CODE: RegExp = /src\/app|teamrun|ui\.components\.angular|desktop-window/;
  private static readonly NOT_CODE: RegExp = /^\((idle|program|garbage collector|root)\)/;
  private static readonly SCRIPT_FILE: RegExp = /\.m?js$/;
  private static readonly SOURCE_PREFIX: RegExp = /^.*?(src\/|node_modules\/)/;
  private static readonly TRACE_CATEGORIES: readonly string[] = ["devtools.timeline", "disabled-by-default-devtools.timeline",
    "disabled-by-default-devtools.timeline.frame", "disabled-by-default-devtools.timeline.stack"];
  private static readonly FRAME_BUDGET: number = 16.7;
  private static readonly TOP_CAUSES: number = 8;
  private static readonly MOST_COUNTED_LAYOUTS: number = 3;

  public readonly results: string[] = [];
  private readonly page: Page;
  private readonly frame: Frame;
  private readonly cdp: CDPSession;
  private readonly folder: string;
  private readonly windowBuild: string;
  private readonly fromSrc: NodeJS.Require;
  private readonly log: (text: string) => void;
  private readonly trace: boolean;
  private readonly scriptUrls: Map<string, string> = new Map();
  private readonly maps: Map<string, ISourceMap | null> = new Map();

  private constructor(page: Page, frame: Frame, cdp: CDPSession, folder: string, root: string, log: (text: string) => void, trace: boolean) {
    this.page = page;
    this.frame = frame;
    this.cdp = cdp;
    this.folder = folder;
    this.windowBuild = path.join(root, "app", "_build", "window");
    this.fromSrc = createRequire(path.join(root, "src", "package.json"));
    this.log = log;
    this.trace = trace;
  }

  public static async startAsync(page: Page, frame: Frame, folder: string, root: string, log: (text: string) => void,
    trace: boolean = false): Promise<ProfileRecorder> {
    await frame.evaluate(() => {
      window.__perf = { loaf: [], events: [], keys: [], clicks: [], frames: [], sampling: false, start: 0 };
      new PerformanceObserver(list => {
        for (const entry of list.getEntries().filter(t => t instanceof PerformanceLongAnimationFrameTiming))
          window.__perf.loaf.push({ duration: entry.duration, startTime: entry.startTime, blocking: entry.blockingDuration,
            scripts: entry.scripts.map(t => ({ invoker: t.invoker, fn: t.sourceFunctionName, url: t.sourceURL, pos: t.sourceCharPosition, duration: t.duration })) });
      }).observe({ type: "long-animation-frame", buffered: false });
      new PerformanceObserver(list => {
        for (const entry of list.getEntries())
          window.__perf.events.push({ duration: entry.duration, startTime: entry.startTime });
      }).observe({ type: "event", durationThreshold: 16, buffered: false });
      document.addEventListener("keydown", event => {
        const start = event.timeStamp;
        requestAnimationFrame(() => setTimeout(() => window.__perf.keys.push(performance.now() - start), 0));
      }, true);
      document.addEventListener("pointerdown", event => {
        const start = event.timeStamp;
        requestAnimationFrame(() => setTimeout(() => window.__perf.clicks.push(performance.now() - start), 0));
      }, true);
      let last = 0;
      const loop = (now: number): void => {
        if (window.__perf.sampling && last > 0)
          window.__perf.frames.push(now - last);
        last = now;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Profiler.enable");
    await cdp.send("Profiler.setSamplingInterval", { interval: ProfileRecorder.SAMPLING_MICROSECONDS });
    return new ProfileRecorder(page, frame, cdp, folder, root, log, trace);
  }

  public async recordAsync(name: string, work: () => Promise<void>): Promise<boolean> {
    if (this.trace)
      await this.cdp.send("Tracing.start",
        { transferMode: "ReturnAsStream", traceConfig: { includedCategories: [...ProfileRecorder.TRACE_CATEGORIES] } });
    else
      await this.cdp.send("Profiler.start");
    await this.frame.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => {
      const perf = window.__perf;
      Object.assign(perf, { loaf: [], events: [], keys: [], clicks: [], frames: [], sampling: true, start: performance.now() });
      resolve();
    })));
    const started = Date.now();
    try {
      await work();
    }
    catch (error) {
      await (this.trace ? this.endTraceAsync() : this.cdp.send("Profiler.stop")).catch(() => undefined);
      await this.stopSamplingAsync().catch(() => undefined);
      await this.failAsync(name, error);
      return false;
    }
    const elapsed = Date.now() - started;
    const perf = await this.stopSamplingAsync();
    const profiled = this.trace ? null : (await this.cdp.send("Profiler.stop")).profile;
    const traced = this.trace ? await this.endTraceAsync() : null;
    const loaf = EventWindow.startedSince(perf.loaf, perf.start);
    const loafTotal = loaf.reduce((sum, t) => sum + t.duration, 0);
    const blocking = loaf.reduce((sum, t) => sum + t.blocking, 0);
    const events = EventWindow.startedSince(perf.events, perf.start);
    this.report(`${name}: ${elapsed} ms; keys ${FrameStatistics.format(perf.keys)}; clicks ${FrameStatistics.format(perf.clicks)}; `
      + `frames ${FrameStatistics.format(perf.frames)}; `
      + `events>=16 ${events.length} (${FrameStatistics.format(events.map(t => t.duration))}); `
      + `loaf ${loaf.length} total=${loafTotal.toFixed(0)} blocking=${blocking.toFixed(0)}`);
    const scripts = new Map<string, number>();
    for (const frame of loaf)
      for (const script of frame.scripts) {
        const key = `${script.invoker} | ${script.fn} | ${String(script.url).split("/").pop()}:${script.pos}`;
        scripts.set(key, (scripts.get(key) ?? 0) + script.duration);
      }
    for (const [key, milliseconds] of [...scripts].sort((a, b) => b[1] - a[1]).slice(0, ProfileRecorder.TOP_SCRIPTS))
      this.log(`  loaf script ${milliseconds.toFixed(0)} ms: ${key}`);
    if (!Object.isNull(profiled)) {
      const text = JSON.stringify(profiled);
      writeFileSync(path.join(this.folder, `${name}.cpuprofile`), text);
      for (const node of profiled.nodes)
        if (node.callFrame.url.length > 0)
          this.scriptUrls.set(node.callFrame.scriptId, node.callFrame.url);
      this.summarize(CpuProfile.parse(text), name);
    }
    if (!Object.isNull(traced)) {
      writeFileSync(path.join(this.folder, `${name}.trace.json`), traced);
      this.summarizeLayouts(LayoutTrace.parse(traced), name);
    }
    return true;
  }

  public summarizeLayouts(trace: LayoutTrace, name: string): void {
    const forced = trace.layouts.filter(t => !Object.isNull(t.cause));
    this.log(`  ${name} layouts: ${trace.layouts.length} in ${ProfileRecorder.sum(trace.layouts.map(t => t.milliseconds))} ms, `
      + `forced by scripts ${forced.length} in ${ProfileRecorder.sum(forced.map(t => t.milliseconds))} ms`);
    const long = trace.frames.filter(t => t.milliseconds > ProfileRecorder.FRAME_BUDGET);
    const counts = [...Array.from({ length: ProfileRecorder.MOST_COUNTED_LAYOUTS }, (_, count) => long.filter(t => t.layouts.length === count).length),
      long.filter(t => t.layouts.length >= ProfileRecorder.MOST_COUNTED_LAYOUTS).length];
    this.log(`  ${name} frames: ${trace.frames.length}, over 16.7 ms ${long.length}, of them with 0, 1, 2 and 3 or more layouts: ${counts.join(", ")}`);
    const causes = new Map<string, number[]>();
    for (const layout of trace.layouts)
      if (!Object.isNull(layout.cause)) {
        const key = this.nameOf(layout.cause);
        causes.set(key, [...causes.get(key) ?? [], layout.milliseconds]);
      }
    for (const [key, times] of [...causes].toSorted((a, b) => b[1].length - a[1].length).slice(0, ProfileRecorder.TOP_CAUSES))
      this.log(`    ${times.length} layouts in ${ProfileRecorder.sum(times)} ms forced by ${key}`);
  }

  public async failAsync(name: string, error: unknown): Promise<void> {
    await this.page.screenshot({ path: path.join(this.folder, `${name}-failed.png`) }).catch(() => undefined);
    this.report(`${name}: FAILED, ${String(error).slice(0, ProfileRecorder.ERROR_LENGTH)}`);
  }

  public skip(name: string, failed: string): void {
    this.report(`${name}: SKIPPED, since ${failed} failed`);
  }

  public async saveSourcesAsync(): Promise<void> {
    await this.cdp.send("Debugger.enable").catch(() => undefined);
    const folder = path.join(this.folder, ProfileSources.FOLDER);
    mkdirSync(folder, { recursive: true });
    for (const [scriptId, url] of this.scriptUrls) {
      const name = url.split("/").pop()?.split("?")[0] ?? "";
      if (!ProfileRecorder.SCRIPT_FILE.test(name))
        continue;
      const source = await this.cdp.send("Debugger.getScriptSource", { scriptId }).catch(() => null);
      if (!Object.isNull(source))
        writeFileSync(path.join(folder, name), source.scriptSource);
    }
  }

  public summarize(profile: CpuProfile, name: string): void {
    const self = new Map<string, number>();
    const total = new Map<string, number>();
    for (const { node, milliseconds } of profile.sampledNodes) {
      const key = this.nameOf(node);
      self.set(key, (self.get(key) ?? 0) + milliseconds);
      for (const at of new Set([key, ...profile.callersOf(node.id, Number.POSITIVE_INFINITY).map(t => this.nameOf(t))]))
        total.set(at, (total.get(at) ?? 0) + milliseconds);
    }
    this.log(`  ${name} top self:`);
    for (const [key, milliseconds] of [...self].filter(t => !ProfileRecorder.NOT_CODE.test(t[0])).sort((a, b) => b[1] - a[1]).slice(0, ProfileRecorder.TOP_SELF))
      this.log(`    ${milliseconds.toFixed(0)} ms  ${key}`);
    this.log(`  ${name} top total (app code):`);
    for (const [key, milliseconds] of [...total].filter(t => ProfileRecorder.APP_CODE.test(t[0])).sort((a, b) => b[1] - a[1]).slice(0, ProfileRecorder.TOP_TOTAL))
      this.log(`    ${milliseconds.toFixed(0)} ms  ${key}`);
    this.log(`    busy ${profile.busyMilliseconds.toFixed(0)} ms of ${profile.spanMilliseconds.toFixed(0)} ms`);
  }

  public summarizeNodeProfiles(folder: string): void {
    for (const file of existsSync(folder) ? readdirSync(folder) : [])
      this.summarize(CpuProfile.parse(readFileSync(path.join(folder, file), "utf8")), `node:${file}`);
  }

  private report(line: string): void {
    this.results.push(line);
    this.log(line);
  }

  private async endTraceAsync(): Promise<string> {
    const complete = new Promise<string | undefined>(resolve => this.cdp.once("Tracing.tracingComplete", event => resolve(event.stream)));
    await this.cdp.send("Tracing.end");
    const handle = await complete;
    if (Object.isUndefined(handle))
      throw new ProfileException("Chrome ended the trace without a stream to read it from.");
    const chunks: string[] = [];
    let isRead = false;
    while (!isRead) {
      const read = await this.cdp.send("IO.read", { handle });
      chunks.push(read.base64Encoded === true ? Buffer.from(read.data, "base64").toString("utf8") : read.data);
      isRead = read.eof;
    }
    await this.cdp.send("IO.close", { handle });
    return chunks.join(String.empty);
  }

  private stopSamplingAsync(): Promise<IPagePerformance> {
    return this.frame.evaluate(() => {
      const perf = window.__perf;
      perf.sampling = false;
      return { loaf: perf.loaf, events: perf.events, keys: perf.keys, clicks: perf.clicks, frames: perf.frames, sampling: perf.sampling, start: perf.start };
    });
  }

  private nameOf(node: ProfileNode): string {
    const map = node.url.length > 0 ? this.mapOf(node.fileName) : null;
    const original = map?.originalPositionFor({ line: node.lineNumber + 1, column: node.columnNumber });
    if (!Object.isUndefined(original) && !Object.isNull(original.source))
      return `${original.name ?? (node.functionName || "(anonymous)")} ${original.source.replace(ProfileRecorder.SOURCE_PREFIX, "$1")}:${original.line}`;
    return node.label;
  }

  private mapOf(fileName: string): ISourceMap | null {
    if (fileName.length === 0)
      return null;
    if (!this.maps.has(fileName)) {
      const file = ProfileRecorder.find(this.windowBuild, `${fileName}.map`);
      let map = null;
      try {
        const sourceMaps: ISourceMapModule = this.fromSrc("source-map-js");
        map = Object.isNull(file) ? null : new sourceMaps.SourceMapConsumer(JSON.parse(readFileSync(file, "utf8")));
      }
      catch (error) {
        this.log(`map failed ${fileName}: ${String(error).slice(0, 200)}`);
      }
      this.maps.set(fileName, map);
    }
    return this.maps.get(fileName) ?? null;
  }

  private static sum(values: readonly number[]): string {
    return values.reduce((all, t) => all + t, 0).toFixed(0);
  }

  private static find(folder: string, name: string): string | null {
    for (const entry of existsSync(folder) ? readdirSync(folder, { withFileTypes: true }) : []) {
      const full = path.join(folder, entry.name);
      const found = entry.isDirectory() ? ProfileRecorder.find(full, name) : entry.name === name ? full : null;
      if (!Object.isNull(found))
        return found;
    }
    return null;
  }
}
