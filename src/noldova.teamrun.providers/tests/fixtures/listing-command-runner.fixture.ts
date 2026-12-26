/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { CommandResult, CommandRunner, NodeProcessStarter, ProcessTerminator, type ProcessCommand } from "@noldova/teamrun.providers";

export class ListingCommandRunner extends CommandRunner {
  private readonly listings: readonly (string | CommandResult | null)[];
  private readonly then: CommandRunner | null;
  private readonly refusal: unknown;
  private readonly timedOut: boolean;

  public readonly commands: ProcessCommand[] = [];
  public readonly timeouts: number[] = [];
  public readonly outputs: string[] = [];
  public calls: number = 0;
  public paused: boolean = false;

  public constructor(listings: readonly (string | CommandResult | null)[], then: CommandRunner | null = null,
    refusal: unknown = new Error("The listing failed."), timedOut: boolean = false) {
    super(new NodeProcessStarter(new ProcessTerminator(process.platform)));
    this.listings = listings;
    this.then = then;
    this.refusal = refusal;
    this.timedOut = timedOut;
  }

  public override get isPaused(): boolean {
    return this.paused;
  }

  public override run(command: ProcessCommand, environment: NodeJS.ProcessEnv, timeoutMilliseconds: number): Promise<CommandResult> {
    this.commands.push(command);
    this.timeouts.push(timeoutMilliseconds);
    if (this.calls >= this.listings.length && !Object.isNull(this.then)) {
      this.calls++;
      return this.then.run(command, environment, timeoutMilliseconds).then(t => {
        this.outputs.push(t.stdout);
        return t;
      });
    }
    const listing = this.listings[Math.min(this.calls++, this.listings.length - 1)]!;
    if (listing instanceof CommandResult)
      return Promise.resolve(listing);
    return Object.isNull(listing) ? Promise.reject(this.refusal) : Promise.resolve(new CommandResult(0, null, listing, "", this.timedOut));
  }
}
