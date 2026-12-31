/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatPullRequest } from "./chat-pull-request";

export class OwnedPullRequests {
  public readonly teammateId: string;
  public readonly items: readonly ChatPullRequest[];

  public constructor(teammateId: string, items: readonly ChatPullRequest[]) {
    this.teammateId = teammateId;
    this.items = [...items];
  }
}
