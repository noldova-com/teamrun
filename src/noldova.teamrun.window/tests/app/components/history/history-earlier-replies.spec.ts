/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { By } from "@angular/platform-browser";
import { ContentClip, ContentRange, DetailKind, type Message, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";
import type {} from "@vitest/browser-playwright";
import { cdp } from "vitest/browser";

import { HistoryMessageComponent } from "../../../../src/app/components/history-message/history-message.component";
import { Resources } from "../../../../src/resources";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent with a drawn reply that changes", () => {
  const step = (sequence: number): MessageDetail => new MessageDetail(sequence, DetailKind.Command, "$ npm test\n12 of 12 passed",
    { command: "npm test", exitCode: 0, status: "completed" }, SampleData.timestamp);
  let feed: OtherChatsFeed;

  const drawn = (id: string): Message => Required.of(feed.view.fixture().debugElement.queryAll(By.directive(HistoryMessageComponent))
    .map(t => t.injector.get(HistoryMessageComponent).message()).find(t => t.id === id));
  const drawnRef = (id: string): WeakRef<Message> => new WeakRef(drawn(id));
  const expectGoneAsync = (earlier: WeakRef<Message>): Promise<void> => expect.poll(async () => {
    await cdp().send("HeapProfiler.collectGarbage");
    return Object.isUndefined(earlier.deref());
  }, { message: "whether the earlier reply is gone from memory", timeout: 5_000 }).toBe(true);

  afterEach(() => feed.release());

  it("lets go of a reply whose cut text it loaded once the next one replaces it", async () => {
    const whole = Array.from({ length: 40 }, (_, index) => `Paragraph ${index} of the answer.`).join("\n\n");
    const cut = new MessageDetail(0, DetailKind.Text, whole.slice(0, 60), null, SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["text"]), whole.length)]);
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).own("Go on.", 0);
    feed.context.answer(MethodName.MessageContentRead, () => new ContentRange(whole, whole.length, true).toJson());
    await feed.put(1, "m0", [cut, step(1)], MessageStatus.Running, 1).openAsync();
    await Wait.until(() => expect(drawn("m1").details[0]?.text).toBe(whole));
    const loaded = drawnRef("m1");

    await feed.putAsync(1, "m0", [SampleData.detail(0, DetailKind.Text, whole), step(1), step(2)], MessageStatus.Running, 1);
    expect(drawn("m1").details).toHaveLength(3);
    await expectGoneAsync(loaded);
  });

  it("lets go of a running reply that joined another chat's line once it ended", async () => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, true).own("Go on.", 0).reply("On it.", 1).from("Bob", "It's done.", 1);
    await feed.put(3, "m0", [step(0)], MessageStatus.Running, 2).openAsync();
    feed.context.changeSetting(Resources.showLastTextOnlySetting, false);
    await feed.view.settleAsync();
    const running = drawnRef("m3");

    await feed.putAsync(3, "m0", [step(0), step(1)], MessageStatus.Running, 2);
    expect(drawn("m3").details).toHaveLength(2);
    await expectGoneAsync(running);
  });
});
