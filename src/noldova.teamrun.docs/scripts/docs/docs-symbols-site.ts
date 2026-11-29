/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MaterialSymbolsSite } from "@noldova/ui.components.angular/symbols";

export class DocsSymbolsSite extends MaterialSymbolsSite {
  public override readonly kitGlyphs: string;

  public constructor(root: string, kitGlyphs: string) {
    super(root);
    this.kitGlyphs = kitGlyphs;
  }
}
