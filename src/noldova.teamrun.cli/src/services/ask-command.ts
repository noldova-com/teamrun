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
import { MethodName, TeammateName } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";
import { AnswerSchema } from "./answer-schema.js";
import type { CommandCaller } from "./command-caller.js";
import { CommandInput } from "./command-input.js";
import type { CommandValues } from "./command-values.js";
import type { RuntimeClient } from "./runtime-client.js";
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

  private async teammateIdAsync(name: string, signal: AbortSignal): Promise<string> {
    const teammates = await this.client.listTeammatesAsync(signal);
    const teammate = teammates.find(t => t.id === name) ?? teammates.find(t => TeammateName.key(t.name) === TeammateName.key(name));
    if (Object.isUndefined(teammate))
      throw new CliCommandException(Resources.askTeammateMissingCode, Resources.askTeammateMissing);
    return teammate.id;
  }

  private async askAsync(values: CommandValues, signal: AbortSignal): Promise<CliCommandResult> {
    if (values.readText(Resources.textValue) !== Resources.inputArgument)
      throw new UsageException(Resources.askInput);
    const schema = AnswerSchema.read(values.readOptionalText(Resources.schemaValue));
    const name = values.readOptionalText(Resources.teammateValue);
    const provider = values.readOptionalText(Resources.providerValue);
    const model = values.readOptionalText(Resources.modelValue);
    const effort = values.readOptionalText(Resources.effortValue);
    if (Object.isNull(name) === Object.isNull(provider) || Object.isNull(provider) && !Object.isNull(model)
      || Object.isNull(model) && !Object.isNull(effort))
      throw new UsageException(Resources.askChoice);
    const text = await CommandInput.readAsync(this.input, signal);
    signal.throwIfAborted();
    const target = Object.isNull(name)
      ? TeamRunCommand.reported({ [Resources.providerIdValue]: provider, [Resources.modelField]: model, [Resources.effortField]: effort })
      : { [Resources.teammateIdField]: await this.teammateIdAsync(name, signal) };
    signal.throwIfAborted();
    const answer = await this.client.requestAsync(Object.isNull(name) ? MethodName.ModelAsk : MethodName.TeammateAsk, {
      ...target, [Resources.textField]: text, ...Object.isNull(schema) ? {} : { [Resources.schemaValue]: schema.value }
    }, signal);
    signal.throwIfAborted();
    const reader = JsonReader.fromValue(answer);
    const error = reader.readOptionalString(Resources.errorField);
    const reply = reader.readString(Resources.textField);
    if (!Object.isUndefined(error)) {
      const reset = reader.readOptionalString(Resources.resetsAtField);
      throw new CliCommandException(error, reply, Object.isUndefined(reset) ? null : { [Resources.resetsAtField]: reset });
    }
    schema?.check(reply);
    return new CliCommandResult(answer, reply);
  }
}
