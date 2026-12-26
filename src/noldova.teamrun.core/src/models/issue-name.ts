/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class IssueName {
  public readonly repository: string;
  public readonly number: number;

  public constructor(repository: string, number: number) {
    this.repository = repository.toLowerCase();
    this.number = number;
  }

  public isIn(path: string): boolean {
    const known = path.toLowerCase();
    return this.repository.length === 0 || known === this.repository || known.endsWith(`/${this.repository}`);
  }
}
