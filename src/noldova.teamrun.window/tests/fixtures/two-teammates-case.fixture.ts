/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class TwoTeammatesCase {
  public constructor(public readonly build: (feed: OtherChatsFeed) => OtherChatsFeed, public readonly replies: readonly string[],
    public readonly named: readonly string[], public readonly lined: readonly string[]) {
  }
}
