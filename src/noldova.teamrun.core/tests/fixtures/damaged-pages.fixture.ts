/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, openSync, readFileSync, writeSync } from "node:fs";
import { join } from "node:path";

import { SqlQuery } from "@noldova/context.data.sql";

import type { CoreHost } from "./core-host.fixture.js";
import type { MessageChangeHost } from "./message-change-host.fixture.js";
import { TestDatabase } from "./test-database.fixture.js";

export class DamagedPages {
  public static async breakAsync(host: CoreHost | MessageChangeHost, table: string, content: string | Uint8Array): Promise<void> {
    const connection = host.context.database.connection;
    await connection.queryAsync(new SqlQuery("PRAGMA wal_checkpoint(TRUNCATE)"));
    const leaves = await connection.queryAsync(new SqlQuery("SELECT pageno FROM dbstat WHERE name = ? AND pagetype = 'leaf'", [table]));
    const file = join(host.context.dataDirectory, TestDatabase.FILE_NAME);
    const bytes = readFileSync(file);
    const size = bytes.readUInt16BE(16);
    const hits = leaves.map(t => (t.readInteger("pageno") - 1) * size).filter(t => bytes.subarray(t, t + size).includes(content));
    if (hits.length === 0)
      throw new Error(`No page of ${table} holds the content.`);
    const handle = openSync(file, "r+");
    try {
      for (const start of hits)
        writeSync(handle, Buffer.alloc(size, 0xff), 0, size, start);
    }
    finally {
      closeSync(handle);
    }
    await connection.executeAsync(new SqlQuery("PRAGMA shrink_memory"));
  }
}
