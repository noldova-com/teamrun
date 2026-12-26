/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import { cp, rename, rm } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";

import type { ILog } from "../../interfaces/i-log.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { TurnMemory } from "../../models/turn-memory.js";
import { Resources } from "../../resources.js";
import type { DefaultNotes } from "../teammates/default-notes.js";

export class TurnMemories {
  private readonly root: string;
  private readonly providers: IProvidersService;
  private readonly readFollowsTeammate: () => boolean;
  private readonly log: ILog | null;
  private passing: Promise<void> = Promise.resolve();

  public constructor(dataDirectory: string, providers: IProvidersService, readFollowsTeammate: () => boolean, log: ILog | null) {
    this.root = join(dataDirectory, Resources.memoryDirectoryName);
    this.providers = providers;
    this.readFollowsTeammate = readFollowsTeammate;
    this.log = log;
  }

  public async ofAsync(teammateId: string, kind: string): Promise<TurnMemory> {
    const profiles = (await this.providers.listAsync()).filter(t => t.kind === kind).map(t => t.profileDir);
    return new TurnMemory(join(this.root, teammateId), this.readFollowsTeammate(), profiles);
  }

  public passOnAsync(notes: DefaultNotes): Promise<void> {
    this.passing = this.passing.then(() => this.passOnClaimedAsync(notes));
    return this.passing;
  }

  private async passOnClaimedAsync(notes: DefaultNotes): Promise<void> {
    try {
      const teammateId = await notes.findWaitingAsync();
      if (Object.isNull(teammateId))
        return;
      const own = join(this.root, teammateId);
      if (!existsSync(own))
        await this.copyDefaultAsync(own);
      await notes.settleAsync(teammateId);
    }
    catch (error) {
      this.log?.write(Resources.formatNotesNotPassedOn(Resources.formatFailureKind(error)));
    }
  }

  private async copyDefaultAsync(own: string): Promise<void> {
    const kept = join(this.root, Resources.defaultTeammateMemoryName);
    if (!existsSync(kept))
      return;
    const partial = `${own}${Resources.partialNotesSuffix}`;
    await rm(partial, { recursive: true, force: true });
    await cp(kept, partial, { recursive: true, preserveTimestamps: true });
    await rename(partial, own);
  }
}
