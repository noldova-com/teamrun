/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class TimedId {
  public static timeOf(id: string): string | null {
    const [, high, low] = Resources.timedIdPattern.exec(id) ?? [];
    return Object.isUndefined(high) || Object.isUndefined(low) ? null : new Date(Number.parseInt(`${high}${low}`, 16)).toISOString();
  }
}
