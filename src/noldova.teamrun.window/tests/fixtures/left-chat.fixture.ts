/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { EventName, Message, MessageAuthor, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import type { HistoryView } from "./history-view.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class LeftChat {
  private readonly view: HistoryView;
  private readonly context: () => FakeWindowPartContext;
  private readonly arrived: Message[];

  public constructor(view: HistoryView, context: () => FakeWindowPartContext, arrived: Message[]) {
    this.view = view;
    this.context = context;
    this.arrived = arrived;
  }

  public static paragraphs(from: number): string {
    return Array.from({ length: 60 }, (_, index) => `Paragraph ${from + index}`).join("\n\n");
  }

  public async leaveAsync(conversationId: string): Promise<void> {
    await this.view.showAsync("c2");
    await Wait.until(() => expect(this.view.store().isHistoryLoaded(conversationId)).toBe(false));
  }

  public async reopenAsync(conversationId: string): Promise<void> {
    await this.view.showAsync(conversationId);
  }

  public answer(conversationId: string, details: readonly MessageDetail[]): void {
    const reply = new Message(`${conversationId}-11`, conversationId, 11, MessageAuthor.Provider, `${conversationId}-10`, MessageStatus.Completed, [...details],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
    this.create(reply);
  }

  public create(reply: Message): void {
    this.arrived.push(reply);
    this.context().emit(EventName.MessageCreated, reply.toJson());
  }
}
