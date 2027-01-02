/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type Signal, type WritableSignal } from "@angular/core";
import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";
import { GitFolderParams, GitNames, GitRepositoryScan, GitStatus, ScanEnd } from "@noldova/git.protocol";

import { Resources } from "../../resources";
import { FolderRepository } from "../models/folder-repository";

export class FirstCommits {
  public readonly committed: Signal<ReadonlySet<string>>;
  private readonly context: IWindowPartContext;
  private readonly committedSignal: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly watched: Set<string> = new Set();
  private folders: readonly string[] = [];
  private turn: Promise<void> = Promise.resolve();
  private waits: boolean = false;
  private rereads: boolean = false;
  private renews: boolean = false;

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.committed = this.committedSignal.asReadonly();
  }

  public follow(folders: readonly string[], rereads: boolean): void {
    this.folders = folders;
    this.rereads ||= rereads;
    this.request();
  }

  public renewWatches(): void {
    this.renews = true;
  }

  public onChanged(folder: string): void {
    if (this.watched.has(folder))
      this.request();
  }

  private request(): void {
    if (this.waits)
      return;
    this.waits = true;
    this.turn = this.turn.then(() => this.readAsync());
  }

  private async readAsync(): Promise<void> {
    const folders = this.folders;
    const asked = folders.filter(t => this.rereads || !this.committed().has(t));
    const renews = this.renews;
    const known = new Set(this.watched);
    this.waits = false;
    this.rereads = false;
    this.renews = false;
    if (renews)
      await this.unwatchOthersAsync(new Set());
    const repositories = await this.groupAsync(asked);
    const committed = new Set([...this.committed()].filter(t => !asked.includes(t)));
    const waiting = new Set(folders.slice(0, 1));
    for (const [first, inside] of repositories) {
      const hasCommit = await this.hasCommitAsync(first);
      if (hasCommit === true)
        for (const folder of inside)
          committed.add(folder);
      else if (hasCommit === false || known.has(first))
        waiting.add(first);
    }
    this.committedSignal.set(committed);
    if (this.waits)
      return;
    const followed = folders.every(t => committed.has(t)) ? new Set<string>() : waiting;
    await this.unwatchOthersAsync(followed);
    if (await this.watchAsync(followed))
      this.request();
  }

  private async groupAsync(folders: readonly string[]): Promise<ReadonlyMap<string, readonly string[]>> {
    const firsts = new Map<string, string>();
    const groups = new Map<string, readonly string[]>();
    for (const { folder, top } of await Promise.all(folders.map(t => this.findAsync(t)))) {
      const first = firsts.get(top) ?? folder;
      firsts.set(top, first);
      groups.set(first, [...groups.get(first) ?? [], folder]);
    }
    return groups;
  }

  private async findAsync(folder: string): Promise<FolderRepository> {
    try {
      const scan = GitRepositoryScan.fromJson(await this.context.requestAsync(GitNames.scanRepositoriesMethod, new GitFolderParams(folder).toJson()));
      const top = scan.repositories[0];
      return scan.end !== ScanEnd.Repository || Object.isUndefined(top) ? new FolderRepository(folder, folder) : new FolderRepository(folder, top);
    }
    catch {
      return new FolderRepository(folder, folder);
    }
  }

  private async hasCommitAsync(folder: string): Promise<boolean | null> {
    try {
      const status = GitStatus.fromJson(await this.context.requestAsync(GitNames.statusMethod, new GitFolderParams(folder).toJson()));
      return !Object.isNull(status.head);
    }
    catch {
      return null;
    }
  }

  private async watchAsync(folders: ReadonlySet<string>): Promise<boolean> {
    let isNew = false;
    for (const folder of folders)
      if (!this.watched.has(folder) && await this.askAsync(GitNames.watchMethod, folder)) {
        this.watched.add(folder);
        isNew = true;
      }
    return isNew;
  }

  private async unwatchOthersAsync(kept: ReadonlySet<string>): Promise<void> {
    for (const folder of [...this.watched].filter(t => !kept.has(t))) {
      this.watched.delete(folder);
      await this.askAsync(GitNames.unwatchMethod, folder);
    }
  }

  private async askAsync(method: string, folder: string): Promise<boolean> {
    try {
      await this.context.requestAsync(method, new GitFolderParams(folder).toJson());
      return true;
    }
    catch (error) {
      this.context.log(Resources.formatChatFolderUnwatched(folder, String(error)));
      return false;
    }
  }
}
