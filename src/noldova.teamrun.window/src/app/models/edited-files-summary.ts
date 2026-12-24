/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FileChangeSummary, FileEdit } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import type { FormatterService } from "../services/formatter.service";

export class EditedFilesSummary {
  public readonly title: string;
  public readonly additions: number;
  public readonly deletions: number;

  public constructor(edits: readonly (FileEdit | FileChangeSummary)[], formatter: FormatterService) {
    this.title = Resources.formatActivitySummary(formatter.fileChangeParts(edits.map(t => t.kind)));
    this.additions = edits.reduce((sum, t) => sum + t.additions, 0);
    this.deletions = edits.reduce((sum, t) => sum + t.deletions, 0);
  }

  public get hasTotals(): boolean {
    return this.additions + this.deletions > 0;
  }
}
