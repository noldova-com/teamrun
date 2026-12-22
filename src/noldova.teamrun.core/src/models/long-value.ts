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
  public readonly text: string;
  public readonly head: JsonValue;
  public readonly hash: string;

  public constructor(detail: number, path: readonly (string | number)[], text: string, head: JsonValue) {
    this.detail = detail;
    this.path = path;
    this.text = text;
    this.head = head;
    this.hash = LongValue.hashOf(text);
  }

  public static hashOf(text: string | Uint8Array): string {
    return createHash("sha256").update(text).digest("hex");
  }
}
