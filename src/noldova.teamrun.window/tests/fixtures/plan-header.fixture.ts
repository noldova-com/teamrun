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
  public static readonly CUT: number = 8;
  public static readonly NARROWEST: number = 10;
  public static readonly WIDE: number = 30;
  private static readonly PARTS: readonly string[] = [".avatar", ".name", ".time", ".progress", ".chevron"];

  public constructor(private readonly row: HTMLElement) {
  }

  public get gap(): number {
    return Number.parseFloat(getComputedStyle(this.one(".header")).columnGap);
  }

  public get shown(): readonly string[] {
    return PlanHeader.PARTS.filter(t => this.isShown(t));
  }

  public get tightest(): number {
    const shown = [...this.shown, ".nol-message-copy"].map(t => this.boxOf(t));
    return Math.min(...shown.slice(1).map((t, index) => t.left - Required.of(shown[index]).right));
  }

  public get spare(): number {
    return this.boxOf("nol-teamrun-plan-card").right - this.boxOf(".nol-message-copy").right;
  }

  public get isInOrder(): boolean {
    return PlanHeader.PARTS.slice(0, 3).map(t => this.isShown(t)).every((t, index, all) => index === 0 || !t || all[index - 1] === true);
  }

  public get isWhole(): boolean {
    const line = this.boxOf(".byline");
    return this.shown.every(t => this.boxOf(t).top >= line.top - 0.5 && this.boxOf(t).bottom <= line.bottom + 0.5)
      && [".avatar", ".time"].every(t => !this.isShown(t) || this.boxOf(t).right <= line.right + 0.5);
  }

  public get isTimeShown(): boolean {
    return this.isShown(".time");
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

  private isShown(selector: string): boolean {
    return !Object.isNull(this.row.querySelector(`.header ${selector}`)) && this.boxOf(selector).width > 0
      && [".byline", ".who"].every(t => this.boxOf(selector).top < this.boxOf(t).bottom);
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
