/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { HandoverForm } from "../../enums/handover-form.js";
import { Resources } from "../../resources.js";
import { Handover } from "./handover.js";

export class HandoverStep {
  public readonly sequence: number;
  public readonly said: string | null;
  public readonly ran: string | null;
  public readonly result: string | null;

  public constructor(sequence: number, said: string | null, ran: string | null = null, result: string | null = null) {
    this.sequence = sequence;
    this.said = said;
    this.ran = ran;
    this.result = result;
  }

  public get isCut(): boolean {
    return !Object.isNull(this.result) && Handover.isLong(this.result);
  }

  public textOf(form: HandoverForm, message: number, edits: ReadonlyMap<string, string>): string {
    return [this.said, this.ran, Object.isNull(this.result) ? null : HandoverStep.resultOf(this.result, form, message, edits)]
      .filter(t => Object.isString(t)).join(Resources.lineSeparator);
  }

  private static resultOf(result: string, form: HandoverForm, message: number, edits: ReadonlyMap<string, string>): string {
    if (form === HandoverForm.Whole)
      return result;
    return form === HandoverForm.Cut ? Handover.cut(result, message, edits) : Handover.endingOf(result);
  }
}
