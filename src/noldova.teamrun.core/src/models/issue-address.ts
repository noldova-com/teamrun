/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class IssueAddress {
  public readonly host: string;
  public readonly path: string;
  public readonly number: number;

  public constructor(host: string, path: string, number: number) {
    this.host = host;
    this.path = path;
    this.number = number;
  }

  public static parse(text: string): IssueAddress | null {
    const address = text.trim().replace(Resources.wholeIssueNamePattern, Resources.gitHubIssueAddress);
    const [, host, path, number] = Resources.wholeIssueAddressPattern.exec(address) ?? [];
    return Object.isUndefined(host) || Number(number) === 0 ? null : new IssueAddress(host, String(path), Number(number));
  }
}
