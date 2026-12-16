/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, Message, MessageAuthor, MessageDetail, MessageStatus, PlanStep, PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";

import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";

export class PlanHeader {
  public static readonly NARROWEST: number = 13;
  public static readonly WIDE: number = 30;
  private static readonly PARTS: readonly string[] = [".avatar", ".name", ".time", ".progress", ".chevron"];

  public constructor(private readonly row: HTMLElement) {
  }

  public get gap(): number {
    return Number.parseFloat(getComputedStyle(this.one(".header")).columnGap);
  }

  public get shown(): readonly DOMRect[] {
    return [...PlanHeader.PARTS.flatMap(t => [...this.row.querySelectorAll(`.header ${t}`)]), this.one(".nol-message-copy")]
      .map(t => t.getBoundingClientRect()).filter(t => t.width > 0 && t.top < this.boxOf(".byline").bottom);
  }

  public get tightest(): number {
    const shown = this.shown;
    return Math.min(...shown.slice(1).map((t, index) => t.left - Required.of(shown[index]).right));
  }

  public get spare(): number {
    return this.boxOf("nol-teamrun-plan-card").right - this.boxOf(".nol-message-copy").right;
  }

  public get isTimeShown(): boolean {
    return this.boxOf(".time").top < this.boxOf(".byline").bottom;
  }

  public get isTimeWhole(): boolean {
    return this.boxOf(".time").right <= this.boxOf(".byline").right + 0.5;
  }

  public get isStatusCut(): boolean {
    return !Object.isNull(this.row.querySelector(".header .progress")) && this.isCut(".progress");
  }

  public static reply(id: string, done: number, steps: number, isRejected: boolean = false): Message {
    const plan = new ReplyPlan(Array.from({ length: steps }, (_, index) => new PlanStep(`Step ${String(index + 1)}`,
      index < done ? PlanStepStatus.Completed : PlanStepStatus.Pending, null)), null, "# Move the cache", isRejected);
    const at = SampleData.timestamp;
    return new Message(id, "c1", 1, MessageAuthor.Provider, null, MessageStatus.Completed, [new MessageDetail(0, DetailKind.Plan, "Plan", plan.toJson(), at)],
      SampleData.provenance, at, at, at, [], "ana", "Ana");
  }

  public widthOf(selector: string): number {
    return this.boxOf(selector).width;
  }

  public isCut(selector: string): boolean {
    const part = this.one(selector);
    return part.scrollWidth > part.clientWidth;
  }

  private boxOf(selector: string): DOMRect {
    return this.one(selector).getBoundingClientRect();
  }

  private one(selector: string): HTMLElement {
    const found = this.row.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new Error(`The plan's row shows no ${selector}.`);
    return found;
  }
}
