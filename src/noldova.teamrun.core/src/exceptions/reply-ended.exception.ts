/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../resources.js";
import { CoreException } from "./core.exception.js";

export class ReplyEndedException extends CoreException {
  public override readonly name: string = "ReplyEndedException";

  public constructor() {
    super(Resources.replyEnded);
  }

  public static hasStopped(signal: AbortSignal): boolean {
    return signal.aborted && !(signal.reason instanceof ReplyEndedException);
  }
}
