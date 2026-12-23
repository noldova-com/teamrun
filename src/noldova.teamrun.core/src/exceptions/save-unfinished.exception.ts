/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import { CoreException } from "./core.exception.js";

export class SaveUnfinishedException extends CoreException {
  public override readonly name: string = "SaveUnfinishedException";

  public constructor(reason: string) {
    super(Resources.formatSaveUnfinished(reason));
  }
}
