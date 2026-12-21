/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources";

export class NumberedPullRequest {
  public readonly path: string;
  public readonly number: number;
  public readonly url: string;

  public constructor(path: string, number: number, url: string) {
    this.path = path;
    this.number = number;
    this.url = url;
  }

  public get repository(): string {
    return this.path.slice(this.path.lastIndexOf("/") + 1);
  }

  public get label(): string {
    return Resources.formatNumberedPullRequest(this.repository, this.number);
  }
}
