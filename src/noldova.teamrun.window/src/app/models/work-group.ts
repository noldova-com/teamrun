/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Teammate } from "@noldova/teamrun.protocol";

import type { ChatPullRequest } from "./chat-pull-request";
import type { NumberedPullRequest } from "./numbered-pull-request";
import type { SourceFailure } from "./source-failure";

export class WorkGroup {
  public readonly key: string;
  public readonly name: string;
  public readonly teammate: Teammate | null;
  public readonly isChat: boolean;
  public readonly items: readonly ChatPullRequest[];
  public readonly numbered: readonly NumberedPullRequest[];
  public readonly unread: readonly SourceFailure[];
  public readonly isPending: boolean;

  public constructor(key: string, name: string, teammate: Teammate | null, isChat: boolean, items: readonly ChatPullRequest[],
    numbered: readonly NumberedPullRequest[], unread: readonly SourceFailure[], isPending: boolean) {
    this.key = key;
    this.name = name;
    this.teammate = teammate;
    this.isChat = isChat;
    this.items = [...items];
    this.numbered = [...numbered];
    this.unread = [...unread];
    this.isPending = isPending;
  }

  public get total(): number {
    return this.items.length + this.numbered.length;
  }

  public get failing(): number {
    return this.items.filter(t => t.isFailing).length;
  }
}
