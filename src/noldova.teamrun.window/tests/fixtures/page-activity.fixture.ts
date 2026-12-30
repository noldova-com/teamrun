/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserCommands } from "./leftover-actions.fixture";
import { PageTime } from "./page-time.fixture";

export interface IPageSample {
  readonly gapMs: number;
  readonly frames: number;
  readonly frameMs: number;
  readonly commands: readonly string[];
}

export class PageActivity {
  private static readonly INTERVAL: number = 250;
  private static readonly REPORT: number = 1_000;

  private readonly pending: Map<object, { name: string; start: number }> = new Map();
  private readonly page: PageTime;
  private readonly stop: () => void;
  private last: number;
  private sent: number;
  private gap: number = 0;
  private frames: number = 0;
  private frame: number | null = null;
  private longest: number = 0;
  private sending: boolean = false;

  public constructor(commands: IBrowserCommands, report: (sample: IPageSample) => Promise<void>, page: PageTime = PageTime.shared) {
    this.page = page;
    this.last = page.now();
    this.sent = this.last;
    const send = commands.triggerCommand;
    commands.triggerCommand = (name, args, error) => {
      const action = send.call(commands, name, args, error);
      if (name !== "noldovaPageSample") {
        this.pending.set(action, { name, start: this.page.now() });
        const done = (): void => { this.pending.delete(action); };
        void action.then(done, done);
      }
      return action;
    };
    const cancel = this.page.repeat(() => {
      const now = this.tick();
      if (this.frame === null)
        this.askFrame();
      if (!this.sending && now - this.sent >= PageActivity.REPORT) {
        this.sending = true;
        this.sent = now;
        void report(this.read()).catch(() => undefined).finally(() => this.sending = false);
      }
    }, PageActivity.INTERVAL);
    this.stop = () => {
      cancel();
      commands.triggerCommand = send;
    };
  }

  public end(): IPageSample {
    this.stop();
    return this.read();
  }

  private tick(): number {
    const now = this.page.now();
    this.gap = Math.max(this.gap, now - this.last - PageActivity.INTERVAL);
    this.last = now;
    return now;
  }

  private askFrame(): void {
    const start = this.page.now();
    this.frame = start;
    this.page.onFrame(() => {
      this.frames++;
      this.longest = Math.max(this.longest, this.page.now() - start);
      this.frame = null;
    });
  }

  private read(): IPageSample {
    const now = this.tick();
    const sample = {
      gapMs: Math.round(this.gap),
      frames: this.frames,
      frameMs: Math.round(Math.max(this.longest, now - (this.frame ?? now))),
      commands: Array.from(this.pending.values(), t => `${t.name} ${Math.round(now - t.start)}ms`)
    };
    this.gap = 0;
    this.longest = 0;
    this.frames = 0;
    return sample;
  }
}
