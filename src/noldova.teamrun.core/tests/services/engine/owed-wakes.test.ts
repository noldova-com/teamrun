/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { OwedWakes } from "@noldova/teamrun.core";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import { Message, MessageAuthor, MessageStatus } from "@noldova/teamrun.protocol";

@TestClass
export class OwedWakesTests {
  @TestMethod
  public async settlesAChatOnceItsMarkOutlivesTheGraceAndNotBefore(): Promise<void> {
    const timer = new ManualTimer();
    const settled: string[] = [];
    const wakes = new OwedWakes(timer, t => settled.push(t), 100);

    wakes.owe(OwedWakesTests.reply("r1", "c1"));
    wakes.owe(OwedWakesTests.reply("r1", "c1"));
    timer.advance(99);
    const before = [wakes.owes("r1"), settled.length].join();
    timer.advance(1);
    await Promise.resolve();
    await Promise.resolve();

    Assert.areEqual("true,0", before);
    Assert.areEqual("false,c1", [wakes.owes("r1"), settled.join()].join());
  }

  @TestMethod
  public takesEveryMarkOfAChatAndSettlesItOnceLeavingOtherChatsMarked(): void {
    const timer = new ManualTimer();
    const settled: string[] = [];
    const wakes = new OwedWakes(timer, t => settled.push(t), 100);
    wakes.owe(OwedWakesTests.reply("r1", "c1"));
    wakes.owe(OwedWakesTests.reply("r2", "c1"));
    wakes.owe(OwedWakesTests.reply("r3", "c2"));

    wakes.take("c1");
    wakes.take("c3");

    Assert.areEqual("false,false,true", [wakes.owes("r1"), wakes.owes("r2"), wakes.owes("r3")].join());
    Assert.areEqual("c1", settled.join());
    Assert.areEqual(1, timer.pending);
  }

  @TestMethod
  public async clearsEveryMarkWithoutSettlingAndEndsTheirGrace(): Promise<void> {
    const timer = new ManualTimer();
    const settled: string[] = [];
    const wakes = new OwedWakes(timer, t => settled.push(t));
    wakes.owe(OwedWakesTests.reply("r1", "c1"));

    wakes.clear();
    timer.advance(200000);
    await Promise.resolve();

    Assert.areEqual("false,0,0", [wakes.owes("r1"), settled.length, timer.pending].join());
  }

  private static reply(id: string, chatId: string): Message {
    return new Message(id, chatId, 1, MessageAuthor.User, null, MessageStatus.Completed, [], null, "t", null, "t", [], null, null);
  }
}
