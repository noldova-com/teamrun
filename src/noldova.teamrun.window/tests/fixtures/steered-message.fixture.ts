/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, type EventName, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import type { HistoryView } from "./history-view.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";
import { WakeChat } from "./wake-chat.fixture";

export class SteeredMessage {
  public static readonly asked: Message = new Message("s0", "c3", 0, MessageAuthor.User, null, MessageStatus.Completed, [SteeredMessage.text(0, "Write the plan.", 0)], null,
    WakeChat.at(0), null, WakeChat.at(0));
  public static readonly command: MessageDetail = new MessageDetail(1, DetailKind.Command, "> ls\nfile.txt", { tool: "Bash" }, WakeChat.at(5));
  public static readonly thanks: Message = new Message("s3", "c3", 3, MessageAuthor.User, null, MessageStatus.Completed, [SteeredMessage.text(0, "Thanks.", 50)], null,
    WakeChat.at(50), null, WakeChat.at(50));
  public static readonly ended: Message = SteeredMessage.reply(MessageStatus.Completed, [SteeredMessage.text(0, "First part.", 2), SteeredMessage.command,
    SteeredMessage.text(2, "Second part.", 36)]);
  private readonly view: HistoryView;
  private readonly context: () => FakeWindowPartContext;
  private readonly arrived: Message[];

  public constructor(view: HistoryView, context: () => FakeWindowPartContext, arrived: Message[]) {
    this.view = view;
    this.context = context;
    this.arrived = arrived;
  }

  public static text(sequence: number, body: string, seconds: number): MessageDetail {
    return new MessageDetail(sequence, DetailKind.Text, body, null, WakeChat.at(seconds));
  }

  public static reply(status: MessageStatus, details: readonly MessageDetail[]): Message {
    return new Message("s1", "c3", 1, MessageAuthor.Provider, "s0", status, [...details], SampleData.provenance, WakeChat.at(1), WakeChat.at(1),
      status === MessageStatus.Running ? null : WakeChat.at(40));
  }

  public static steer(attachments: readonly MessageAttachment[] = []): Message {
    return new Message("s2", "c3", 2, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Keep it short.", { steeredInto: "s1" }, WakeChat.at(12))], null, WakeChat.at(12), null, WakeChat.at(12),
      [...attachments]);
  }

  public static said(id: string, sequence: number, body: string, seconds: number): Message {
    return new Message(id, "c3", sequence, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, body, { steeredInto: "s1" }, WakeChat.at(seconds))], null, WakeChat.at(seconds), null, WakeChat.at(seconds));
  }

  public static urgent(replyId: string | null, readAfter: number): Message {
    const payload = Object.isNull(replyId) ? { urgent: true } : { urgent: true, steeredInto: replyId };
    return new Message("s2", "c3", 2, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "Keep it short.", payload, WakeChat.at(readAfter))], null, WakeChat.at(3), null, WakeChat.at(3), [], null, null, [],
      new MessageSender("org-bob", "bob", "Bob"));
  }

  public static readElsewhere(): Message {
    return new Message("s3", "c3", 3, MessageAuthor.Provider, "s2", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "The running reply read this message.", { readBy: "s1" }, WakeChat.at(12))], SampleData.provenance, WakeChat.at(3), null,
      WakeChat.at(12));
  }

  public static isAbove(upper: Element | null | undefined, lower: Element | null | undefined): boolean {
    return !Object.isNullOrUndefined(upper) && !Object.isNullOrUndefined(lower) && upper.getBoundingClientRect().bottom <= lower.getBoundingClientRect().top;
  }

  public replyHost(): HTMLElement | null {
    return this.view.element().querySelector<HTMLElement>('nol-teamrun-history-message[data-message-id="s1"]');
  }

  public partOf(body: string): HTMLElement | undefined {
    return [...this.replyHost()?.querySelectorAll<HTMLElement>(".nol-markdown-view") ?? []]
      .find(t => t.textContent?.trim() === body && Object.isNull(t.closest(".steered-message")));
  }

  public steeredRow(): HTMLElement | null {
    return this.replyHost()?.querySelector<HTMLElement>("nol-teamrun-history-message.steered-message") ?? null;
  }

  public urgentRow(): HTMLElement | null {
    return this.replyHost()?.querySelector<HTMLElement>("nol-teamrun-reply-line") ?? null;
  }

  public steered(): HTMLElement | null {
    return this.steeredRow()?.querySelector<HTMLElement>("nol-message") ?? null;
  }

  public ownRow(id: string): HTMLElement | null {
    return this.view.element().querySelector<HTMLElement>(`nol-teamrun-history-message[data-message-id="${id}"]:not(.steered-message)`);
  }

  public messageBox(id: string): DOMRect {
    return this.view.element().querySelector(`nol-teamrun-history-message[data-message-id="${id}"]`)?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
  }

  public part(selector: string): Element | null {
    return this.steeredRow()?.querySelector(selector) ?? null;
  }

  public partBox(selector: string): DOMRect {
    return this.part(selector)?.getBoundingClientRect() ?? new DOMRect(0, Number.NaN);
  }

  public shownParts(bodies: readonly string[]): readonly string[] {
    return bodies.filter(t => this.partOf(t)?.checkVisibility() === true);
  }

  public async openAsync(): Promise<void> {
    await this.view.showAsync("c3");
    await Wait.until(() => expect(this.replyHost()).not.toBeNull());
  }

  public async updateAsync(message: Message, event: EventName): Promise<void> {
    this.arrived.splice(0, this.arrived.length, ...this.arrived.filter(t => t.id !== message.id), message);
    this.context().emit(event, message.toJson());
    await this.view.fixture().whenStable();
    this.view.fixture().detectChanges();
  }
}
