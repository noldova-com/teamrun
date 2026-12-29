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
  public readonly closestOf: string | null;

  private constructor(before: string, after: string, closestOf: string | null) {
    this.before = before;
    this.after = after;
    this.closestOf = closestOf;
  }

  public static of(source: IProviderAdapter, before: string | null, target: IProviderAdapter, after: string | null,
    isTranslated: boolean): LoweredMode | null {
    const had = source.modes.find(t => t.id === (before ?? source.defaultMode));
    const has = target.modes.find(t => t.id === (after ?? target.defaultMode));
    if (Object.isUndefined(has) || Object.isUndefined(had) && !source.descriptor.learnsModes)
      return null;
    const level = ModeLevels.levelOf(source, before);
    if (ModeLevels.levelOf(target, has.id) >= (Object.isUndefined(had) ? Resources.handOffUnrestrictedLevel : level))
      return null;
    const isClosest = isTranslated && source !== target && ModeLevels.translate(target, level) === has.id;
    return new LoweredMode(had?.name ?? before ?? Resources.unlistedDefaultMode, has.name, isClosest ? target.descriptor.displayName : null);
  }

  public lineOf(teammate: string): string {
    return Resources.formatModeLoweredLine(teammate, this);
  }

  public answerOf(teammate: string): string {
    return Resources.formatModeLoweredAnswer(teammate, this);
  }

  public chatAnswerOf(teammate: string): string {
    return Resources.formatChatModeLoweredAnswer(teammate, this);
  }
}
