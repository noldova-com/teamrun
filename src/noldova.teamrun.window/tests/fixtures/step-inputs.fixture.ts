/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolCall, ToolCallComponent, ToolCallViews } from "@noldova/ui.components.angular";

export class StepInputs {
  public readonly call: ToolCall;
  public readonly views: ToolCallViews;
  public readonly titles: ReadonlyMap<string, string>;

  public constructor(step: ToolCallComponent) {
    this.call = step.call();
    this.views = step.views();
    this.titles = step.shownTitles();
  }
}
