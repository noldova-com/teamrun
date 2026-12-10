/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Server } from "node:http";

export class RefusingServer extends Server {
  public override listen(): this {
    queueMicrotask(() => this.emit("error", new Error("The port is taken.")));
    return this;
  }
}
