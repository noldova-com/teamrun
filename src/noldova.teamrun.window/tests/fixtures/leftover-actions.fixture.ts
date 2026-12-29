/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IBrowserCommands {
  triggerCommand: (command: string, args: unknown[], error?: Error) => Promise<unknown>;
}

interface IBrowserRunner {
  readonly commands: IBrowserCommands;
}

declare global {
  interface Window {
    readonly __vitest_browser_runner__: IBrowserRunner;
  }
}

export class LeftoverActions {
  private static readonly ACTIONS: ReadonlySet<string> = new Set(["click", "dblClick", "tripleClick", "wheel", "pointer", "type", "clear", "fill", "tab",
    "keyboard", "selectOptions", "dragAndDrop", "hover", "upload"].map(t => `__vitest_${t}`));

  private readonly commands: IBrowserCommands;
  private readonly send: IBrowserCommands["triggerCommand"];
  private readonly running: Set<Promise<unknown>> = new Set();
  private hasLeftovers: boolean = false;

  public constructor(commands: IBrowserCommands) {
    this.commands = commands;
    this.send = commands.triggerCommand;
    commands.triggerCommand = (command, args, error) => LeftoverActions.ACTIONS.has(command)
      ? this.actAsync(command, args, error) : this.send.call(commands, command, args, error);
  }

  public start(): void {
    this.hasLeftovers = false;
  }

  public async endAsync(hasTimedOut: boolean): Promise<void> {
    this.hasLeftovers = hasTimedOut || this.running.size > 0;
    await Promise.allSettled(this.running);
  }

  public release(): void {
    this.commands.triggerCommand = this.send;
  }

  private async actAsync(command: string, args: unknown[], error: Error | undefined): Promise<unknown> {
    if (this.hasLeftovers)
      throw new Error(`"${command}" came from a test that ran out of time, so it isn't sent to the next test's page.`);
    const action = this.send.call(this.commands, command, args, error);
    this.running.add(action);
    try {
      return await action;
    } finally {
      this.running.delete(action);
    }
  }
}
