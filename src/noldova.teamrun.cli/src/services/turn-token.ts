/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { UsageException } from "@noldova/desktop.cli";
import { SenderEnvironment } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class TurnToken {
  private readonly environment: Readonly<Record<string, string | undefined>>;

  public constructor(environment: Readonly<Record<string, string | undefined>>) {
    this.environment = environment;
  }

  public require(): string {
    const token = SenderEnvironment.read(this.environment);
    if (Object.isNull(token))
      throw new UsageException(Resources.flagOutsideTurn);
    return token;
  }
}
