/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailEventPayload, DetailKind, EventName, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import type { HistoryView } from "./history-view.fixture";
import type { LeftChat } from "./left-chat.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class CutText {
  private readonly view: HistoryView;
  private readonly left: LeftChat;
  private readonly context: () => FakeWindowPartContext;

  public constructor(view: HistoryView, left: LeftChat, context: () => FakeWindowPartContext) {
    this.view = view;
    this.left = left;
    this.context = context;
  }

  public views(): number {
    return this.view.slotOf(11)?.querySelectorAll(".nol-markdown-view").length ?? 0;
  }

  public openSteps(): number {
    return this.view.slotOf(11)?.querySelectorAll("nol-teamrun-activity-block li").length ?? 0;
  }

  public async workAsync(conversationId: string): Promise<void> {
    await this.left.reopenAsync(conversationId);
    await Wait.until(() => expect(this.view.slotOf(10)).not.toBeNull());
    await this.view.settleAsync();
    this.left.create(new Message(`${conversationId}-11`, conversationId, 11, MessageAuthor.Provider, `${conversationId}-10`, MessageStatus.Running, [
      SampleData.detail(0, DetailKind.Text, Array.from({ length: 30 }, (_, index) => `Paragraph ${index}`).join("\n\n")),
      new MessageDetail(1, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp),
      SampleData.detail(2, DetailKind.Text, "The todo's first line.The notes' first line."),
      new MessageDetail(3, DetailKind.Note, "read_agent", { tool: "read" }, SampleData.timestamp),
      SampleData.detail(4, DetailKind.Text, Array.from({ length: 30 }, (_, index) => `Closing ${index}`).join("\n\n"))],
    SampleData.provenance, SampleData.timestamp, SampleData.timestamp, null));
    await Wait.until(() => expect(this.view.slotOf(11)?.textContent).toContain("Closing 29"));
    await this.view.settleAsync();
  }

  public async cutAsync(conversationId: string): Promise<void> {
    this.context().emit(EventName.DetailUpdated, new DetailEventPayload(`${conversationId}-11`, SampleData.detail(2, DetailKind.Text, "")).toJson());
    await Wait.until(() => expect(this.view.slotOf(11)?.textContent).not.toContain("The todo's first line."));
    await this.view.settleAsync();
  }
}
