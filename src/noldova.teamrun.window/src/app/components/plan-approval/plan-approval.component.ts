/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, type InputSignal, type OutputEmitterRef, type Signal, computed, input, output } from "@angular/core";
import type { LinkOpenEvent, MentionCandidate } from "@noldova/ui.components.angular";
import { MarkdownViewComponent } from "@noldova/ui.components.angular/markdown";

import { Resources } from "../../../resources";
import type { ApprovalPlanStep } from "../../models/approval-plan-step";
import { PlanSource } from "../../models/plan-source";
import { UnseenCharacters } from "../../models/unseen-characters";
import { PlanApprovalStepsComponent } from "../plan-approval-steps/plan-approval-steps.component";

@Component({
  selector: "nol-teamrun-plan-approval",
  imports: [MarkdownViewComponent, PlanApprovalStepsComponent],
  templateUrl: "./plan-approval.component.html",
  styleUrl: "./plan-approval.component.css"
})
export class PlanApprovalComponent {
  public readonly plan: InputSignal<string> = input.required<string>();
  public readonly steps: InputSignal<readonly ApprovalPlanStep[]> = input<readonly ApprovalPlanStep[]>([]);
  public readonly further: InputSignal<string | null> = input<string | null>(null);
  public readonly mentions: InputSignal<readonly MentionCandidate[]> = input<readonly MentionCandidate[]>([]);
  public readonly linkOpen: OutputEmitterRef<LinkOpenEvent> = output<LinkOpenEvent>();
  public readonly fileActivate: OutputEmitterRef<string> = output<string>();

  protected readonly resources: typeof Resources = Resources;
  protected readonly written: Signal<string | null> = computed(() => PlanSource.hidesPart(this.plan()) ? UnseenCharacters.escapeFileText(this.plan()) : null);
}
