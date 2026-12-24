/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DataRecord } from "@noldova/context.data";
import type { SqlConnection, SqlTransaction } from "@noldova/context.data.sql";

import { Resources } from "../resources.js";
import { StepPace } from "./step-pace.js";
import { StepSize } from "./step-size.js";

export abstract class SteppedWork {
  protected readonly connection: SqlConnection;
  private readonly pace: StepPace;

  public constructor(connection: SqlConnection, pace: StepPace = new StepPace()) {
    this.connection = connection;
    this.pace = pace;
  }

  public async runAsync(signal: AbortSignal): Promise<boolean> {
    const bytes = new StepSize(Resources.firstIndexStepBytes, Resources.indexStepBytes);
    while (!signal.aborted) {
      const started = performance.now();
      if (!await this.takeStepAsync(bytes.value))
        return true;
      const elapsed = performance.now() - started;
      bytes.update(elapsed);
      await this.pace.restAsync(elapsed, signal);
    }
    return false;
  }

  protected takeStepAsync(budget: number): Promise<boolean> {
    return this.connection.runInTransactionAsync(t => this.stepAsync(t, budget));
  }

  protected abstract stepAsync(transaction: SqlTransaction, budget: number): Promise<boolean>;

  protected static endOf(rows: readonly DataRecord[], budget: number): number | null {
    let end: number | null = null;
    let bytes = 0;
    for (const row of rows) {
      bytes += row.readInteger(Resources.bytesColumn);
      if (!Object.isNull(end) && bytes > budget)
        break;
      end = row.readInteger(Resources.idColumn);
    }
    return end;
  }
}
