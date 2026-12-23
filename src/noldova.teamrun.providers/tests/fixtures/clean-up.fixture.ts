/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class CleanUp {
  public static async runAsync(...steps: readonly (() => unknown)[]): Promise<void> {
    const failures: unknown[] = [];
    for (const step of steps)
      try {
        await step();
      }
      catch (error) {
        failures.push(error);
      }
    CleanUp.report(failures);
  }

  public static stops(adapters: readonly Promise<unknown>[], clients: readonly Promise<unknown>[] = []): ReadonlyMap<string, Promise<unknown>> {
    return new Map([...adapters.map((t, index) => [`adapter ${index + 1}`, t] as const), ...clients.map((t, index) => [`client ${index + 1}`, t] as const)]);
  }

  public static report(failures: readonly unknown[]): void {
    if (failures.length > 1)
      throw new AggregateError(failures, failures.map(String).join("\n"));
    if (failures.length === 1)
      throw failures[0];
  }
}
