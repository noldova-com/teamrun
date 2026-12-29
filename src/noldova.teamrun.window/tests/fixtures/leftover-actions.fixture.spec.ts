/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IBrowserCommands, LeftoverActions } from "./leftover-actions.fixture";

describe("LeftoverActions", () => {
  const over = "came from a test that ran out of time";

  it("ends a test only once its running action has ended, also when that fails, and refuses its next one until the next test starts", async () => {
    for (const isFailing of [false, true]) {
      let end: () => void = () => undefined;
      const typing = new Promise<unknown>((resolve, reject) => {
        end = isFailing ? () => reject(new Error("The page is closed.")) : () => resolve(null);
      });
      const send = vi.fn<IBrowserCommands["triggerCommand"]>(() => typing);
      const commands: IBrowserCommands = { triggerCommand: send };
      const actions = new LeftoverActions(commands);
      actions.start();
      const steps: string[] = [];
      const typed = commands.triggerCommand("__vitest_type", []).then(() => steps.push("typed"), () => steps.push("failed"));

      const ended = actions.endAsync(false).then(() => steps.push("ended"));
      await expect(commands.triggerCommand("__vitest_keyboard", [])).rejects.toThrow(over);

      expect(steps).toEqual([]);
      end();
      await Promise.all([typed, ended]);

      expect(steps).toEqual([isFailing ? "failed" : "typed", "ended"]);
      expect(send).toHaveBeenCalledTimes(1);
      actions.start();
      await commands.triggerCommand("__vitest_keyboard", []).catch(() => null);

      expect(send).toHaveBeenCalledTimes(2);
    }
  });

  it("refuses nothing after a test that ended in time with no action running, such as a suite's own hook sends", async () => {
    const commands: IBrowserCommands = { triggerCommand: vi.fn<IBrowserCommands["triggerCommand"]>(() => Promise.resolve("sent")) };
    const actions = new LeftoverActions(commands);
    actions.start();
    await commands.triggerCommand("__vitest_click", []);

    await actions.endAsync(false);

    await expect(commands.triggerCommand("__vitest_hover", [])).resolves.toBe("sent");
  });

  it("sends what isn't a user's action after a test ran out of time too, and every command once released", async () => {
    const send = vi.fn<IBrowserCommands["triggerCommand"]>(() => Promise.resolve("sent"));
    const commands: IBrowserCommands = { triggerCommand: send };
    const actions = new LeftoverActions(commands);
    await actions.endAsync(true);

    await expect(commands.triggerCommand("noldovaTestEnded", ["a test"])).resolves.toBe("sent");
    await expect(commands.triggerCommand("__vitest_click", [])).rejects.toThrow(over);
    actions.release();

    await expect(commands.triggerCommand("__vitest_click", [])).resolves.toBe("sent");
    expect(send.mock.calls).toEqual([["noldovaTestEnded", ["a test"], undefined], ["__vitest_click", []]]);
  });
});
