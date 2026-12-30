/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { appendFileSync, writeFileSync } from "node:fs";

import { ActivityLine } from "./activity-line.ts";
import { FailureWindow } from "./failure-window.ts";
import type { IDelays } from "./interfaces/i-delays.ts";
import type { IActivePage } from "./interfaces/i-active-page.ts";
import type { IPageSample } from "./interfaces/i-page-sample.ts";
import type { IReportedTest } from "./interfaces/i-reported-test.ts";
import type { IVitestReporterContext } from "./interfaces/i-vitest-reporter-context.ts";
import { MachineSample } from "./machine-sample.ts";
import { NodeDelays } from "./node-delays.ts";
import { PagePeak } from "./page-peak.ts";
import { PageReading } from "./page-reading.ts";

export class AngularActivity {
  private static readonly INTERVAL: number = 1_000;
  private static readonly CONTEXT: number = 2_000;

  private readonly file: URL;
  public readonly machine: MachineSample = new MachineSample();
  private readonly pages: Map<string, IActivePage> = new Map();
  private readonly samples: ActivityLine[] = [];
  private readonly log: (line: string) => void;
  private peak: PagePeak | null = null;
  private readonly failures: FailureWindow[] = [];
  private last: number = 0;
  private largest: number = 0;
  private lowest: number = Number.POSITIVE_INFINITY;
  private readonly now: () => number;
  private readonly delays: IDelays;
  private timer?: AbortController;
  private writable: boolean = true;

  public readonly name: string = "noldova-angular-activity";

  public constructor(file: URL, log: (line: string) => void = console.log,
    now: () => number = Date.now, delays: IDelays = new NodeDelays()) {
    this.now = now;
    this.delays = delays;
    this.log = log;
    this.file = file;
  }

  public readonly configureVitest = (context: IVitestReporterContext): void => {
    context.vitest.config.reporters.push(this);
  };

  public readonly onTestRunStart = (): void => {
    this.pages.clear();
    this.samples.length = 0;
    this.failures.length = 0;
    this.largest = 0;
    this.lowest = Number.POSITIVE_INFINITY;
    this.writable = true;
    this.last = this.now();
    this.record(true);
    this.timer = new AbortController();
    void this.watchAsync(this.timer.signal);
    process.once("exit", this.interrupted);
  };

  private async watchAsync(signal: AbortSignal): Promise<void> {
    while (!signal.aborted) {
      try {
        await this.delays.delayAsync(AngularActivity.INTERVAL, signal);
      } catch {
        return;
      }
      if (!signal.aborted)
        this.record(false);
    }
  }

  public start(id: string, file: string): void {
    const start = this.now();
    this.pages.set(id, { file, start, seen: start });
  }

  public sample(id: string, sample: IPageSample, ended: boolean = false): void {
    const page = this.pages.get(id);
    if (!Object.isUndefined(page)) {
      page.ended = ended;
      page.sample = sample;
      page.seen = this.now();
      if (sample.gapMs > (this.peak?.sample.gapMs ?? 0))
        this.peak = new PagePeak(id, page.file, sample);
    }
  }

  public readonly onTestCaseResult = (test: IReportedTest): void => {
    const page = this.pages.get(test.id);
    if (test.result().state === "failed") {
      const end = this.now();
      this.failures.push(new FailureWindow((page?.start ?? end) - AngularActivity.CONTEXT, end + AngularActivity.CONTEXT));
      if (!Object.isUndefined(page))
        page.ended = false;
      this.record(false);
    }
    this.pages.delete(test.id);
  };

  public readonly onTestRunEnd = (_modules: unknown, _errors: unknown, reason: string): void => {
    process.off("exit", this.interrupted);
    this.timer?.abort();
    this.record(false);
    this.machine.close();
    if (reason !== "passed" && this.failures.length === 0)
      this.failures.push(new FailureWindow(this.last - AngularActivity.CONTEXT, this.last));
    this.log(`Angular activity: largest heartbeat gap ${this.largest} ms, lowest free memory ${this.lowest} MiB.`);
    for (const { time, line } of this.samples) {
      if (this.failures.some(t => time >= t.from && time <= t.to))
        this.log(line);
    }
  };

  private readonly interrupted = (): void => {
    for (const { line } of this.samples.slice(-5))
      this.log(line);
  };

  private record(first: boolean): void {
    const now = this.now();
    const nodeGapMs = Math.max(0, now - this.last - AngularActivity.INTERVAL);
    this.last = now;
    const machine = this.machine.read();
    this.lowest = Math.min(this.lowest, machine.freeMiB);
    const pageGapMs = this.peak?.sample.gapMs ?? 0;
    this.largest = Math.max(this.largest, nodeGapMs, pageGapMs);
    const pages = Array.from(this.pages).filter(([, page]) => !page.ended).map(([id, page]) => new PageReading(id, page, now));
    const line = JSON.stringify({ time: new Date(now).toISOString(), nodeGapMs, pageGapMs, peak: this.peak, ...machine, pages });
    this.peak = null;
    this.samples.push(new ActivityLine(now, line));
    if (this.writable) {
      try {
        if (first)
          writeFileSync(this.file, line + "\n");
        else
          appendFileSync(this.file, line + "\n");
      }
      catch {
        this.writable = false;
        this.log("Could not write the Angular activity file.");
      }
    }
  }
}
