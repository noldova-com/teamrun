/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";

import type { JsonValue } from "@noldova/context.json";

export class LongValue {
  public readonly detail: number;
  public readonly path: readonly (string | number)[];
  public readonly value: string;
  public readonly head: JsonValue;
  public readonly isList: boolean;
  public readonly hash: string;

  public constructor(detail: number, path: readonly (string | number)[], value: string, head: JsonValue, isList: boolean) {
    this.detail = detail;
    this.path = path;
    this.value = value;
    this.head = head;
    this.isList = isList;
    this.hash = createHash("sha256").update(value).digest("hex");
  }
}
