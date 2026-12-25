/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import { CoreException } from "./core.exception.js";

export class HeldDatabaseException extends CoreException {
  public override readonly name: string = "HeldDatabaseException";

  public constructor() {
    super(Resources.heldDatabaseRefused);
  }
}
