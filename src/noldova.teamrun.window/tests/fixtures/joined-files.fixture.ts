/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ContentClip, DetailKind, type FileChangeSummary, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { CardGaps } from "./card-gaps.fixture";
import { MessageGlyphs } from "./message-glyphs.fixture";
import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { ReplyMoment } from "./reply-moment.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";

export class JoinedFiles {
  public constructor(private readonly feed: OtherChatsFeed) {
  }

  public get owners(): readonly (string | undefined)[] {
    return this.cards().map(t => t.closest<HTMLElement>("[data-message-id]")?.dataset["messageId"]);
  }

  public get summaries(): readonly string[] {
    return this.cards().map(t => JoinedFiles.read(t.querySelector(".header"), ["span:not(.material-symbols-rounded):not(:has(span))", ".added", ".removed"]));
  }

  public get files(): readonly string[] {
    return this.feed.all("nol-teamrun-edited-files .name").map(t => JoinedFiles.read(t, [".path", ".kind", ".added", ".removed"]));
  }

  public get openFiles(): readonly string[] {
    return this.feed.all("nol-teamrun-edited-files li:has(.file.open)")
      .map(t => `${JoinedFiles.read(t, [".path"])}${Object.isNull(t.querySelector(".diff.wrapped")) ? "" : " wrapped"}`);
  }

  public get lines(): readonly string[] {
    return this.feed.all("nol-teamrun-edited-files .diff > div").map(t => `${t.classList.contains("reply-start") ? "next reply: " : ""}${t.textContent}`);
  }

  public get gaps(): CardGaps {
    const card = Required.of(this.cards().at(-1));
    const above = this.feed.all(".nol-message-run-content .nol-markdown-paragraph").filter(t => (t.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0);
    const message = Required.of(card.closest("nol-message"));
    const { top, bottom } = card.getBoundingClientRect();
    return new CardGaps(top - Required.of(above.at(-1)).getBoundingClientRect().bottom,
      Required.of(message.querySelector(".nol-message-footer")).getBoundingClientRect().top - bottom, MessageGlyphs.textGapOf(message));
  }

  public static edit(path: string, diff: string, kind: string = "update", sequence: number = 0): MessageDetail {
    return new MessageDetail(sequence, DetailKind.FileChange, "Changed files", { changes: [{ path, kind, diff }] }, SampleData.timestamp);
  }

  public static cut(path: string, diff: string, sequence: number = 0): MessageDetail {
    return new MessageDetail(sequence, DetailKind.FileChange, "Changed files", { changes: [{ path, kind: "update", diff: "@@" }] }, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), diff.length)]);
  }

  public static cutMove(path: string, movePath: string, diff: string, sequence: number = 0): MessageDetail {
    const kind = { type: "update", move_path: movePath };
    return new MessageDetail(sequence, DetailKind.FileChange, "Changed files", { changes: [{ path, kind, diff: "@@" }] },
      SampleData.timestamp, null, [new ContentClip(ContentClip.pathOf(["payload", "changes", 0, "diff"]), diff.length)]);
  }

  public static cutList(path: string, length: number): MessageDetail {
    return new MessageDetail(0, DetailKind.FileChange, "Changed files", { files: [path], changes: [] }, SampleData.timestamp, null, [],
      [new ContentClip(ContentClip.pathOf(["payload", "changes"]), length)]);
  }

  public static said(text: string, sequence: number = 1): MessageDetail {
    return SampleData.detail(sequence, DetailKind.Text, text);
  }

  public static replyOf(sequence: number, text: string, ...edits: readonly MessageDetail[]): Message {
    const start = Date.parse(SampleData.timestamp) + sequence * 10_000;
    const startedAt = new Date(start).toISOString();
    return new Message(`r${sequence}`, "c1", sequence, MessageAuthor.Provider, "q0", MessageStatus.Completed,
      [...edits, JoinedFiles.said(text, edits.length + 1)], SampleData.provenance, startedAt, startedAt, new Date(start + 8_000).toISOString(), [], "builder", "Builder");
  }

  public static clipCounts(message: Message): string {
    return message.details.map(t => t.clips.length).join(" ");
  }

  public static momentOf(name: string, sequence: number, details: readonly MessageDetail[], status: MessageStatus): ReplyMoment {
    return new ReplyMoment(name, sequence, "m0", details, status);
  }

  public reply(text: string, minute: number, ...edits: readonly MessageDetail[]): this {
    this.feed.replyWith([...edits, JoinedFiles.said(text, edits.length + 1)], minute);
    return this;
  }

  public shortened(text: string, minute: number, files: readonly FileChangeSummary[], ...edits: readonly MessageDetail[]): this {
    this.feed.shortened([...edits, JoinedFiles.said(text, edits.length + 1)], minute, files);
    return this;
  }

  public openListAsync(): Promise<void> {
    return this.feed.clickAsync("nol-teamrun-edited-files button.header");
  }

  public async openFileAsync(path: string): Promise<void> {
    Required.of(this.feed.all("nol-teamrun-edited-files .name").find(t => t.querySelector(".path")?.textContent === path)).click();
    await this.feed.view.settleAsync();
  }

  private cards(): readonly HTMLElement[] {
    return this.feed.all("nol-teamrun-edited-files");
  }

  private static read(part: Element | null, selectors: readonly string[]): string {
    return selectors.flatMap(t => part?.querySelector(t)?.textContent.trim() ?? []).join(" ");
  }
}
