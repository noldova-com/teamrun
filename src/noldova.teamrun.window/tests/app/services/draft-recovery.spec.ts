/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DraftNotSavedException } from "../../../src/app/exceptions/draft-not-saved.exception";
import type { ILeftoverDrafts } from "../../../src/app/interfaces/i-leftover-drafts";
import { DraftRecovery } from "../../../src/app/services/draft-recovery";
import { EngineResync } from "../../../src/app/services/engine-resync";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../fixtures/required.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("DraftRecovery", () => {
  let context: FakeWindowPartContext;
  let recovery: DraftRecovery;

  beforeEach(() => {
    context = SampleData.createContext();
    recovery = DraftRecovery.of(context);
  });

  it("is one per window, and tells its watchers of a changed draft until they leave", () => {
    const changed: string[] = [];
    const unwatch = recovery.onChanged(t => changed.push(t));
    DraftRecovery.of(context).announce("c1");
    unwatch();
    recovery.announce("c2");

    expect([DraftRecovery.of(context) === recovery, DraftRecovery.of(SampleData.createContext()) === recovery, changed]).toEqual([true, false, ["c1"]]);
  });

  it("saves kept drafts when the window closes and after a reconnect, until nothing is left of them", async () => {
    let saves = 0;
    let isHolding = true;
    const drafts: ILeftoverDrafts = {
      get isHolding(): boolean {
        return isHolding;
      },
      flush: () => {
        saves++;
        return Promise.resolve(!isHolding);
      }
    };
    const steps = context.saves.size;
    recovery.keep(drafts);
    recovery.keep(drafts);
    await Wait.until(() => expect(saves).toBe(2));
    await expect(Required.of([...context.saves].at(-1))()).rejects.toThrow(DraftNotSavedException);
    const during = context.saves.size - steps;
    isHolding = false;
    EngineResync.request(context);
    await Wait.until(() => expect(context.saves.size).toBe(steps));
    EngineResync.request(context);

    expect([during, saves, await recovery.flushAsync()]).toEqual([1, 4, true]);
  });

  it("lets the window close once its save step has saved what was kept", async () => {
    let isHolding = true;
    const answers = [false, true];
    recovery.keep({
      get isHolding(): boolean {
        return isHolding;
      },
      flush: () => {
        const answer = answers.shift() ?? true;
        isHolding = !answer;
        return Promise.resolve(answer);
      }
    });
    await Wait.until(() => expect(answers).toHaveLength(1));

    await expect(Required.of([...context.saves].at(-1))()).resolves.toBeUndefined();
  });

  it("keeps no drafts whose save broke, and passes the failure on", async () => {
    const broken = new Error("broken");
    const fails: boolean[] = [false, true];
    recovery.keep({ isHolding: true, flush: () => fails.shift() === true ? Promise.reject(broken) : Promise.resolve(false) });
    await Wait.until(() => expect(fails).toHaveLength(1));

    await expect(recovery.flushAsync()).rejects.toBe(broken);
    expect(await recovery.flushAsync()).toBe(true);
  });
});
