/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ChatMember } from "@noldova/teamrun.protocol";

import type { PlacedMessage } from "./placed-message.js";

export class MemberSettingsChange {
  public readonly member: ChatMember;
  public readonly line: PlacedMessage | null;

  public constructor(member: ChatMember, line: PlacedMessage | null) {
    this.member = member;
    this.line = line;
  }
}
