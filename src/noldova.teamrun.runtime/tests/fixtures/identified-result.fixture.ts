/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";

export class IdentifiedResult {
  public readonly id: string;

  public constructor(id: string) {
    this.id = id;
  }

  public static fromJson(value: unknown): IdentifiedResult {
    return new IdentifiedResult(JsonReader.fromValue(value).readString("id"));
  }
}
