/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class StepLimitRun {
  public readonly queries: number;
  public readonly limit: number | null;
  public readonly resumed: string | null;
  public readonly notes: string;

  public constructor(queries: number, limit: number | null, resumed: string | null, notes: string) {
    this.queries = queries;
    this.limit = limit;
    this.resumed = resumed;
    this.notes = notes;
  }
}
