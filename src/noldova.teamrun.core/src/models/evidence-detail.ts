/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { DetailKind } from "@noldova/teamrun.protocol";

export class EvidenceDetail {
  public readonly kind: DetailKind;
  public readonly text: string;
  public readonly payload: JsonObject;

  public constructor(kind: DetailKind, text: string, payload: JsonObject) {
    this.kind = kind;
    this.text = text;
    this.payload = payload;
  }
}
