/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";

export class MessageFold {
  public readonly details: readonly JsonValue[];
  public readonly length: number;
  public readonly message: JsonObject;
  public readonly steps: readonly JsonObject[];

  public constructor(message: JsonObject, details: readonly JsonValue[], steps: readonly JsonObject[], length: number) {
    this.details = details;
    this.length = length;
    this.message = message;
    this.steps = steps;
  }
}
