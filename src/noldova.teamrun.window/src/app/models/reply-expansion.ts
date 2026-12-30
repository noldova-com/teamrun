/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import type { FileChangeSummary, FileEdit } from "@noldova/teamrun.protocol";

import type { OpenFilePart } from "./open-file-part";

export class ReplyExpansion {
  private readonly justOpened: Set<number> = new Set();

  public readonly activity: WritableSignal<ReadonlySet<number>>;
  public readonly activityClosed: WritableSignal<ReadonlySet<number>>;
  public readonly activityBare: WritableSignal<ReadonlySet<number>>;
  public readonly activityChildren: WritableSignal<ReadonlyMap<number, number>>;
  public readonly files: WritableSignal<ReadonlySet<string>>;
  public readonly wrappedFiles: WritableSignal<ReadonlySet<string>>;
  public readonly fileParts: WritableSignal<readonly OpenFilePart[]>;
  public readonly fileList: WritableSignal<boolean>;
  public readonly allFiles: WritableSignal<boolean>;
  public readonly plan: WritableSignal<boolean | null>;
  public readonly planChoice: WritableSignal<boolean | null>;
  public readonly planFinished: WritableSignal<boolean | null>;
  public readonly handovers: WritableSignal<ReadonlySet<number>>;

  public constructor(opened: readonly number[] = []) {
    this.activity = signal(new Set(opened));
    this.activityClosed = signal(new Set());
    this.activityBare = signal(new Set());
    this.activityChildren = signal(new Map());
    this.files = signal(new Set());
    this.wrappedFiles = signal(new Set());
    this.fileParts = signal([]);
    this.fileList = signal(false);
    this.allFiles = signal(false);
    this.plan = signal(null);
    this.planChoice = signal(null);
    this.planFinished = signal(null);
    this.handovers = signal(new Set());
  }

  public noteOpening(step: number, isOpen: boolean): void {
    if (isOpen)
      this.justOpened.add(step);
    else
      this.justOpened.delete(step);
  }

  public takeOpenings(steps: readonly number[]): ReadonlySet<number> {
    return new Set(steps.filter(t => this.justOpened.delete(t)));
  }

  public openOf<T extends FileEdit | FileChangeSummary>(edits: readonly T[]): readonly T[] {
    const files = this.files();
    return files.size === 0 ? [] : edits.filter(t => files.has(t.past.identity));
  }

  public get hasFileChanges(): boolean {
    return this.fileList() || this.allFiles() || this.files().size + this.wrappedFiles().size > 0;
  }

  public get isOpened(): boolean {
    const opened = this.activity().size + this.activityClosed().size + this.activityChildren().size + this.handovers().size;
    return opened > 0 || this.hasFileChanges || this.plan() === true || this.planChoice() === true;
  }

  public get hasChanges(): boolean {
    return this.isOpened || !Object.isNull(this.plan()) || !Object.isNull(this.planChoice());
  }
}
