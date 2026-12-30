/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { OtherChatsFeed } from "./other-chats-feed.fixture";

export class FollowingCase {
  private static readonly box: string = "nol-message.nol-message-bubble .nol-message-content";

  public readonly name: string;
  public readonly more: string;
  public readonly selector: string;
  public readonly fill: (feed: OtherChatsFeed) => void;

  private constructor(name: string, more: string, selector: string, fill: (feed: OtherChatsFeed) => void) {
    this.name = name;
    this.more = more;
    this.selector = selector;
    this.fill = fill;
  }

  public static get all(): readonly FollowingCase[] {
    return [
      new FollowingCase("a reply", "0px", ".nol-message-gutter > .nol-message-avatar", t => t.reply("Done.", 1)),
      new FollowingCase("another sent message", "var(--nol-space-2)", FollowingCase.box, t => t.own("Then the rest.", 0).own("And the docs.", 1)),
      new FollowingCase("another sent message, later", "var(--nol-space-2)", FollowingCase.box, t => t.own("Then the rest.", 45))
    ];
  }

  public get isBox(): boolean {
    return this.selector === FollowingCase.box;
  }
}
