/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { IEventListener } from "@noldova/teamrun.core";
import { ConversationIdParams, Event, EventName } from "@noldova/teamrun.protocol";
import { EventCallback } from "@noldova/teamrun.runtime";

@TestClass
export class EventCallbackTests {
  @TestMethod
  public callsTheCallbackOncePerEventWhateverItNames(): void {
    let calls = 0;
    const listener: IEventListener = new EventCallback(() => {
      calls += 1;
    });

    listener.onEvent(new Event(EventName.ConversationDeleted, new ConversationIdParams("c1").toJson()));
    const afterOne = calls;
    listener.onEvent(new Event(EventName.ConversationRewound, new ConversationIdParams("c2").toJson()));

    Assert.areEqual(1, afterOne);
    Assert.areEqual(2, calls);
  }
}
