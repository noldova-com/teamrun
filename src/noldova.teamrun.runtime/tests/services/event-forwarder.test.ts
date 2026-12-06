/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EventChannel } from "@noldova/desktop.runtime";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { JsonValue } from "@noldova/context.json";
import type { ILog } from "@noldova/teamrun.core";
import { Event, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { EventForwarder } from "@noldova/teamrun.runtime";

@TestClass
export class EventForwarderTests {
  @TestMethod
  public publishesAnEventOnItsChannelAndLeavesOutOneWithoutAChannel(): void {
    const published: JsonValue[] = [];
    const forwarder = new EventForwarder(new Map([["MessageCreated", new EventChannel(t => published.push(t), () => undefined)]]), new RecordingLog());

    forwarder.onEvent(new Event("MessageCreated", { id: "msg-1" }));
    forwarder.onEvent(new Event("ReplyThinking", null));

    Assert.areEqual("[{\"id\":\"msg-1\"}]", JSON.stringify(published));
  }

  @TestMethod
  public clipsAnEventsContentAndReplacesOneStillOverTheFrameCapWithAResyncAndALogLine(): void {
    const published: JsonValue[] = [];
    const log = new RecordingLog();
    const channel = new EventChannel(t => published.push(t), () => undefined);
    const forwarder = new EventForwarder(new Map([["MessageDetailAdded", channel], ["ProjectsChanged", channel], ["StateInvalidated", channel]]), log);
    const detail = { sequence: 0, kind: "Text", text: "y".repeat(ProtocolResources.contentClipLength + 1), payload: null, createdAt: "t" };

    forwarder.onEvent(new Event("MessageDetailAdded", { messageId: "m1", detail }));
    forwarder.onEvent(new Event("ProjectsChanged", Array.from({ length: 17 }, () => "x".repeat(1_048_576))));

    Assert.areEqual(2, published.length);
    Assert.isTrue(JSON.stringify(published[0]).length < ProtocolResources.contentPreviewLength * 2);
    Assert.isNull(published[1]);
    Assert.areEqual(1, log.lines.length);
    Assert.isTrue(log.lines[0]?.includes("ProjectsChanged") === true);
  }
}

class RecordingLog implements ILog {
  public readonly lines: string[] = [];

  public write(message: string): void {
    this.lines.push(message);
  }
}
