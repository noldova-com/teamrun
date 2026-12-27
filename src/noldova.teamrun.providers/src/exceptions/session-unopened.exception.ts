/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { FailureDescriber } from "../services/failure-describer.js";
import { ProvidersException } from "./providers.exception.js";

export class SessionUnopenedException extends ProvidersException {
  public override readonly name: string = "SessionUnopenedException";

  public readonly reason: unknown;

  public constructor(reason: unknown) {
    super(FailureDescriber.describe(reason), reason);

    this.reason = reason;
  }

  public static reasonOf(error: unknown): unknown {
    return error instanceof SessionUnopenedException ? error.reason : error;
  }
}
