/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class CutPartCase {
  public readonly name: string;
  public readonly part: string;
  public readonly fill: () => OtherChatsFeed;
  public readonly hasNote: boolean;

  public constructor(name: string, part: string, fill: () => OtherChatsFeed, hasNote: boolean = false) {
    this.name = name;
    this.part = part;
    this.fill = fill;
    this.hasNote = hasNote;
  }
}
