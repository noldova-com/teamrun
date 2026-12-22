/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonException, type JsonObject, JsonReader } from "@noldova/context.json";
import { ApprovalAsk, type ITurnListener } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, PlanStepStatus } from "@noldova/teamrun.protocol";

import { LocalChatTool } from "../../models/local-chat-tool.js";
import type { LocalToolCall } from "../../models/local-tool-call.js";
import { LocalToolResult } from "../../models/local-tool-result.js";
import { Resources } from "../../resources.js";
import { PlanDetails } from "../plan-details.js";
import { LocalResources } from "./local-resources.js";

export class LocalPlan {
  public static readonly updatePlan: string = "update_plan";
  private static readonly stepsField: string = "steps";
  private static readonly stepField: string = "step";
  private static readonly statusField: string = "status";
  private static readonly planField: string = "plan";
  private static readonly statuses: Readonly<Record<string, PlanStepStatus>> = {
    pending: PlanStepStatus.Pending,
    in_progress: PlanStepStatus.InProgress,
    completed: PlanStepStatus.Completed
  };
  private readonly listener: ITurnListener;
  private readonly signal: AbortSignal;
  private leaving: boolean = false;
  private replans: boolean = false;

  public constructor(listener: ITurnListener, signal: AbortSignal) {
    this.listener = listener;
    this.signal = signal;
  }

  public static definitions(planning: boolean): readonly LocalChatTool[] {
    const step: JsonObject = { type: "object", properties: { step: { type: "string" }, status: { type: "string", enum: Object.keys(LocalPlan.statuses) } },
      required: [LocalPlan.stepField, LocalPlan.statusField] };
    const update = new LocalChatTool(LocalPlan.updatePlan,
      "Shows the person your steps for work that takes several, as a checklist. Send every step each time one changes, with its status.",
      { type: "object", properties: { steps: { type: "array", items: step } }, required: [LocalPlan.stepsField] });
    return !planning ? [update] : [update, new LocalChatTool(LocalResources.submitPlan,
      "Hands in your plan for the person to approve, once it's complete. You can't change anything before they approve it.",
      { type: "object", properties: { plan: { type: "string", description: "The whole plan, in Markdown." } }, required: [LocalPlan.planField] })];
  }

  public static owns(name: string): boolean {
    return name === LocalPlan.updatePlan || name === LocalResources.submitPlan;
  }

  public async updateAsync(input: JsonObject): Promise<LocalToolResult> {
    try {
      const steps = JsonReader.fromValue(input).readObjectArray(LocalPlan.stepsField).map(t => PlanDetails.step(t.readString(LocalPlan.stepField),
        PlanDetails.statusOf(LocalPlan.statuses, t.hasField(LocalPlan.statusField) ? t.readValue(LocalPlan.statusField) : null, PlanStepStatus.Pending), null));
      if (steps.every(t => Object.isNull(t)))
        return LocalToolResult.failed(LocalResources.planStepsMissing);
      await this.listener.onDetailAsync(PlanDetails.detail(steps, undefined, Resources.planDetailId));
      return LocalToolResult.ok(LocalResources.planShown);
    }
    catch (error) {
      if (!(error instanceof JsonException))
        throw error;
      return LocalToolResult.failed(error.message);
    }
  }

  public planAgain(): void {
    this.replans = this.leaving;
  }

  public async reviewAsync(call: LocalToolCall, leave: () => void): Promise<boolean | null> {
    const text = call.input[LocalPlan.planField];
    const shown = PlanDetails.text(text);
    if (Object.isNull(shown))
      return null;
    await this.listener.onDetailAsync(shown);
    const choice = await this.listener.onApprovalRequested(new ApprovalAsk(call.id, ApprovalKind.Tool, LocalResources.submitPlan, shown.text,
      { tool: call.name, input: call.input }, [
        new ApprovalOption(Resources.acpApprovePlanOption, Resources.approvePlanLabel, ApprovalOutcome.Approved, ApprovalScope.Once),
        new ApprovalOption(Resources.acpKeepPlanningOption, Resources.keepPlanningLabel, ApprovalOutcome.Denied, ApprovalScope.Once)]), this.signal);
    const chosen = choice === Resources.acpApprovePlanOption;
    this.track(chosen);
    const approved = chosen && await this.listener.onPlanLeavingAsync?.() === true && !this.replans;
    await this.decideAsync(text, approved);
    const left = approved && await this.listener.onPlanLeavingAsync?.() === true && !this.replans;
    this.track(false);
    if (left)
      leave();
    else if (approved)
      await this.decideAsync(text, false);
    return left;
  }

  private track(leaving: boolean): void {
    this.leaving = leaving;
    this.replans = false;
  }

  private async decideAsync(text: unknown, approved: boolean): Promise<void> {
    const decided = PlanDetails.text(text, !approved, approved);
    if (!Object.isNull(decided))
      await this.listener.onDetailAsync(decided);
  }
}
