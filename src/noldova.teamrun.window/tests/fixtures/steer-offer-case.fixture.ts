/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class SteerOfferCase {
  public readonly name: string;
  public readonly index: number;
  public readonly facts: JsonObject;
  public readonly steers: number;
  public readonly removes: number;

  public constructor(name: string, index: number, facts: JsonObject, steers: number, removes: number = 2) {
    this.name = name;
    this.index = index;
    this.facts = facts;
    this.steers = steers;
    this.removes = removes;
  }
}
