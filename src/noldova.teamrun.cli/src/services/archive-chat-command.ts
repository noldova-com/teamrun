/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { ChatArchiveParams, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ArchiveChatCommand extends TeamRunCommand {
  public readonly name: string = Resources.archiveChatCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const chatId = values.readText(Resources.chatIdValue);
    const params = new ChatArchiveParams(chatId, values.isSet(Resources.anywayValue));
    await this.client.requestAsync(MethodName.ChatArchive, params.toJson(), signal);
    return new CliCommandResult(null, Resources.formatChatArchived(chatId));
  }
}
