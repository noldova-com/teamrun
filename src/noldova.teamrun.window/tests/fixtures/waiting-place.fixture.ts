/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class WaitingPlace {
  public constructor(public readonly isLastTextOnly: boolean, public readonly opener: string, public readonly build: (feed: OtherChatsFeed) => OtherChatsFeed) {
  }
}
