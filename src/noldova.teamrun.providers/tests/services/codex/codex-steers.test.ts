/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { CodexSteers } from "@noldova/teamrun.providers";

@TestClass
export class CodexSteersTests {
  @TestMethod
  public async takesTheUnreadMessagesOnceInTheirOrder(): Promise<void> {
    const steers = new CodexSteers();
    const ids: string[] = [];
    const send = (id: string): Promise<void> => {
      ids.push(id);
      return Promise.resolve();
    };
    await steers.sendAsync([{ text: "First" }, { path: "image.png" }], send);
    await steers.sendAsync([{ text: "Read" }], send);
    await steers.sendAsync([{ text: "Last" }], send);
    steers.noteRead(String(ids[1]));
    steers.noteRead("other");

    Assert.areEqual(3, new Set(ids).size);
    Assert.areEqual(JSON.stringify([{ text: "First" }, { path: "image.png" }, { text: "Last" }]), JSON.stringify(await steers.takeUnreadAsync()));
    Assert.areEqual("[]", JSON.stringify(await steers.takeUnreadAsync()));
  }

  @TestMethod
  public async waitsForTheAnswerToEachMessageAndDropsARefusedOne(): Promise<void> {
    const steers = new CodexSteers();
    const refused = Promise.withResolvers<void>();
    const taken = Promise.withResolvers<void>();
    const refusal = Assert.throwsAsync(() => steers.sendAsync([{ text: "Refused" }], () => refused.promise), Error);
    const sending = steers.sendAsync([{ text: "Taken" }], () => taken.promise);
    const unread = steers.takeUnreadAsync();
    refused.reject(new Error("no active turn"));
    taken.resolve();

    Assert.areEqual("no active turn", (await refusal).message);
    await sending;
    Assert.areEqual(JSON.stringify([{ text: "Taken" }]), JSON.stringify(await unread));
  }
}
