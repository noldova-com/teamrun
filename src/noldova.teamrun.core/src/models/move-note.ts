/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";

export class MoveNote {
  public readonly text: string;
  public readonly session: string;
  public readonly full: string | null;
  public readonly resetsAt: string | null;

  public constructor(text: string, session: string, full: string | null, resetsAt: string | null) {
    this.text = text;
    this.session = session;
    this.full = full;
    this.resetsAt = resetsAt;
  }

  public toJson(): JsonObject {
    return { source: Resources.sustainSource, [Resources.sustainSessionField]: this.session,
      ...Object.isNull(this.full) || Object.isNull(this.resetsAt) ? {}
        : { [Resources.sustainFullField]: this.full, [Resources.sustainResetsAtField]: this.resetsAt } };
  }
}
