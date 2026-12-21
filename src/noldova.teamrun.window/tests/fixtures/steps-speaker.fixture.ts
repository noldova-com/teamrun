/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepsSpeaker {
  public constructor(private readonly owner: string, private readonly replies: readonly string[], private readonly running: readonly string[],
    private readonly copied: string | null, private readonly stats: readonly string[],
    private readonly workedFor: string | null, private readonly ends: readonly string[]) {
  }

  public get text(): string {
    return [`${this.owner} speaks for ${StepsSpeaker.listed(this.replies)}`, `runs ${StepsSpeaker.listed(this.running)}`, `copies ${this.copied ?? "nothing"}`,
      `counts ${StepsSpeaker.listed(this.stats)}`,
      ...Object.isNull(this.workedFor) ? [] : [`worked for ${this.workedFor}`, `ended at ${StepsSpeaker.listed(this.ends)}`]].join(" | ");
  }

  private static listed(values: readonly string[]): string {
    return values.length === 0 ? "nothing" : values.join(", ");
  }
}
