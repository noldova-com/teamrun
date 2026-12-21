/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class MarkerCase {
  public readonly name: string;
  public readonly build: (feed: OtherChatsFeed, marked: readonly MessageDetail[]) => OtherChatsFeed;
  public readonly earlier: readonly string[];
  public readonly shown: readonly string[];

  public constructor(name: string, build: (feed: OtherChatsFeed, marked: readonly MessageDetail[]) => OtherChatsFeed, earlier: readonly string[],
    shown: readonly string[]) {
    this.name = name;
    this.build = build;
    this.earlier = earlier;
    this.shown = shown;
  }
}
