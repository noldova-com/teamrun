/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PushedRepository } from "@noldova/teamrun.protocol";

export class PullRequestEnding {
  public readonly chatId: string | null;
  public readonly reopened: PushedRepository | null;

  public constructor(chatId: string | null, reopened: PushedRepository | null) {
    this.chatId = chatId;
    this.reopened = reopened;
  }
}
