/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { LocalResources } from "./local-resources.js";
import type { LocalThinking } from "./local-thinking.js";

export class ToolThinking {
  public static readonly claude: ToolThinking = new ToolThinking(LocalResources.claudeEfforts, LocalResources.highEffort);
  public static readonly codex: ToolThinking = new ToolThinking(LocalResources.codexEfforts, null);

  private readonly accepted: readonly string[];
  private readonly unasked: string | null;

  private constructor(accepted: readonly string[], unasked: string | null) {
    this.accepted = accepted;
    this.unasked = unasked;
  }

  public levelsOf(thinking: LocalThinking): readonly string[] {
    return thinking.efforts.filter(t => this.accepted.includes(t));
  }

  public recommendedOf(thinking: LocalThinking): string | null {
    return this.levelsOf(thinking).find(t => t === thinking.recommendedEffort) ?? null;
  }

  public configuredOf(thinking: LocalThinking): string | null {
    const levels = this.levelsOf(thinking);
    if (Object.isNull(this.unasked) || !Object.isNull(this.recommendedOf(thinking)))
      return null;
    return levels.find(t => t === this.unasked) ?? LocalResources.effortOrder.find(t => levels.includes(t)) ?? null;
  }

  public settle(thinking: LocalThinking, wanted: string | null): string | null {
    const levels = this.levelsOf(thinking);
    if (levels.length === 0 || !Object.isNull(wanted) && levels.includes(wanted))
      return wanted;
    return Object.isNull(this.unasked) ? null : this.recommendedOf(thinking) ?? this.configuredOf(thinking);
  }
}
