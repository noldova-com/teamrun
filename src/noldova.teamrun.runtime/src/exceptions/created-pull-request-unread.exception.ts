/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { RuntimeException } from "./runtime.exception.js";

export class CreatedPullRequestUnreadException extends RuntimeException {
  public override readonly name: string = "CreatedPullRequestUnreadException";

  public constructor(message: string) {
    super(message);
  }
}
