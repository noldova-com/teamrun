/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import type { LastingWorkKind } from "../enums/lasting-work-kind.js";
import { Resources } from "../resources.js";

export class LastingWork {
  public readonly kind: LastingWorkKind;
  public readonly key: string;
  public readonly description: string;
  public readonly stop: (() => Promise<void>) | null;

  public constructor(kind: LastingWorkKind, key: string, description: string, stop: (() => Promise<void>) | null = null) {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.keyParameterName);
    ArgumentException.throwIfNullOrWhitespace(description, Resources.descriptionParameterName);

    this.kind = kind;
    this.key = key;
    this.description = description;
    this.stop = stop;
  }
}
