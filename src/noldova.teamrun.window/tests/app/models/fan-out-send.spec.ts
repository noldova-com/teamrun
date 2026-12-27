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
import { FanOutSend } from "../../../src/app/models/fan-out-send";

describe("FanOutSend", () => {
  const start = (taken: (FanOutMessage | null)[]): FanOutSend => new ComposerFanOut(async message => {
    taken.push(await message);
    return true;
  }, signal(""), signal(false), signal(false), () => Promise.resolve()).start();

  it("gives the message to the send that started before it was ready, and keeps it once the place is left", async () => {
    const taken: (FanOutMessage | null)[] = [];
    const send = start(taken);
    const message = new FanOutMessage("Hello", [], ["draft"]);

    const delivered = await send.deliver(message);
    send.leave();
    await Promise.resolve();

    expect([delivered, taken]).toEqual([true, [message]]);
  });

  it("is ended once its send is over, also when that failed", async () => {
    const send = new ComposerFanOut(() => Promise.reject(new Error("Not sent.")), signal(""), signal(false), signal(false), () => Promise.resolve()).start();

    const before = send.isOver;
    const ended = await send.ended;

    expect([before, ended, send.isOver]).toEqual([false, null, true]);
    await expect(send.deliver(new FanOutMessage("Hello", [], []))).rejects.toThrow("Not sent.");
  });

  it("gives no message when it is left before one is ready", async () => {
    const taken: (FanOutMessage | null)[] = [];

    start(taken).leave();
    await Promise.resolve();

    expect(taken).toEqual([null]);
  });
});
