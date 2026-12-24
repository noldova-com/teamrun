/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FormatterService } from "../services/formatter.service";
import type { GroupActivityService } from "../services/group-activity.service";
import type { HeaderGroups } from "./header-groups";
import type { NameFolds } from "./name-folds";
import type { ReplyGroups } from "./reply-groups";
import type { SourceRows } from "./source-rows";

export class RowModels {
  public readonly formatter: FormatterService;
  public readonly rows: SourceRows | null;
  public readonly groups: ReplyGroups | null;
  public readonly headers: HeaderGroups | null;
  public readonly folds: NameFolds | null;
  public readonly activity: GroupActivityService | null;

  public constructor(formatter: FormatterService, rows: SourceRows | null, groups: ReplyGroups | null, headers: HeaderGroups | null, folds: NameFolds | null,
    activity: GroupActivityService | null) {
    this.formatter = formatter;
    this.rows = rows;
    this.groups = groups;
    this.headers = headers;
    this.folds = folds;
    this.activity = activity;
  }
}
