/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createRequire } from "node:module";
import path from "node:path";

import { MaterialSymbols } from "@noldova/ui.components.angular/symbols";

// The docs site's subset of the symbol font, from the kit's glyphs.json as the repository installs it.
export class DocsSymbols {
  private static readonly SITE_FOLDER: string = "src/noldova.teamrun.docs";
  private static readonly PACKAGE_MANIFEST: string = "package.json";
  private static readonly KIT_GLYPHS: string = "@noldova/ui.components.angular/glyphs.json";

  public static create(root: string): MaterialSymbols {
    const site = path.join(root, DocsSymbols.SITE_FOLDER);
    const glyphs = createRequire(path.join(site, DocsSymbols.PACKAGE_MANIFEST)).resolve(DocsSymbols.KIT_GLYPHS);
    return new MaterialSymbols({ root: site, kitGlyphs: path.relative(site, glyphs) });
  }
}
