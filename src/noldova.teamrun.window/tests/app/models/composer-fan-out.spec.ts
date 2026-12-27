/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";

import "@noldova/context.core";

import { ComposerFanOut } from "../../../src/app/models/composer-fan-out";
import { FanOutMessage } from "../../../src/app/models/fan-out-message";

describe("ComposerFanOut", () => {
  it("keeps the send and stop it was given and reads its reach and state from its signals", async () => {
    const sent: unknown[] = [];
    const stops: string[] = [];
    const reach = signal("Everyone");
    const running = signal(false);
    const stopping = signal(false);
    const fanOut = new ComposerFanOut(async message => {
      sent.push(await message);
      return true;
    }, reach, running, stopping, () => {
      stops.push("stop");
      return Promise.resolve();
    });

    const accepted = await fanOut.start().deliver(new FanOutMessage("Hello", [], ["c1"]));
    await fanOut.stop();
    reach.set("Alice and Bob");
    running.set(true);
    stopping.set(true);

    expect([accepted, sent, stops, fanOut.reach(), fanOut.running(), fanOut.stopping()])
      .toEqual([true, [new FanOutMessage("Hello", [], ["c1"])], ["stop"], "Alice and Bob", true, true]);
  });
});
