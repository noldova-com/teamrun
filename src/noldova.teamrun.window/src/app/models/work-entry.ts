/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { FileChangeSummary, FileEdit, Message } from "@noldova/teamrun.protocol";

import type { WorkEntryKind } from "../enums/work-entry-kind";
import type { ActivityEntry } from "./activity-entry";

export class WorkEntry {
  public constructor(public readonly key: string, public readonly kind: WorkEntryKind, public readonly message: Message, public readonly time: string,
    public readonly lead: string, public readonly rest: string, public readonly text: string | null = null, public readonly output: string | null = null,
    public readonly steps: readonly ActivityEntry[] = [], public readonly names: readonly string[] = [], public readonly isRunning: boolean = false,
    public readonly isWhole: boolean = false,
    public readonly files: readonly (FileEdit | FileChangeSummary)[] = [], public readonly runningCall: number | null = null,
    public readonly sourceKey: string = key, public readonly loneStep: number | null = null,
    public readonly sentStep: number | null = null, public readonly wakeKind: string | null = null, public readonly isFailedTask: boolean = false) {
  }

  public get step(): number | null {
    return this.sentStep ?? this.steps[0]?.detail.sequence ?? null;
  }

  public get isRunningTask(): boolean {
    return this.isRunning && !Object.isNull(this.wakeKind);
  }

  public get isThought(): boolean {
    return !Object.isNull(this.text) && this.steps.length > 0;
  }

  public get isOpenable(): boolean {
    return !String.isNullOrWhitespace(this.text) || !String.isNullOrWhitespace(this.output) || this.steps.length > 0 || this.files.length > 0;
  }
}
