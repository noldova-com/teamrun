/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { BackupContents } from "./backup-contents.js";
import { StoredValues } from "./stored-values.js";

export class MissingValues {
  public static get script(): string {
    return Resources.formatMissingValuesScript(import.meta.url);
  }

  public static *read(newer: string, older: string): Generator<string> {
    const database = new DatabaseSync(newer, { readOnly: true });
    try {
      const olderDatabase = new DatabaseSync(older, { readOnly: true });
      try {
        yield* MissingValues.compare(database, new BackupContents(olderDatabase));
      }
      finally {
        olderDatabase.close();
      }
    }
    finally {
      database.close();
    }
  }

  private static *compare(database: DatabaseSync, older: BackupContents): Generator<string> {
    const contents = new BackupContents(database);
    for (const row of database.prepare(Resources.selectMessageJson).iterate()) {
      const messageId = String(row[Resources.idColumn]);
      for (const [hash, kind] of StoredValues.kindsOf(String(row[Resources.jsonColumn])))
        if (!contents.hasStored(hash) && older.holds(messageId, hash))
          yield JSON.stringify({ [Resources.messageIdColumn]: messageId, [Resources.hashColumn]: hash, [ProtocolResources.kindField]: kind });
    }
  }
}
