/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { SpaceMove } from "@noldova/teamrun.core";

export class CountedMove extends SpaceMove {
  public left: number = 0;
  public taken: number = 0;
  public failure: Error | null = null;
  public taking: () => Promise<void> = () => Promise.resolve();

  public override async moveNextAsync(): Promise<boolean> {
    if (!Object.isNull(this.failure))
      throw this.failure;
    if (this.taken >= this.left)
      return false;
    this.taken++;
    await this.taking();
    return true;
  }
}
