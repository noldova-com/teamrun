/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BoundedCommand } from "./bounded-command.ts";

export class StopFailure {
  public static readonly PS_LIMIT: number = 5_000;
  private static readonly PS: string = "ps";

  public static of(error: unknown, details: () => string): Error {
    return new Error(`${StopFailure.messageOf(error)}\n${StopFailure.read(details)}`, { cause: error });
  }

  public static groupsOf(pids: readonly number[], command: string = StopFailure.PS): string {
    if (process.platform === "win32")
      return "Process groups aren't read on Windows.";
    const listed = BoundedCommand.run(command, ["-o", "pid=,pgid=,tpgid=,stat=,ucomm=", "-p", pids.join(",")], { encoding: "utf8", env: { ...process.env, LC_ALL: "C" } }, StopFailure.PS_LIMIT);
    const shown = (listed.stdout ?? "").trim() || (listed.stderr ?? "").trim() || (listed.error?.message ?? `${command} printed nothing.`);
    return `Processes (pid, group, terminal's foreground group, state, name):\n${shown}`;
  }

  private static read(details: () => string): string {
    try {
      return details();
    }
    catch (error: unknown) {
      return `The details couldn't be read: ${StopFailure.messageOf(error)}`;
    }
  }

  private static messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
