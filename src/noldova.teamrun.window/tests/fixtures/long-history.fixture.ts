/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { DetailKind, Message, MessageAttachment, MessageAuthor, MessageDetail, MessagePage, MessagePageParams, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../src/resources";
import type { HistoryView } from "./history-view.fixture";
import { ListedPages } from "./listed-pages.fixture";
import { SampleData } from "./sample-data.fixture";
import { SlotAtTop } from "./slot-at-top.fixture";
import { ThumbGrab } from "./thumb-grab.fixture";

export class LongHistory {
  public static readonly count: number = 10_000;
  private static readonly pageReadFrames: number = 2;
  private static readonly paragraph: string = "A paragraph of the conversation that wraps across the width of the history, as a real reply does when it explains a change.";
  private readonly view: HistoryView;

  public constructor(view: HistoryView) {
    this.view = view;
  }

  public static messageAt(sequence: number): Message {
    const text = [`Message ${sequence}`, ...Array.from({ length: sequence % 5 }, () => LongHistory.paragraph)].join("\n\n");
    if (sequence % 2 === 0)
      return new Message(`m${sequence}`, "c1", sequence, MessageAuthor.User, null, MessageStatus.Completed,
        [new MessageDetail(0, DetailKind.Text, text, null, SampleData.timestamp)], null, SampleData.timestamp, null, SampleData.timestamp,
        sequence % 4 === 0 ? [new MessageAttachment("screen.png", "image/png", 48_000, "/shots/screen.png"), new MessageAttachment("notes.pdf", "application/pdf", 9_000, "/notes.pdf")] : []);
    const path = `/repo/src/file-${sequence}.ts`;

    return new Message(`m${sequence}`, "c1", sequence, MessageAuthor.Provider, `m${sequence - 1}`, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Command, "> npm test\nok", { tool: "Bash", toolUseId: `c${sequence}` }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.FileChange, `Edit: ${path}`, { tool: "Edit", toolUseId: `e${sequence}`, input: { file_path: path, old_string: "a", new_string: "b" } },
        SampleData.timestamp),
      new MessageDetail(2, DetailKind.Text, `${text}\n\n\`\`\`ts\nconst value = ${sequence};\n\`\`\``, null, SampleData.timestamp)
    ], SampleData.provenance, SampleData.timestamp, SampleData.timestamp, SampleData.timestamp);
  }

  public static frameAsync(): Promise<void> {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
  }

  public static async pageOfAsync(parameters: JsonValue): Promise<JsonValue> {
    const count = LongHistory.count;
    const params = MessagePageParams.fromJson(parameters);
    const limit = params.foldsReplies ? Math.min(params.limit, Resources.messagePageSize) : params.limit;
    const end = !Object.isNull(params.afterSequence) ? Math.min(count, params.afterSequence + 1 + limit) : params.beforeSequence ?? count;
    const above = params.isAround ? ListedPages.fewestAbove : 0;
    const start = Object.isNull(params.afterSequence) ? Math.max(0, end - limit) : Math.max(0, params.afterSequence + 1 - above);
    const page = new MessagePage(Array.from({ length: end - start }, (_, index) => LongHistory.messageAt(start + index)), start > 0, end < count, count);
    for (let frames = 0; frames < LongHistory.pageReadFrames; frames += 1)
      await LongHistory.frameAsync();

    return page.toJson();
  }

  public static async framesAsync(frameCount: number): Promise<void> {
    for (let index = 0; index < frameCount; index += 1)
      await LongHistory.frameAsync();
  }

  public static isOneWay(values: readonly number[], sign: number): boolean {
    return values.every((t, step) => step === 0 || (t - (values[step - 1] as number)) * sign >= 0);
  }

  public viewport(): HTMLElement {
    return this.view.element().querySelector<HTMLElement>(".nol-virtual-list-viewport") ?? this.view.element();
  }

  public isShown(sequence: number): boolean {
    return !Object.isUndefined(this.view.rowOf(sequence));
  }

  public loadingInView(): number {
    const view = this.viewport().getBoundingClientRect();
    const placeholders = [...this.view.element().querySelectorAll<HTMLElement>(".nol-virtual-list-slot")].filter(t => {
      const row = t.getBoundingClientRect();

      return row.bottom > view.top && row.top < view.bottom && t.querySelector(".nol-virtual-list-row")?.getAttribute("aria-hidden") === "true";
    });

    return placeholders.length + this.view.element().querySelectorAll(".nol-virtual-list-status-shown").length;
  }

  public async settleAsync(): Promise<void> {
    let height = -1;
    for (let steady = 0, frames = 0; steady < 5; frames += 1) {
      if (frames === 300)
        throw new Error(`The history's scroll height was still changing after 300 frames; the last read was ${height}px.`);
      await LongHistory.frameAsync();
      steady = this.viewport().scrollHeight === height ? steady + 1 : 0;
      height = this.viewport().scrollHeight;
    }
  }

  public slotAtTop(): SlotAtTop {
    const top = this.viewport().getBoundingClientRect().top;
    const slot = [...this.view.element().querySelectorAll<HTMLElement>(".nol-virtual-list-slot")].find(t => {
      const row = t.getBoundingClientRect();

      return row.top <= top + 0.5 && row.bottom > top + 0.5;
    });

    return Object.isUndefined(slot) ? new SlotAtTop(Number.NaN, Number.NaN) : new SlotAtTop(Number(slot.getAttribute("data-nol-row")), slot.getBoundingClientRect().top - top);
  }

  public grabThumb(place?: number): ThumbGrab {
    return new ThumbGrab(this.viewport(), place);
  }

  public async scrollUntilReachedAsync(sequence: number, move: (view: HTMLElement) => void): Promise<number> {
    let loading = 0;
    for (let frames = 0; frames < 1_500 && this.view.earliestShown() > sequence; frames += 1) {
      move(this.viewport());
      await LongHistory.frameAsync();
      loading += this.loadingInView();
    }
    expect(this.view.earliestShown()).toBeLessThanOrEqual(sequence);

    return loading;
  }
}
