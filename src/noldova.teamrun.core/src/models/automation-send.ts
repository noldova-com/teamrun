/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SenderAutomation } from "@noldova/teamrun.protocol";

export class AutomationSend {
  public readonly chatId: string;
  public readonly teammateId: string;
  public readonly text: string;
  public readonly name: string;
  public readonly automation: SenderAutomation;
  public readonly startsAnew: boolean;

  public constructor(chatId: string, teammateId: string, text: string, name: string, automation: SenderAutomation, startsAnew: boolean) {
    this.chatId = chatId;
    this.teammateId = teammateId;
    this.text = text;
    this.name = name;
    this.automation = automation;
    this.startsAnew = startsAnew;
  }
}
