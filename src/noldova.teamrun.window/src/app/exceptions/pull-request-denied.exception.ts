/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WindowException } from "./window.exception";

export class PullRequestDeniedException extends WindowException {
  public override readonly name: string = "PullRequestDeniedException";

  public constructor(reason: string) {
    super(reason);
  }
}
