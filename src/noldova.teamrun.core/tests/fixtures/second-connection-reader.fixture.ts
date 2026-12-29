/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import type { DataRecord } from "@noldova/context.data";
import type { SqlQuery } from "@noldova/context.data.sql";
import { DatabaseContext, type IBackgroundReader } from "@noldova/teamrun.core";

import { TestDatabase } from "./test-database.fixture.js";

export class SecondConnectionReader implements IBackgroundReader, AsyncDisposable {
  public readonly statements: string[] = [];
  public readonly counts: number[] = [];
  public readonly batches: (readonly DataRecord[])[] = [];
  public readonly signals: (AbortSignal | undefined)[] = [];
  private readonly context: DatabaseContext;
  private readonly afterRead: () => Promise<void>;

  public constructor(directory: string, afterRead: () => Promise<void> = () => Promise.resolve()) {
    this.context = DatabaseContext.attach(TestDatabase.options(join(directory, TestDatabase.FILE_NAME)), directory);
    this.afterRead = afterRead;
  }

  public async readAsync(query: SqlQuery, signal?: AbortSignal): Promise<readonly DataRecord[]> {
    this.statements.push(query.text);
    this.signals.push(signal);
    const records = await this.context.database.connection.queryAsync(query);
    this.counts.push(records.length);
    this.batches.push(records);
    await this.afterRead();
    signal?.throwIfAborted();
    return records;
  }

  public [Symbol.asyncDispose](): Promise<void> {
    return this.context[Symbol.asyncDispose]();
  }
}
