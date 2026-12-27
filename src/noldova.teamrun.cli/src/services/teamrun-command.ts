/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import type { CliCommandResult, ICliCommandConsole, ICliCommandHandler } from "@noldova/desktop.cli";
import { Message, MessageDetailsPageParams, MethodName } from "@noldova/teamrun.protocol";

import { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";

export abstract class TeamRunCommand implements ICliCommandHandler {
  protected readonly client: RuntimeClient;

  public abstract readonly name: string;

  protected constructor(client: RuntimeClient) {
    this.client = client;
  }

  public handleAsync(values: Readonly<Record<string, JsonValue>>, signal: AbortSignal, console: ICliCommandConsole): Promise<CliCommandResult> {
    return this.runAsync(new CommandValues(values), signal, console);
  }

  protected abstract runAsync(values: CommandValues, signal: AbortSignal, console: ICliCommandConsole): Promise<CliCommandResult>;

  protected async readRestAsync(message: Message, signal: AbortSignal, shortensSteps: boolean = false): Promise<Message> {
    let details = message.details;
    for (let read = message; read.hasEarlierDetails;) {
      const first = details.at(0);
      const params = new MessageDetailsPageParams(message.id, Object.isUndefined(first) ? null : first.sequence, shortensSteps);
      const page = await this.client.requestAsync(MethodName.MessageDetailsPage, params.toJson(), signal);
      if (Object.isNull(page))
        break;
      read = Message.fromJson(page);
      details = [...read.details, ...details];
    }
    return message.withDetails(details);
  }

  protected static reported(values: Readonly<Record<string, JsonValue | undefined>>): JsonObject {
    return Object.fromEntries(Object.entries(values).filter((t): t is [string, JsonValue] => !Object.isNullOrUndefined(t[1])));
  }
}
