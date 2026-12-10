/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPermissionDetail, PermissionDetailKind } from "@noldova/desktop.runtime";

export class ChangeDetail implements IPermissionDetail {
  public readonly label: string;
  public readonly kind: PermissionDetailKind;
  public readonly value: string;

  public constructor(label: string, kind: PermissionDetailKind, value: string) {
    this.label = label;
    this.kind = kind;
    this.value = value;
  }
}
