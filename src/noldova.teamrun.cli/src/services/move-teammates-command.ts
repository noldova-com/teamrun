/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CliCommandResult, UsageException } from "@noldova/desktop.cli";
import { MethodName, Resources as ProtocolResources, TeammateMoveResult, TeammateMoveToParams } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class MoveTeammatesCommand extends TeamRunCommand {
  public readonly name: string = Resources.moveTeammatesCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const teammateIds = values.readList(Resources.teammateIdsValue);
    const chatId = values.readOptionalText(Resources.chatValue);
    if (Object.isNull(chatId) && teammateIds.length === 0)
      throw new UsageException(ProtocolResources.teammateMoveUnnamed);
    const model = values.readOptionalText(Resources.modelValue) ?? undefined;
    const params = new TeammateMoveToParams(teammateIds, chatId, values.readText(Resources.providerIdValue), model);
    const moves = await this.client.listAsync(MethodName.TeammateMoveTo, params.toJson(), signal, t => TeammateMoveResult.fromJson(t));
    return new CliCommandResult(moves.map(t => t.toJson()), moves.map(t => t.message).join(Resources.lineSeparator));
  }
}
