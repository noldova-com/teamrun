/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";

import { Resources } from "../resources.js";

export class LastingWork {
  public readonly key: string;
  public readonly description: string;
  public readonly stop: (() => Promise<void>) | null;

  public constructor(key: string, description: string, stop: (() => Promise<void>) | null = null) {
    ArgumentException.throwIfNullOrWhitespace(key, Resources.keyParameterName);
    ArgumentException.throwIfNullOrWhitespace(description, Resources.descriptionParameterName);

    this.key = key;
    this.description = description;
    this.stop = stop;
  }
}
