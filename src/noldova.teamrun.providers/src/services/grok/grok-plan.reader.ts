/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";

import type { IAcpPlanReader } from "../../interfaces/i-acp-plan.reader.js";
import { AcpPlan } from "../../models/acp-plan.js";
import { Resources } from "../../resources.js";
import { PlanDetails } from "../plan-details.js";

export class GrokPlanReader implements IAcpPlanReader {
  public readonly methods: readonly string[] = Resources.xaiExitPlanModeMethods;
  public readonly nativeKind: string = Resources.xaiExitPlanModeTool;
  public readonly leavesPlan: boolean = true;

  public read(params: JsonReader): AcpPlan | null {
    const request = params.toJson();
    const text = request[Resources.xaiPlanContentField];
    return Object.isString(text) && !String.isNullOrWhitespace(text) ? new AcpPlan(text, [], PlanDetails.further(request, Resources.planRequestOwnFields)) : null;
  }

  public reply(_params: JsonReader, approved: boolean | null): JsonObject {
    return { [Resources.xaiOutcomeField]: approved === true ? Resources.xaiApprovedOutcome : Resources.acpCancelled };
  }
}
