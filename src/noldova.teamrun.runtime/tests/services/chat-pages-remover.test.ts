/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import type { ILog } from "@noldova/teamrun.core";
import { ConversationIdParams, Event, EventName } from "@noldova/teamrun.protocol";
import { ChatPagesRemover, type IChatPages } from "@noldova/teamrun.runtime";

class RemovingPages implements IChatPages {
  public readonly removed: string[] = [];
  private readonly removal: Promise<void>;

  public constructor(removal: Promise<void>) {
    this.removal = removal;
  }

  public removeChatAsync(chatId: string): Promise<void> {
    this.removed.push(chatId);
    return this.removal;
  }
}

class RecordingLog implements ILog {
  public readonly lines: string[] = [];

  public write(message: string): void {
    this.lines.push(message);
  }
}

@TestClass
export class ChatPagesRemoverTests {
  @TestMethod
  public async removesADeletedChatsPagesThroughThePagesApiAndLeavesOtherEventsAlone(): Promise<void> {
    const removal = Promise.resolve();
    const pages = new RemovingPages(removal);
    const log = new RecordingLog();
    const remover = new ChatPagesRemover(pages, log);

    remover.onEvent(new Event(EventName.ConversationDeleted, new ConversationIdParams("c1").toJson()));
    remover.onEvent(new Event(EventName.ConversationRewound, new ConversationIdParams("c2").toJson()));
    await removal;

    Assert.areEqual("c1", pages.removed.join());
    Assert.areEqual(0, log.lines.length);
  }

  @TestMethod
  public async logsAChatWhosePagesCouldNotBeRemovedForTheSweepToFinish(): Promise<void> {
    const removal = Promise.reject(new TypeError("busy"));
    const log = new RecordingLog();
    const remover = new ChatPagesRemover(new RemovingPages(removal), log);

    remover.onEvent(new Event(EventName.ConversationDeleted, new ConversationIdParams("c1").toJson()));
    await removal.catch(() => undefined);

    Assert.areEqual("The pages of deleted chat c1 could not be removed (TypeError).", log.lines.join("|"));
  }
}
