/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class WokenGroupCase {
  public readonly build: (feed: OtherChatsFeed) => OtherChatsFeed;
  public readonly replies: readonly string[];
  public readonly isOnLines: boolean;

  public constructor(build: (feed: OtherChatsFeed) => OtherChatsFeed, replies: readonly string[], isOnLines: boolean) {
    this.build = build;
    this.replies = replies;
    this.isOnLines = isOnLines;
  }
}
