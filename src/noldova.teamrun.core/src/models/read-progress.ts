/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ReadProgress {
  private count: number = 0;

  public get steps(): number {
    return this.count;
  }

  public advance(): void {
    this.count += 1;
  }

  public async afterAsync<T>(step: Promise<T>): Promise<T> {
    const result = await step;
    this.advance();
    return result;
  }
}
