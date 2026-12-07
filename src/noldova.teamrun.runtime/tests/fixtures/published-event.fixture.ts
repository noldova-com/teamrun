/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

export class PublishedEvent {
  public readonly name: string;
  public readonly payload: JsonValue;

  public constructor(name: string, payload: JsonValue) {
    this.name = name;
    this.payload = payload;
  }
}
