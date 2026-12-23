/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { DatabaseSync } from "node:sqlite";

import "@noldova/context.core";
import { type IStoredContentSource, Resources as CoreResources } from "@noldova/teamrun.core";

export class BackupContents implements IStoredContentSource {
  private readonly database: DatabaseSync;

  public constructor(database: DatabaseSync) {
    this.database = database;
  }

  public read(hash: string): string | null {
    const data = this.database.prepare(CoreResources.selectMessageContentData).get(JSON.stringify([hash]))?.[CoreResources.dataColumn];
    return Object.isString(data) ? data : null;
  }
}
