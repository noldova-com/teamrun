/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { ReplyAction, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";

export class DatabaseDamage {
  public static isDamage(error: unknown): boolean {
    return error instanceof Error && "errcode" in error && Object.isNumber(error.errcode)
      && Resources.sqliteDamageCodes.includes(error.errcode % Resources.sqlitePrimaryCodes);
  }

  public static payloadOf(error: unknown): JsonObject | null {
    return DatabaseDamage.isDamage(error) ? { [ProtocolResources.actionField]: ReplyAction.RestoreBackup } : null;
  }

  public static async recoverAsync<T>(readAsync: () => Promise<T>, recoverAsync: (error: unknown) => Promise<T>): Promise<T> {
    try {
      return await readAsync();
    }
    catch (error) {
      if (!DatabaseDamage.isDamage(error))
        throw error;
      return await recoverAsync(error);
    }
  }
}
