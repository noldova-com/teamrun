/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MigrationBuilder } from "@noldova/context.data.sql";
import { MessageFactsMigration } from "@noldova/teamrun.core";

export class StoppedFactsMigration extends MessageFactsMigration {
  public override apply(builder: MigrationBuilder): void {
    super.apply(builder);
    builder.executeSql("INSERT INTO nowhere (id) VALUES (1)");
  }
}
