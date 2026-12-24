/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IPermissionDetail, ToolRisk } from "@noldova/desktop.runtime";

export class ChangeView {
  public readonly subject: string;
  public readonly title: string;
  public readonly details: readonly IPermissionDetail[];
  public readonly state: string;
  public readonly files: number | null;
  public readonly folder: string | null;
  public readonly risk: ToolRisk | null;
  public readonly locateAsync: (() => Promise<string>) | null;

  public constructor(subject: string, title: string, details: readonly IPermissionDetail[], state: string, files: number | null = null,
    folder: string | null = null, risk: ToolRisk | null = null, locateAsync: (() => Promise<string>) | null = null) {
    this.subject = subject;
    this.title = title;
    this.details = details;
    this.state = state;
    this.files = files;
    this.folder = folder;
    this.risk = risk;
    this.locateAsync = locateAsync;
  }
}
