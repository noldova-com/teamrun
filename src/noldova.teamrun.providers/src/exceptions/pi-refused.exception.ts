/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PiRpcException } from "./pi-rpc.exception.js";

export class PiRefusedException extends PiRpcException {
  public override readonly name: string = "PiRefusedException";
}
