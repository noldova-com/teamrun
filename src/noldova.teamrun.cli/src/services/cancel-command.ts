/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { ChatIdParams, ChatStoppedReply, MethodName, Resources as ProtocolResources, SenderEnvironment } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class CancelCommand extends TeamRunCommand {
  public readonly name: string = Resources.cancelCommand;

  private readonly environment: Readonly<Record<string, string | undefined>>;

  public constructor(client: RuntimeClient, environment: Readonly<Record<string, string | undefined>>) {
    super(client);
    this.environment = environment;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const chatId = values.readText(Resources.chatIdValue);
    const stopped = await this.cancelAsync(chatId, signal);
    if (Object.isNull(stopped))
      return new CliCommandResult([], Resources.nothingWorking);
    return new CliCommandResult(stopped.map(t => t.toJson()), stopped.length === 0 ? Resources.nothingStopped : Resources.formatStopped(stopped));
  }

  private async cancelAsync(chatId: string, signal: AbortSignal): Promise<readonly ChatStoppedReply[] | null> {
    const token = SenderEnvironment.read(this.environment);
    const params = { ...new ChatIdParams(chatId).toJson(), ...Object.isNull(token) ? {} : { [ProtocolResources.senderTokenField]: token } };
    try {
      return await this.client.listAsync(MethodName.ChatCancel, params, signal, t => ChatStoppedReply.fromJson(t));
    }
    catch (error) {
      if (!RuntimeClient.isConflict(error))
        throw error;
      return null;
    }
  }
}
