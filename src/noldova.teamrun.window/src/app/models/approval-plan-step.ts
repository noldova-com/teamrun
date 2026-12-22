/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";

import { UnseenCharacters } from "./unseen-characters";

export class ApprovalPlanStep {
  public readonly text: string;
  public readonly details: string | null;
  public readonly state: string | null;
  public readonly steps: readonly ApprovalPlanStep[];

  private constructor(text: string, details: string | null, state: string | null, steps: readonly ApprovalPlanStep[]) {
    this.text = UnseenCharacters.escape(text);
    this.details = Object.isNull(details) ? null : UnseenCharacters.escape(details);
    this.state = Object.isNull(state) ? null : UnseenCharacters.escapeName(state);
    this.steps = steps;
  }

  public static listOf(value: JsonValue | undefined): readonly ApprovalPlanStep[] {
    if (!Array.isArray(value))
      return [];
    const steps = value.map(t => ApprovalPlanStep.of(t)).filter(t => !Object.isNull(t));
    return steps.length === value.length ? steps : [];
  }

  private static of(value: JsonValue): ApprovalPlanStep | null {
    if (!ApprovalPlanStep.isObject(value))
      return null;
    const { text, details = null, state = null, steps = [], ...rest } = value;
    const inner = ApprovalPlanStep.listOf(steps);
    const isWhole = Array.isArray(steps) && inner.length === steps.length && Object.keys(rest).length === 0;
    return isWhole && Object.isString(text) && ApprovalPlanStep.isTextOrNull(details) && ApprovalPlanStep.isTextOrNull(state)
      ? new ApprovalPlanStep(text, details, state, inner) : null;
  }

  private static isTextOrNull(value: JsonValue): value is string | null {
    return Object.isNull(value) || Object.isString(value);
  }

  private static isObject(value: JsonValue): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
