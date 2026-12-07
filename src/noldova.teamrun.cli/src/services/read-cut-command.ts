/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { CutRange, MessageContentReadParams, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ReadCutCommand extends TeamRunCommand {
  public readonly name: string = Resources.readCutCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const offset = values.readOptionalInteger(Resources.offsetValue) ?? 0;
    const params = new MessageContentReadParams(values.readText(Resources.messageIdValue), values.readInteger(Resources.detailValue),
      values.readText(Resources.pathValue), offset);
    const range = CutRange.fromJson(await this.client.requestAsync(MethodName.MessageCutRead, params.toJson(), signal));
    const read = Array.isArray(range.value) ? range.value.length : Object.isObject(range.value) ? Object.keys(range.value).length : 0;
    return new CliCommandResult(range.toJson(), Resources.formatCutRange(range, offset, read));
  }
}
