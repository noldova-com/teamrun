/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ConceptPlace {
  public readonly root: string | null;
  public readonly category: string | undefined;

  public constructor(root: string | null, category: string | undefined) {
    this.root = root;
    this.category = category;
  }
}
