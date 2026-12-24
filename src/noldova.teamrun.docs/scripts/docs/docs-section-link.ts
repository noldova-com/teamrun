/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
export class DocsSectionLink {
  public readonly page: string;
  public readonly target: string;

  public constructor(page: string, target: string) {
    this.page = page;
    this.target = target;
  }
}
