/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class RefusedProgram {
  public readonly update: number;
  public readonly kind: string | null;
  public readonly providerId: string | null;

  public constructor(update: number, kind: string | null, providerId: string | null) {
    this.update = update;
    this.kind = kind;
    this.providerId = providerId;
  }

  public mayBeOf(kind: string, providerId: string | null): boolean {
    return (Object.isNull(this.kind) || this.kind === kind) && (Object.isNull(this.providerId) || Object.isNull(providerId) || this.providerId === providerId);
  }
}
