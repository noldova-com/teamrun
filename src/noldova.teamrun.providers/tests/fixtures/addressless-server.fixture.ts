/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Server } from "node:http";
import type { AddressInfo } from "node:net";

export class AddresslessServer extends Server {
  public override address(): AddressInfo | string | null {
    return null;
  }
}
