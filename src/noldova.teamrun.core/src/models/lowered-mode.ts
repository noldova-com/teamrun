/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IProviderAdapter } from "../interfaces/i-provider-adapter.js";
import { Resources } from "../resources.js";
import { ModeLevels } from "./mode-levels.js";

export class LoweredMode {
  public readonly before: string;
  public readonly after: string;
  public readonly kind: string;

  private constructor(before: string, after: string, kind: string) {
    this.before = before;
    this.after = after;
    this.kind = kind;
  }

  public static of(source: IProviderAdapter, before: string | null, target: IProviderAdapter, after: string | null): LoweredMode | null {
    const had = source.modes.find(t => t.id === (before ?? source.defaultMode));
    const has = target.modes.find(t => t.id === (after ?? target.defaultMode));
    return Object.isUndefined(had) || Object.isUndefined(has) || ModeLevels.levelOf(target, has.id) >= ModeLevels.levelOf(source, had.id) ? null
      : new LoweredMode(had.name, has.name, target.descriptor.displayName);
  }

  public lineOf(teammate: string): string {
    return Resources.formatModeLoweredLine(teammate, this);
  }

  public answerOf(teammate: string): string {
    return Resources.formatModeLoweredAnswer(teammate, this);
  }
}
