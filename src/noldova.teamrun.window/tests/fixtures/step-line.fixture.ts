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
import { PartOffset } from "./part-offset.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class StepLine {
  public static readonly upFromEnd: number = 200;
  public static readonly text: MessageDetail = SampleData.detail(0, DetailKind.Text, Array.from({ length: 30 }, (_, index) => `Paragraph ${index}`).join("\n\n"));
  public static readonly step: MessageDetail = new MessageDetail(1, DetailKind.Command, "> make", { tool: "Bash", toolUseId: "t9" }, SampleData.timestamp);
  public static readonly answer: MessageDetail = SampleData.detail(2, DetailKind.Text, Array.from({ length: 30 }, (_, index) => `Answer ${index}`).join("\n\n"));
  public static readonly edits: readonly MessageDetail[] = Array.from({ length: 60 }, (_, index) => new MessageDetail(index, DetailKind.FileChange,
    `Edit: D:/repo/file-${index}.ts`, { tool: "Edit", toolUseId: `e${index}`, input: { file_path: `D:/repo/file-${index}.ts`, old_string: "a", new_string: "b" } },
    SampleData.timestamp));
  private readonly view: HistoryView;
  private readonly left: LeftChat;
  private readonly context: () => FakeWindowPartContext;
  private frame: number = 0;

  public constructor(view: HistoryView, left: LeftChat, context: () => FakeWindowPartContext) {
    this.view = view;
    this.left = left;
    this.context = context;
  }

  public static replyOf(conversationId: string, status: MessageStatus, details: readonly MessageDetail[]): Message {
    return new Message(`${conversationId}-11`, conversationId, 11, MessageAuthor.Provider, `${conversationId}-10`, status, [...details],
      SampleData.provenance, SampleData.timestamp, SampleData.timestamp, status === MessageStatus.Running ? null : SampleData.timestamp);
  }

  public heightOf(): number {
    return this.view.slotOf(11)?.getBoundingClientRect().height ?? Number.NaN;
  }

  public scrollHeight(): number {
    return this.view.viewport()?.scrollHeight ?? Number.NaN;
  }

  public viewTop(): number {
    return this.view.viewport()?.getBoundingClientRect().top ?? Number.NaN;
  }

  public viewBottom(): number {
    return this.view.viewport()?.getBoundingClientRect().bottom ?? Number.NaN;
  }

  public editedFile(name: string): Element | undefined {
    return [...(this.view.slotOf(11)?.querySelectorAll("nol-teamrun-edited-files .path") ?? [])].find(t => t.textContent?.endsWith(name) === true);
  }

  public stepTitle(): string | undefined {
    return this.view.slotOf(11)?.querySelector(".activity-step-title")?.textContent?.trim();
  }

  public runsOpen(): (string | null)[] {
    return [...(this.view.slotOf(11)?.querySelectorAll(".run-toggle") ?? [])].map(t => t.getAttribute("aria-expanded"));
  }

  public paragraph(words: string): Element | undefined {
    return [...(this.view.slotOf(11)?.querySelectorAll("p") ?? [])].find(t => t.textContent?.trim() === words);
  }

  public async workOnAsync(conversationId: string, details: readonly MessageDetail[], end: string): Promise<void> {
    await this.left.reopenAsync(conversationId);
    await Wait.until(() => expect(this.view.slotOf(10)).not.toBeNull());
    await this.view.settleAsync();
    this.left.create(StepLine.replyOf(conversationId, MessageStatus.Running, details));
    await Wait.grown(() => this.view.slotOf(11)?.textContent, end);
    await this.view.settleAsync();
  }

  public titledAsync(title: string): Promise<void> {
    return Wait.typed(() => this.stepTitle(), title);
  }

  public workAsync(conversationId: string): Promise<void> {
    return this.workOnAsync(conversationId, [StepLine.text], "Paragraph 29");
  }

  public async readAsync(part: () => Element | undefined, at: number = 40): Promise<PartOffset> {
    const inside = new PartOffset(part, () => this.view.viewport());
    const view = this.view.viewport();
    view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    if (!Object.isNull(view))
      view.scrollTop += inside.read() - at;
    await Wait.until(() => expect(Math.abs(inside.read() - at)).toBeLessThan(1));
    await this.view.settleAsync();

    return inside;
  }

  public async readUpAsync(part: () => Element | undefined): Promise<PartOffset> {
    const inside = await this.readAsync(part, StepLine.upFromEnd);
    expect(this.view.fromEnd()).toBeGreaterThan(StepLine.upFromEnd / 2);
    return inside;
  }

  public async paintedAsync(inside: () => number, change: () => Promise<void>): Promise<number[]> {
    const before = inside();
    const seen: number[] = [];
    const painted = new ResizeObserver(() => seen.push(Math.round(inside() - before) || 0));
    const tick = document.body.appendChild(document.createElement("div"));
    tick.style.cssText = "position: absolute; height: 1px; width: 1px";
    try {
      for (const target of [this.view.slotOf(11), this.view.viewport()?.firstElementChild, tick])
        if (!Object.isNull(target) && !Object.isUndefined(target))
          painted.observe(target);
      this.frame = requestAnimationFrame(() => this.flip(tick));
      await change();
    } finally {
      cancelAnimationFrame(this.frame);
      painted.disconnect();
      tick.remove();
    }

    return [...new Set([...seen, Math.round(inside() - before) || 0])];
  }

  public async appearAsync(conversationId: string): Promise<void> {
    this.context().emit(EventName.DetailAppended, new DetailEventPayload(`${conversationId}-11`, StepLine.step).toJson());
    await Wait.until(() => expect(this.view.slotOf(11)?.querySelector(".activity-step")).not.toBeNull());
    await this.view.settleAsync();
  }

  public async finishAsync(conversationId: string): Promise<void> {
    this.context().emit(EventName.MessageUpdated, StepLine.replyOf(conversationId, MessageStatus.Completed, [StepLine.text, StepLine.step, StepLine.answer]).toJson());
    await Wait.until(() => expect(this.view.slotOf(11)?.querySelector(".activity-step")).toBeNull());
    await this.view.settleAsync();
  }

  public async backToEndAsync(): Promise<void> {
    const view = this.view.viewport();
    view?.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
    if (!Object.isNull(view))
      view.scrollTop = view.scrollHeight;
    await Wait.until(() => expect(this.view.fromEnd()).toBeLessThanOrEqual(1));
    await this.view.settleAsync();
  }

  private flip(tick: HTMLElement): void {
    tick.style.width = tick.style.width === "1px" ? "2px" : "1px";
    this.frame = requestAnimationFrame(() => this.flip(tick));
  }
}
