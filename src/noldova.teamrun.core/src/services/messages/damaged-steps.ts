/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { MessageDetail } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { StoredValues } from "./stored-values.js";

export class DamagedSteps {
  public static isDamaged(step: JsonValue): boolean {
    return StoredValues.isShortened(step) ? !StoredValues.isAsStored(step) : !DamagedSteps.isReadable(step);
  }

  public static wholeOf(step: JsonValue, data: ReadonlyMap<string, string>): JsonValue | null {
    const whole = StoredValues.wholeStepOf(step, data);
    return DamagedSteps.isReadable(whole) ? whole : null;
  }

  public static isSame(damaged: JsonValue, whole: JsonValue): boolean {
    return Resources.stepIdentityFields.filter(t => {
      const value = StoredValues.fieldOf(damaged, t);
      return !Object.isUndefined(value) && value !== StoredValues.fieldOf(whole, t);
    }).length <= 1;
  }

  private static isReadable(step: JsonValue): boolean {
    try {
      MessageDetail.fromJson(step);
      return true;
    }
    catch {
      return false;
    }
  }
}
