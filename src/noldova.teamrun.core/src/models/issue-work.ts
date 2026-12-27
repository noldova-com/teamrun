/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class IssueWork {
  public readonly teammateId: string;
  public readonly host: string;
  public readonly path: string;
  public readonly number: number;
  public readonly namedAt: string;

  public constructor(teammateId: string, host: string, path: string, number: number, namedAt: string) {
    this.teammateId = teammateId;
    this.host = host;
    this.path = path;
    this.number = number;
    this.namedAt = namedAt;
  }

  public get key(): string {
    return IssueWork.keyOf(this.host, this.path, this.number);
  }

  public static keyOf(host: string, path: string, number: number): string {
    return JSON.stringify([host.toLowerCase(), path.toLowerCase(), number]);
  }
}
