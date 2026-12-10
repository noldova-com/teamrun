/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { CliCommandResult } from "@noldova/desktop.cli";
import { ContentRange, MessageContentReadParams, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class ReadContentCommand extends TeamRunCommand {
  public readonly name: string = Resources.readContentCommand;

  public constructor(client: RuntimeClient) {
    super(client);
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const offset = values.readOptionalInteger(Resources.offsetValue) ?? 0;
    const length = values.readOptionalInteger(Resources.lengthValue) ?? Resources.contentLength;
    const params = new MessageContentReadParams(values.readText(Resources.messageIdValue), values.readInteger(Resources.detailValue),
      values.readText(Resources.pathValue), offset);
    const range = ContentRange.fromJson(await this.client.requestAsync(MethodName.MessageContentRead, params.toJson(), signal));
    const shown = range.text.slice(0, Math.max(1, length));
    const read = shown.length === range.text.length ? range : new ContentRange(shown, offset + shown.length, false);
    return new CliCommandResult(read.toJson(), Resources.formatContentRange(read, offset));
  }
}
