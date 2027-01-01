/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SqlConnection } from "@noldova/context.data.sql";
import { Resources } from "@noldova/teamrun.core";

import { StatementTrap } from "./statement-trap.fixture.js";

export class LookedUpChats implements Disposable {
  public readonly chatIds: string[] = [];
  private readonly trap: StatementTrap;

  public constructor(connection: SqlConnection) {
    this.trap = new StatementTrap(connection, t => {
      if (t.text === Resources.selectLackingCopies)
        this.chatIds.push(String(t.parameters[0]));
      return t;
    });
  }

  public [Symbol.dispose](): void {
    this.trap[Symbol.dispose]();
  }
}
