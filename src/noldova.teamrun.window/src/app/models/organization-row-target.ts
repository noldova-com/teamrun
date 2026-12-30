/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class OrganizationRowTarget {
  public readonly key: string;
  public readonly parentKey: string | null;
  public readonly share: number;
  public readonly isOpen: boolean;

  public constructor(key: string, parentKey: string | null, share: number, isOpen: boolean) {
    this.key = key;
    this.parentKey = parentKey;
    this.share = share;
    this.isOpen = isOpen;
  }
}
