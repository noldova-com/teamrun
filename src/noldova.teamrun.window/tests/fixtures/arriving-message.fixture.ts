/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { PaintPacerService } from "../../src/app/services/paint-pacer.service";
import { HeldPaints } from "./held-paints.fixture";
import type { HistoryView } from "./history-view.fixture";
import { SampleData } from "./sample-data.fixture";
import { SlotMeasure } from "./slot-measure.fixture";
import { SlotRecord } from "./slot-record.fixture";
import { Wait } from "./wait.fixture";

export class ArrivingMessage {
  public static readonly runningStep: MessageDetail = new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "t1" }, SampleData.timestamp);
  private readonly view: HistoryView;

  public constructor(view: HistoryView) {
    this.view = view;
  }

  public static arriving(details: readonly MessageDetail[]): Message {
    return new Message("m5000", "c1", 5_000, MessageAuthor.Provider, "m4999", MessageStatus.Running, details, SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null);
  }

  public static partsOf(row: HTMLElement | null): string {
    return Object.isNull(row) ? "none"
      : [row.querySelectorAll("nol-message").length, row.querySelectorAll("nol-markdown-view").length, row.querySelectorAll(".activity-step").length].join(" ");
  }

  public static holdSlots(): HeldPaints {
    return HeldPaints.of(TestBed.inject(PaintPacerService));
  }

  public slot(): HTMLElement | null {
    return this.view.element().querySelector<HTMLElement>("[data-nol-row='5000']");
  }

  public record(): SlotRecord {
    const record = new SlotRecord();
    this.view.observe(new MutationObserver(() => {
      const text = this.slot()?.querySelector(".nol-markdown-view")?.textContent?.trim() ?? String.empty;
      if (text !== String.empty)
        record.texts.add(text);
      const now = ArrivingMessage.partsOf(this.slot());
      if (now !== "none" && record.states.at(-1) !== now)
        record.states.push(now);
    }), { childList: true, subtree: true, characterData: true });

    return record;
  }

  public async openShownAsync(): Promise<HTMLElement> {
    await this.view.openAsync("c1");
    await this.view.store().conversationInView("c1");
    await Wait.until(() => expect(this.view.rowOf(4_999)).toBeDefined());
    await this.view.settleAsync();
    const view = this.view.viewport();
    if (Object.isNull(view))
      throw new Error("The history shows no view.");

    return view;
  }

  public textsOf(): (string | undefined)[] {
    return [...this.view.element().querySelectorAll(".nol-markdown-view")].map(t => t.textContent?.trim()).filter(t => t?.startsWith("Message 5000") === true);
  }

  public async measureAsync(view: HTMLElement): Promise<SlotMeasure> {
    await this.view.settleAsync();

    return new SlotMeasure(this.slot()?.getBoundingClientRect().height ?? Number.NaN, view.scrollHeight - view.scrollTop - view.clientHeight <= 1);
  }
}
