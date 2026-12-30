/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IBrowserCommands } from "./leftover-actions.fixture";
import { PageActivity } from "./page-activity.fixture";
import type { PageTime } from "./page-time.fixture";
import { SetPageTime } from "./set-page-time.fixture";

describe("the test page's activity", () => {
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
    const activity = new PageActivity(commands, () => Promise.resolve(), page);

    page.pass(250);
    tick();
    page.pass(14);
    page.draw();
    void commands.triggerCommand("__vitest_keyboard", ["typed text"]);
    page.pass(1400);

    expect(activity.end()).toEqual({ frames: 1, frameMs: 14, gapMs: 1164, commands: ["__vitest_keyboard 1400ms"] });
    expect(commands.triggerCommand).toBe(send);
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
