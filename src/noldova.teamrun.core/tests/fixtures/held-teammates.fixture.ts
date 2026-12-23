/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { TeammatesService } from "@noldova/teamrun.core";

export class HeldTeammates implements Disposable {
  public readonly reached: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly gate: PromiseWithResolvers<void> = Promise.withResolvers();
  private readonly teammates: TeammatesService;
  private readonly listAsync: TeammatesService["listAsync"];

  public constructor(teammates: TeammatesService) {
    this.teammates = teammates;
    this.listAsync = teammates.listAsync;
    const listAsync = teammates.listAsync.bind(teammates);
    teammates.listAsync = async transaction => {
      this.reached.resolve();
      await this.gate.promise;
      return listAsync(transaction);
    };
  }

  public release(): void {
    this.gate.resolve();
  }

  public [Symbol.dispose](): void {
    this.teammates.listAsync = this.listAsync;
    this.release();
  }
}
