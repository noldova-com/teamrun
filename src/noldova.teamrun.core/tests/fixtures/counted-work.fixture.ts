/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DataRecord, type DataValue } from "@noldova/context.data";
import type { SqlTransaction } from "@noldova/context.data.sql";
import { Resources, SteppedWork } from "@noldova/teamrun.core";

export class CountedWork extends SteppedWork {
  public readonly sizes: number[] = [];
  public readonly steps: string[] = [];
  public failure: Error | null = null;

  protected override async stepAsync(_: SqlTransaction, budget: number): Promise<boolean> {
    if (!Object.isNull(this.failure))
      throw this.failure;
    const first = this.steps.flatMap(t => t.split("-")).length;
    const end = SteppedWork.endOf(this.sizes.slice(first).map((t, index) => CountedWork.rowOf(first + index, t)), budget);
    if (Object.isNull(end))
      return false;
    this.steps.push(Array.from({ length: end - first + 1 }, (_, index) => first + index).join("-"));
    return true;
  }

  private static rowOf(id: number, bytes: number): DataRecord {
    return new DataRecord(new Map<string, DataValue>([["id", id], [Resources.bytesColumn, bytes]]));
  }
}
