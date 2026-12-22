/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { DiffScope, DiffScopeKind, DiffTotals, GitChanged, GitDiffParams, GitNames, ProtocolException } from "@noldova/git.protocol";

import { Resources } from "../../resources";
import { RepositoryLines } from "../models/repository-lines";

export class UncommittedLines {
  private readonly context: IWindowPartContext;
  private readonly shown: WritableSignal<readonly RepositoryLines[]> = signal([]);
  private readonly reads: Map<string, number> = new Map();
  private folders: readonly string[] = [];
  private release: (() => void) | null = null;
  private reading: number = 0;

  public readonly lines: Signal<readonly RepositoryLines[]> = this.shown.asReadonly();

  public constructor(context: IWindowPartContext) {
    this.context = context;
  }

  public follow(folders: readonly string[]): void {
    const added = folders.filter(t => !this.folders.includes(t));
    this.folders = folders;
    for (const folder of [...this.reads.keys()])
      if (!folders.includes(folder))
        this.reads.delete(folder);
    this.shown.update(t => t.filter(u => folders.includes(u.folder)));
    if (folders.length === 0) {
      this.release?.();
      this.release = null;
    }
    else
      this.release ??= this.context.onEvent(GitNames.changedEvent, t => this.readAgain(GitChanged.fromJson(t).folder));
    for (const folder of added)
      void this.readAsync(folder);
  }

  public readAgain(folder: string): void {
    if (this.folders.includes(folder))
      void this.readAsync(folder);
  }

  private async readAsync(folder: string): Promise<void> {
    const reading = ++this.reading;
    this.reads.set(folder, reading);
    const lines = await this.readTotalsAsync(folder);
    if (this.reads.get(folder) !== reading)
      return;
    this.shown.update(t => this.folders.flatMap(u => u === folder ? [lines] : t.filter(v => v.folder === u)));
  }

  private async readTotalsAsync(folder: string): Promise<RepositoryLines> {
    try {
      const params = new GitDiffParams(folder, new DiffScope(DiffScopeKind.Worktree));
      return new RepositoryLines(folder, DiffTotals.fromJson(await this.context.requestAsync(GitNames.diffTotalsMethod, params.toJson())));
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException || error instanceof JsonException || error instanceof ProtocolException))
        throw error;
      this.context.log(Resources.formatChatLinesUnread(folder, error.message));
      return new RepositoryLines(folder, null);
    }
  }
}
