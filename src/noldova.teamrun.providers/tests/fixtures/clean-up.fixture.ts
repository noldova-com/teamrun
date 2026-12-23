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

  public static async allAsync(works: readonly Promise<unknown>[]): Promise<void> {
    const outcomes = await Promise.allSettled(works);
    CleanUp.report(outcomes.filter(t => t.status === "rejected").map((t): unknown => t.reason));
  }

  private static report(failures: readonly unknown[]): void {
    if (failures.length > 1)
      throw new AggregateError(failures, failures.map(String).join("\n"));
    if (failures.length === 1)
      throw failures[0];
  }
}
