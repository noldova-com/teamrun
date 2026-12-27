/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class IssueName {
  public readonly host: string;
  public readonly repository: string;
  public readonly number: number;

  public constructor(host: string, repository: string, number: number) {
    this.host = host.toLowerCase();
    this.repository = repository.toLowerCase();
    this.number = number;
  }

  public isIn(host: string, path: string): boolean {
    if (this.host.length > 0 && this.host !== host.toLowerCase())
      return false;
    const known = path.toLowerCase();
    return this.repository.length === 0 || known === this.repository || known.endsWith(`/${this.repository}`);
  }
}
