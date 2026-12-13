/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";
import { WindowException } from "./window.exception";

export class ContentReadStalledException extends WindowException {
  public override readonly name: string = "ContentReadStalledException";

  public constructor(path: string, offset: number) {
    super(Resources.formatContentReadStalled(path, offset));
  }
}
