/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserCommands } from "./leftover-actions.fixture";
import { PageActivity } from "./page-activity.fixture";
import type { PageSample } from "./page-sample.fixture";
import type { PageTime } from "./page-time.fixture";
import { SetPageTime } from "./set-page-time.fixture";

describe("the test page's activity", () => {
  it("never requests a frame on a quiet page and reports a waiting command without overlapping reports", () => {
    const page = new SetPageTime();
    const clock: PageTime = page;
    let tick = (): void => { throw new Error("No timer"); };
    clock.repeat = run => {
      tick = run;
      return () => undefined;
    };
    let requested = 0;
    clock.onFrame = () => { requested++; };
    const target: AnimationFrameProvider = { requestAnimationFrame: () => ++requested, cancelAnimationFrame: () => undefined };
    const reports: PageSample[] = [];
    const commands: IBrowserCommands = { triggerCommand: () => new Promise(() => undefined) };
    const activity = new PageActivity(commands, sample => {
      reports.push(sample);
      return new Promise(() => undefined);
    }, page, target);
    void commands.triggerCommand("__vitest_screenshot", []);
    for (let index = 0; index < 8; index++) {
      page.pass(250);
      tick();
    }
    activity.end();

    expect(requested).toBe(0);
    expect(reports).toEqual([{ frames: 0, frameMs: 0, gapMs: 0, commands: ["__vitest_screenshot 1000ms"] }]);
  });

  it("reports a frame and a pending command without sending its arguments, then restores the command handler", () => {
    const page = new SetPageTime();
    const clock: PageTime = page;
    let tick = (): void => { throw new Error("No timer"); };
    clock.repeat = run => {
      tick = run;
      return () => undefined;
    };
    const send = (): Promise<void> => new Promise(() => undefined);
    const commands: IBrowserCommands = { triggerCommand: send };
    const request = (callback: FrameRequestCallback): number => {
      page.onFrame(() => callback(42));
      return 1;
    };
    const target: AnimationFrameProvider = { requestAnimationFrame: request, cancelAnimationFrame: () => undefined };
    const activity = new PageActivity(commands, () => Promise.resolve(), page, target);

    page.pass(250);
    tick();
    let timestamp = 0;
    expect(target.requestAnimationFrame(time => timestamp = time)).toBe(1);
    page.pass(14);
    page.draw();
    void commands.triggerCommand("__vitest_keyboard", ["typed text"]);
    page.pass(1400);

    expect(activity.end()).toEqual({ frames: 1, frameMs: 14, gapMs: 1164, commands: ["__vitest_keyboard 1400ms"] });
    expect(commands.triggerCommand).toBe(send);
    expect(timestamp).toBe(42);
    expect(target.requestAnimationFrame).toBe(request);
  });

  it("counts time waiting for a frame and leaves cancelled frames out", () => {
    const page = new SetPageTime();
    const commands: IBrowserCommands = { triggerCommand: () => Promise.resolve() };
    let requested = 0;
    let cancelled = 0;
    const cancel = (id: number): void => { cancelled = id; };
    const target: AnimationFrameProvider = { requestAnimationFrame: () => ++requested, cancelAnimationFrame: cancel };
    const activity = new PageActivity(commands, () => Promise.resolve(), page, target);
    const first = target.requestAnimationFrame(() => undefined);
    page.pass(30);
    target.requestAnimationFrame(() => undefined);
    target.cancelAnimationFrame(first);
    page.pass(20);

    expect(activity.end()).toEqual({ frames: 0, frameMs: 20, gapMs: 0, commands: [] });
    expect(cancelled).toBe(1);
    expect(target.cancelAnimationFrame).toBe(cancel);
  });

  it("leaves a rejected command rejected without counting it as pending", async () => {
    const page = new SetPageTime();
    const commands: IBrowserCommands = { triggerCommand: () => Promise.reject(new Error("closed")) };
    const activity = new PageActivity(commands, () => Promise.resolve(), page);

    await expect(commands.triggerCommand("__vitest_screenshot", [])).rejects.toThrow("closed");
    page.pass(70);

    expect(activity.end()).toEqual({ frames: 0, frameMs: 0, gapMs: 0, commands: [] });
  });
});
