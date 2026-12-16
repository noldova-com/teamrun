/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatPullRequest } from "./chat-pull-request";
import type { NumberedPullRequest } from "./numbered-pull-request";

export class PullRequestSection {
  public readonly heading: string;
  public readonly items: readonly ChatPullRequest[];
  public readonly numbered: readonly NumberedPullRequest[];

  public constructor(heading: string, items: readonly ChatPullRequest[], numbered: readonly NumberedPullRequest[] = []) {
    this.heading = heading;
    this.items = [...items];
    this.numbered = [...numbered];
  }
}
