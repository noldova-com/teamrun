/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { WorkSlots } from "@noldova/teamrun.providers";

@TestClass
export class WorkSlotsTests {
  @TestMethod
  public async letsTheLimitRunAndTheOthersFollowInTheirOrderAsync(): Promise<void> {
    const slots = new WorkSlots(2);
    const taken: string[] = [];
    const take = async (name: string, signal: AbortSignal | null): Promise<Disposable> => {
      const slot = await slots.takeAsync(signal);
      taken.push(name);
      return slot;
    };

    const first = await take("first", null);
    const second = await take("second", new AbortController().signal);
    const third = take("third", null);
    const fourth = take("fourth", new AbortController().signal);
    const atLimit = taken.join();
    first[Symbol.dispose]();
    const thirdSlot = await third;
    const afterOne = taken.join();
    second[Symbol.dispose]();
    const fourthSlot = await fourth;
    thirdSlot[Symbol.dispose]();
    fourthSlot[Symbol.dispose]();
    await take("fifth", null);
    await take("sixth", null);

    Assert.areEqual("first,second", atLimit);
    Assert.areEqual("first,second,third", afterOne);
    Assert.areEqual("first,second,third,fourth,fifth,sixth", taken.join());
  }

  @TestMethod
  public async givesUpAPlaceWhenItsSignalAbortsAsync(): Promise<void> {
    const slots = new WorkSlots(1);
    const stop = new AbortController();
    const late = new AbortController();

    const first = await slots.takeAsync(null);
    const stopped = slots.takeAsync(stop.signal).then(() => "taken", (error: unknown) => String(error));
    const next = slots.takeAsync(late.signal);
    stop.abort("stopped");
    first[Symbol.dispose]();
    late.abort("too late");
    const slot = await next;
    slot[Symbol.dispose]();
    const again = await slots.takeAsync(null);
    again[Symbol.dispose]();
    const refused = await slots.takeAsync(stop.signal).then(() => "taken", (error: unknown) => String(error));

    Assert.areEqual("stopped", await stopped);
    Assert.areEqual("stopped", refused);
  }
}
