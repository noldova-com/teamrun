/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type IEventListener, type ILog, Resources as CoreResources } from "@noldova/teamrun.core";
import { ChatIdParams, type Event, EventName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import type { RuntimeTerminalOwners } from "@noldova/terminal.protocol";

import { Resources } from "../resources.js";

export class ChatTerminalsCloser implements IEventListener {
  private readonly owners: () => RuntimeTerminalOwners;
  private readonly log: ILog;

  public constructor(owners: () => RuntimeTerminalOwners, log: ILog) {
    this.owners = owners;
    this.log = log;
  }

  public onEvent(event: Event): void {
    if (event.name === EventName.ChatDeleted)
      void this.closeAsync(ChatIdParams.fromJson(event.payload).chatId);
  }

  private async closeAsync(chatId: string): Promise<void> {
    try {
      await this.owners().closeAsync(`${ProtocolResources.chatTerminalOwnerPrefix}${chatId}`);
    }
    catch (error) {
      this.log.write(Resources.formatChatTerminalsNotClosed(chatId, CoreResources.formatFailureKind(error)));
    }
  }
}
