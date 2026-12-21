/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "./markdown-wait.fixture";
import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class WorkingGroup {
  public static readonly line: string = "nol-teamrun-work-line";
  public static readonly woke: MessageDetail = new MessageDetail(0, DetailKind.Note, "Started when a background task ended.", { source: "wake" },
    SampleData.timestamp);
  public static readonly testing: MessageDetail = new MessageDetail(1, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1" },
    SampleData.timestamp);
  public static readonly tested: MessageDetail = new MessageDetail(1, DetailKind.Command, "> npm test\nPassed.", { tool: "Bash", toolUseId: "b1" },
    SampleData.timestamp);
  public static readonly quiet: readonly MessageDetail[] = [WorkingGroup.woke,
    new MessageDetail(1, DetailKind.Reasoning, "Nothing to answer.", null, SampleData.timestamp), SampleData.detail(2, DetailKind.Text, ".")];
  public readonly rows: readonly string[];
  public readonly hiddenCount: number;
  public readonly endedRows: readonly string[];
  public readonly textRows: readonly string[];
  public readonly runningCount: number;

  public constructor(private readonly feed: OtherChatsFeed, statuses: readonly MessageStatus[], between: readonly (readonly MessageDetail[])[] = [],
    first: number = 1, isNameClosed: boolean = false) {
    const rows: string[] = [];
    const endedRows: string[] = [];
    let sequence = first;
    let hiddenCount = 0;
    for (const [index, status] of statuses.entries()) {
      const origin = `m${index === 0 ? first - 1 : first}`;
      feed.put(sequence, origin, WorkingGroup.detailsOf(index, status), status, 0);
      if (status !== MessageStatus.Pending) {
        rows.push(`m${sequence}`);
        if (status === MessageStatus.Completed)
          endedRows.push(`m${sequence}`);
        for (const hidden of index === 0 || index < statuses.length - 1 ? between : []) {
          feed.put(++sequence, `m${first}`, hidden, MessageStatus.Completed, 0);
          hiddenCount++;
        }
      }
      sequence++;
    }
    this.rows = rows;
    this.hiddenCount = hiddenCount;
    this.endedRows = endedRows;
    this.textRows = isNameClosed ? endedRows.filter((t, index) => t === `m${first}` || index === endedRows.length - 1) : endedRows;
    this.runningCount = statuses.filter(t => t === MessageStatus.Running).length;
  }

  public static answered(index: number): readonly MessageDetail[] {
    return [WorkingGroup.woke, WorkingGroup.tested, SampleData.detail(2, DetailKind.Text, `Part ${index} is done.`)];
  }

  public static command(title: string): MessageDetail {
    return new MessageDetail(1, DetailKind.Command, "> npm run check", { tool: "Bash", toolUseId: title, title, movable: true }, SampleData.timestamp);
  }

  private static detailsOf(index: number, status: MessageStatus): readonly MessageDetail[] {
    if (status === MessageStatus.Completed)
      return WorkingGroup.answered(index);
    return status === MessageStatus.Running ? [WorkingGroup.woke, WorkingGroup.testing] : [WorkingGroup.woke];
  }

  public async openAsync(): Promise<void> {
    await this.feed.openAsync();
    await Wait.until(() => expect([this.textBottoms().length, this.feed.all(".work-stop").length > 0]).toEqual([this.textRows.length, this.runningCount > 0]),
      MarkdownWait.coldImport);
    await this.feed.scrollToEndAsync();
  }

  public ownersOf(selector: string): readonly (string | undefined)[] {
    return this.feed.all(selector).map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);
  }

  public textBottoms(): readonly number[] {
    return this.endedRows.flatMap(t => this.feed.all(`[data-message-id=${t}] .nol-markdown-view`)).map(t => t.getBoundingClientRect().bottom);
  }
}
