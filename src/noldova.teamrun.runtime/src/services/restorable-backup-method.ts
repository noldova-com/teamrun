/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { IMethodHandler, IModuleDatabase } from "@noldova/desktop.runtime";

export class RestorableBackupMethod implements IMethodHandler {
  private readonly database: IModuleDatabase;

  public constructor(database: IModuleDatabase) {
    this.database = database;
  }

  public async handleAsync(): Promise<JsonValue> {
    const madeAt = await this.database.findRestorableAsync?.();
    return Object.isNullOrUndefined(madeAt) ? null : madeAt.toISOString();
  }
}
