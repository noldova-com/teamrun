/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CliCommandResult } from "@noldova/desktop.cli";
import { Chat, ChatCreateParams, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class NewChatCommand extends TeamRunCommand {
  public readonly name: string = Resources.newChatCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const name = values.readOptionalText(Resources.teammateValue);
    const teammateId = Object.isNull(name) ? null : RuntimeClient.findTeammate(await this.client.listTeammatesAsync(signal), name).id;
    const params = new ChatCreateParams(values.readOptionalText(Resources.projectIdValue), values.readOptionalText(Resources.titleValue), teammateId);
    const chat = Chat.fromJson(await this.client.requestAsync(MethodName.ChatCreate, params.toJson(), signal));
    return new CliCommandResult(chat.toJson(), Resources.formatChatStarted(chat));
  }
}
