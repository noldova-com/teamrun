/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ConceptKind {
  public readonly folder: string;
  public readonly kind: string;

  public constructor(folder: string, kind: string) {
    this.folder = folder;
    this.kind = kind;
  }
}
