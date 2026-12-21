/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class LastTextCase {
  public readonly name: string;
  public readonly build: (feed: OtherChatsFeed) => OtherChatsFeed;
  public readonly last: number;
  public readonly isOnLine: boolean;

  public constructor(name: string, build: (feed: OtherChatsFeed) => OtherChatsFeed, last: number, isOnLine: boolean) {
    this.name = name;
    this.build = build;
    this.last = last;
    this.isOnLine = isOnLine;
  }
}
