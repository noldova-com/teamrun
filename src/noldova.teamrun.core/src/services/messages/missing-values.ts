/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { BackupContents } from "./backup-contents.js";
import { DamagedSteps } from "./damaged-steps.js";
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
      const json = String(row[Resources.jsonColumn]);
      for (const [hash, kind] of StoredValues.kindsOf(json))
        if (!contents.hasStored(hash) && older.holds(messageId, hash))
          yield JSON.stringify({ [Resources.messageIdColumn]: messageId, [Resources.hashColumn]: hash, [ProtocolResources.kindField]: kind });
      if (!older.hasSameMessage(messageId, json))
        yield* MissingValues.compareSteps(messageId, StoredValues.stepsOf(json), older);
    }
  }

  private static *compareSteps(messageId: string, steps: readonly JsonValue[], older: BackupContents): Generator<string> {
    for (const [place, step] of steps.entries())
      if (DamagedSteps.isDamaged(step)) {
        const whole = older.readStep(messageId, place);
        if (!Object.isNull(whole) && DamagedSteps.isSame(step, whole))
          yield JSON.stringify({
            [Resources.messageIdColumn]: messageId, [Resources.stepField]: place,
            [ProtocolResources.kindField]: String(StoredValues.fieldOf(whole, ProtocolResources.kindField))
          });
      }
  }
}
