/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class FoldGroup {
  public readonly name: string;
  public readonly build: (feed: OtherChatsFeed, details: readonly MessageDetail[]) => OtherChatsFeed;
  public readonly isLined: boolean;

  public constructor(name: string, build: (feed: OtherChatsFeed, details: readonly MessageDetail[]) => OtherChatsFeed, isLined: boolean = false) {
    this.name = name;
    this.build = build;
    this.isLined = isLined;
  }
}
