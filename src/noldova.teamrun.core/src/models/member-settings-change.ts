/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ConversationMember, Message } from "@noldova/teamrun.protocol";

export class MemberSettingsChange {
  public readonly member: ConversationMember;
  public readonly line: Message;

  public constructor(member: ConversationMember, line: Message) {
    this.member = member;
    this.line = line;
  }
}
