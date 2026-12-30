/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserCommands } from "./leftover-actions.fixture";
import { PageSample } from "./page-sample.fixture";
import { PageTime } from "./page-time.fixture";
import { PendingCommand } from "./pending-command.fixture";

export class PageActivity {
  private static readonly INTERVAL: number = 250;
  private static readonly REPORT: number = 1_000;

  private readonly pending: Map<object, PendingCommand> = new Map();
  private readonly page: PageTime;
  private readonly stop: () => void;
  private last: number;
  private sent: number;
  private gap: number = 0;
  private frames: number = 0;
  private readonly waiting: Map<number, number> = new Map();
  private longest: number = 0;
  private sending: boolean = false;

  public constructor(commands: IBrowserCommands, report: (sample: PageSample) => Promise<void>, page: PageTime = PageTime.shared,
    target: AnimationFrameProvider = window) {
    this.page = page;
    this.last = page.now();
    this.sent = this.last;
    const send = commands.triggerCommand;
    commands.triggerCommand = (name, args, error) => {
      const action = send.call(commands, name, args, error);
      if (name !== "noldovaPageSample") {
        this.pending.set(action, new PendingCommand(name, this.page.now()));
        const done = (): void => { this.pending.delete(action); };
        void action.then(done, done);
      }
      return action;
    };
    const request = target.requestAnimationFrame;
    const cancelFrame = target.cancelAnimationFrame;
    target.requestAnimationFrame = callback => {
      const start = page.now();
      const id = request.call(target, time => {
        if (this.waiting.delete(id)) {
          this.frames++;
          this.longest = Math.max(this.longest, page.now() - start);
        }
        callback.call(target, time);
      });
      this.waiting.set(id, start);
      return id;
    };
    target.cancelAnimationFrame = id => {
      this.waiting.delete(id);
      cancelFrame.call(target, id);
    };
    const cancel = this.page.repeat(() => {
      const now = this.tick();
      if (!this.sending && now - this.sent >= PageActivity.REPORT) {
        this.sending = true;
        this.sent = now;
        void report(this.read()).catch(() => undefined).finally(() => this.sending = false);
      }
    }, PageActivity.INTERVAL);
    this.stop = () => {
      cancel();
      target.requestAnimationFrame = request;
      target.cancelAnimationFrame = cancelFrame;
      commands.triggerCommand = send;
    };
  }

  public end(): PageSample {
    this.stop();
    return this.read();
  }

  private tick(): number {
    const now = this.page.now();
    this.gap = Math.max(this.gap, now - this.last - PageActivity.INTERVAL);
    this.last = now;
    return now;
  }

  private read(): PageSample {
    const now = this.tick();
    for (const start of this.waiting.values())
      this.longest = Math.max(this.longest, now - start);
    const sample = new PageSample(Math.round(this.gap), this.frames, Math.round(this.longest),
      Array.from(this.pending.values(), t => `${t.name} ${Math.round(now - t.start)}ms`));
    this.gap = 0;
    this.longest = 0;
    this.frames = 0;
    return sample;
  }
}
