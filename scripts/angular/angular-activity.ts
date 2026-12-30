/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { appendFileSync, writeFileSync } from "node:fs";

import type { IVitestReporterContext } from "./interfaces/i-vitest-reporter-context.ts";
import { MachineSample } from "./machine-sample.ts";

interface IPageSample {
  readonly gapMs: number;
  readonly frames: number;
  readonly frameMs: number;
  readonly commands: readonly string[];
}

interface IPage {
  readonly file: string;
  readonly start: number;
  seen: number;
  ended?: boolean;
  sample?: IPageSample;
}

export class AngularActivity {
  private static readonly INTERVAL: number = 1_000;
  private static readonly CONTEXT: number = 2_000;

  private readonly file: URL;
  public readonly machine: MachineSample = new MachineSample();
  private readonly pages: Map<string, IPage> = new Map();
  private readonly samples: { time: number; line: string }[] = [];
  private readonly log: (line: string) => void;
  private peak: { id: string; file: string; sample: IPageSample } | null = null;
  private readonly failures: { from: number; to: number }[] = [];
  private last: number = 0;
  private largest: number = 0;
  private lowest: number = Number.POSITIVE_INFINITY;
  private timer?: NodeJS.Timeout;
  private writable: boolean = true;

  public readonly name: string = "noldova-angular-activity";

  public constructor(file: URL, log: (line: string) => void = console.log) {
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
    this.last = Date.now();
    this.record(true);
    this.timer = setInterval(() => this.record(false), AngularActivity.INTERVAL);
    this.timer.unref();
    process.once("exit", this.interrupted);
  };

  public start(id: string, file: string): void {
    const start = Date.now();
    this.pages.set(id, { file, start, seen: start });
  }

  public sample(id: string, sample: IPageSample, ended: boolean = false): void {
    const page = this.pages.get(id);
    if (!Object.isUndefined(page)) {
      page.ended = ended;
      page.sample = sample;
      page.seen = Date.now();
      if (sample.gapMs > (this.peak?.sample.gapMs ?? 0))
        this.peak = { id, file: page.file, sample };
    }
  }

  public readonly onTestCaseResult = (test: { readonly id: string; result(): { state: string } }): void => {
    const page = this.pages.get(test.id);
    if (test.result().state === "failed") {
      const end = Date.now();
      this.failures.push({ from: (page?.start ?? end) - AngularActivity.CONTEXT, to: end + AngularActivity.CONTEXT });
      if (page)
        page.ended = false;
      this.record(false);
    }
    this.pages.delete(test.id);
  };

  public readonly onTestRunEnd = (_modules: unknown, _errors: unknown, reason: string): void => {
    process.off("exit", this.interrupted);
    clearInterval(this.timer);
    this.record(false);
    this.machine.close();
    if (reason !== "passed" && this.failures.length === 0)
      this.failures.push({ from: this.last - AngularActivity.CONTEXT, to: this.last });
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
    const now = Date.now();
    const nodeGapMs = Math.max(0, now - this.last - AngularActivity.INTERVAL);
    this.last = now;
    const machine = this.machine.read();
    this.lowest = Math.min(this.lowest, machine.freeMiB);
    const pageGapMs = this.peak?.sample.gapMs ?? 0;
    this.largest = Math.max(this.largest, nodeGapMs, pageGapMs);
    const pages = Array.from(this.pages).filter(([, page]) => !page.ended).map(([id, page]) => ({
      id, file: page.file, runningMs: now - page.start, sinceReportMs: now - page.seen, ...page.sample
    }));
    const line = JSON.stringify({ time: new Date(now).toISOString(), nodeGapMs, pageGapMs, peak: this.peak, ...machine, pages });
    this.peak = null;
    this.samples.push({ time: now, line });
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
