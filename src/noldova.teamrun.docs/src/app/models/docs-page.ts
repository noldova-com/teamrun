/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SiteDocsPage } from "@noldova/ui.components.angular/site/docs";

import type { DocsGroup } from "../enums/docs-group";

export class DocsPage extends SiteDocsPage {
  public readonly group: DocsGroup;
  public readonly file: string;

  public constructor(title: string, path: string, group: DocsGroup, file: string, text: string) {
    super(title, path, text);
    this.group = group;
    this.file = file;
  }
}
