/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ToolResult } from "@noldova/desktop.runtime";
import { CreatedPullRequests } from "@noldova/teamrun.runtime";

export class AwaitedCreatedPullRequests extends CreatedPullRequests {
  public readonly keeping: Promise<void>[] = [];

  public override keepAsync(chatId: string, teammateId: string | null, result: ToolResult): Promise<void> {
    const keeping = super.keepAsync(chatId, teammateId, result);
    this.keeping.push(keeping);
    return keeping;
  }
}
