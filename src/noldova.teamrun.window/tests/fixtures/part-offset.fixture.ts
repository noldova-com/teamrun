/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

export class PartOffset {
  private readonly part: () => Element | undefined;
  private readonly view: () => Element | null;

  public constructor(part: () => Element | undefined, view: () => Element | null) {
    this.part = part;
    this.view = view;
  }

  public read(): number {
    return (this.part()?.getBoundingClientRect().top ?? Number.NaN) - (this.view()?.getBoundingClientRect().top ?? Number.NaN);
  }

  public onScreen(): number {
    const at = this.read();

    return Number.isNaN(at) ? Number.POSITIVE_INFINITY : at;
  }
}
