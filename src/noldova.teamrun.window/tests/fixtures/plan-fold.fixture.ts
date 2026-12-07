/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { DetailKind, Message, MessageDetail, MessageStatus, PlanStep, PlanStepStatus, ReplyPlan } from "@noldova/teamrun.protocol";

import { SampleData } from "./sample-data.fixture";

export class PlanFold {
  public constructor(private readonly root: HTMLElement) {
  }

  public get card(): HTMLElement {
    return this.one("nol-teamrun-plan-card");
  }

  public get toggle(): HTMLButtonElement {
    const found = this.card.querySelector(".header");
    if (!(found instanceof HTMLButtonElement))
      throw new Error("The plan card has no header button.");
    return found;
  }

  public get body(): HTMLElement | null {
    return this.card.querySelector<HTMLElement>(".body");
  }

  public get isOpen(): boolean {
    return this.toggle.getAttribute("aria-expanded") === "true";
  }

  public get chevron(): string {
    return this.one("nol-teamrun-plan-card .chevron").textContent?.trim() ?? String.empty;
  }

  public static reply(id: string, status: MessageStatus, done: number, steps: number = 2): Message {
    const plan = new ReplyPlan(Array.from({ length: steps }, (_, index) => new PlanStep(`Step ${String(index + 1)}`,
      index < done ? PlanStepStatus.Completed : PlanStepStatus.Pending, null)), null, "Plan text");
    return SampleData.withStatus(new Message(id, "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), status, [new MessageDetail(0, DetailKind.Plan, "Plan", plan.toJson(), SampleData.timestamp)]);
  }

  private one(selector: string): HTMLElement {
    const found = this.root.querySelector<HTMLElement>(selector);
    if (Object.isNull(found))
      throw new Error(`Nothing matches ${selector}.`);
    return found;
  }
}
