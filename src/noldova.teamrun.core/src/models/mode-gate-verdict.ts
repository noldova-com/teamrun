/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalRefusal } from "@noldova/teamrun.protocol";

export class ModeGateVerdict {
  public readonly refusal: string | null;
  public readonly stops: boolean;
  public readonly refusalReason: ApprovalRefusal;
  public readonly generation: string;

  public constructor(refusal: string | null, stops: boolean, generation: string = String.empty, refusalReason: ApprovalRefusal = ApprovalRefusal.ModeChanged) {
    this.refusal = refusal;
    this.stops = stops;
    this.refusalReason = refusalReason;
    this.generation = generation;
  }
}
