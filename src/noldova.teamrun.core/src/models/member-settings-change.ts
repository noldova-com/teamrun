/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMember, Message } from "@noldova/teamrun.protocol";

export class MemberSettingsChange {
  public readonly member: ChatMember;
  public readonly line: Message | null;

  public constructor(member: ChatMember, line: Message | null) {
    this.member = member;
    this.line = line;
  }
}
