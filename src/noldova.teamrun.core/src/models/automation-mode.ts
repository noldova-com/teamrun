/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { AutomationModes } from "./automation-modes.js";

export class AutomationMode {
  public readonly kind: string;
  public readonly id: string | null;
  public readonly level: number | null;
  public readonly name: string | null;

  public constructor(kind: string, id: string | null, level: number | null, name: string | null) {
    this.kind = kind;
    this.id = id;
    this.level = level;
    this.name = name;
  }

  public isSame(other: AutomationMode): boolean {
    return this.kind === other.kind && this.id === other.id && this.level === other.level;
  }

  public savedAgain(now: AutomationMode): AutomationMode {
    return this.isModeOf(now) && (Object.isNull(now.level) || this.isRaisedTo(now)) ? this : now;
  }

  public isRaisedTo(now: AutomationMode): boolean {
    return this.isModeOf(now) && AutomationModes.allowsMore(now.level, this.level);
  }

  private isModeOf(other: AutomationMode): boolean {
    return this.kind === other.kind && this.id === other.id;
  }
}
