/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Chat, PersonFlag } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class OtherChatFlag {
  public readonly flag: PersonFlag;
  public readonly text: string;

  public constructor(flag: PersonFlag, title: string) {
    this.flag = flag;
    this.text = Resources.formatOtherChatFlag(title, flag.line);
  }

  public static of(flag: PersonFlag, chat: Chat | null): OtherChatFlag | null {
    return Object.isNull(chat) ? null : new OtherChatFlag(flag, chat.title);
  }
}
