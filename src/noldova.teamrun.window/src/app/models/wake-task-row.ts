/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ToolCall } from "@noldova/ui.components.angular";

import type { WakeTask } from "./wake-task";

export class WakeTaskRow {
  public constructor(public readonly task: WakeTask, public readonly label: string, public readonly call: ToolCall | null) {
  }

  public get isOpenable(): boolean {
    return !String.isNullOrWhitespace(this.task.text);
  }
}
