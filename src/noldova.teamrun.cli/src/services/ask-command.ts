/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Readable } from "node:stream";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { CliCommandException, CliCommandResult, UsageException } from "@noldova/desktop.cli";
import { MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { AnswerSchema } from "./answer-schema.js";
import type { CommandCaller } from "./command-caller.js";
import { CommandInput } from "./command-input.js";
import type { CommandValues } from "./command-values.js";
import { RuntimeClient } from "./runtime-client.js";
import { TeamRunCommand } from "./teamrun-command.js";

export class AskCommand extends TeamRunCommand {
  public readonly name: string = Resources.askCommand;
  private readonly input: Readable;
  private readonly host: Pick<NodeJS.Process, "ppid" | "kill">;
  private readonly caller: CommandCaller;

  public constructor(client: RuntimeClient, input: Readable, host: Pick<NodeJS.Process, "ppid" | "kill">, caller: CommandCaller) {
    super(client);
    this.input = input;
    this.host = host;
    this.caller = caller;
  }

  protected async runAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    const parent = this.host.ppid;
    const caller = await this.caller.findAsync(parent, signal);
    const gone = new AbortController();
    const timer = setInterval(() => {
      if (this.host.ppid !== parent || !this.running(parent) || (caller !== parent && !this.running(caller)))
        gone.abort();
    }, Resources.callerCheckMilliseconds);
    try {
      return await this.askAsync(values, AbortSignal.any([signal, gone.signal]));
    }
    catch (error) {
      if (gone.signal.aborted)
        throw new CliCommandException(Resources.cancelledCode, Resources.questionCancelled);
      throw error;
    }
    finally {
      clearInterval(timer);
    }
  }

  private running(parent: number): boolean {
    try {
      return this.host.kill(parent, 0);
    }
    catch (error) {
      return error instanceof Error && "code" in error && error.code === "EPERM";
    }
  }

  private async askAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    if (values.readText(Resources.textValue) !== Resources.inputArgument)
      throw new UsageException(Resources.askInput);
    const schema = AnswerSchema.read(values.readOptionalText(Resources.schemaValue));
    const name = values.readText(Resources.teammateValue);
    const text = await CommandInput.readAsync(this.input, signal);
    signal.throwIfAborted();
    const teammates = await this.client.listTeammatesAsync(signal);
    const teammate = teammates.find(t => t.id === name) ?? RuntimeClient.findTeammate(teammates, name);
    signal.throwIfAborted();
    const answer = await this.client.requestAsync(MethodName.TeammateAsk, {
      [Resources.teammateIdField]: teammate.id, [Resources.textField]: text, ...Object.isNull(schema) ? {} : { [Resources.schemaValue]: schema.value }
    }, signal);
    signal.throwIfAborted();
    const reader = JsonReader.fromValue(answer);
    const error = reader.readOptionalString(Resources.errorField);
    const reply = reader.readString(Resources.textField);
    if (!Object.isUndefined(error))
      throw new CliCommandException(error, reply);
    schema?.check(reply);
    return new CliCommandResult(answer, reply);
  }
}
