/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

import type { ChatPullRequest } from "./chat-pull-request";
import type { SourceFailure } from "./source-failure";

export class WorkGroup {
  public readonly key: string;
  public readonly name: string;
  public readonly teammate: Teammate | null;
  public readonly items: readonly ChatPullRequest[];
  public readonly unread: readonly SourceFailure[];
  public readonly hints: readonly string[];

  public constructor(key: string, name: string, teammate: Teammate | null, items: readonly ChatPullRequest[], unread: readonly SourceFailure[],
    hints: readonly string[]) {
    this.key = key;
    this.name = name;
    this.teammate = teammate;
    this.items = [...items];
    this.unread = [...unread];
    this.hints = [...hints];
  }

  public get failing(): number {
    return this.items.filter(t => t.isFailing).length;
  }
}
