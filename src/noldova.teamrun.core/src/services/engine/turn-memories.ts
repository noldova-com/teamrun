/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { cp } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import type { Teammate } from "@noldova/teamrun.protocol";

import type { ILog } from "../../interfaces/i-log.js";
import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { TurnMemory } from "../../models/turn-memory.js";
import { Resources } from "../../resources.js";
import { FileSystemErrors } from "./file-system-errors.js";

export class TurnMemories {
  private readonly root: string;
  private readonly providers: IProvidersService;
  private readonly readFollowsTeammate: () => boolean;
  private readonly log: ILog | null;

  public constructor(dataDirectory: string, providers: IProvidersService, readFollowsTeammate: () => boolean, log: ILog | null) {
    this.root = join(dataDirectory, Resources.memoryDirectoryName);
    this.providers = providers;
    this.readFollowsTeammate = readFollowsTeammate;
    this.log = log;
  }

  public async ofAsync(teammateId: string | null, kind: string): Promise<TurnMemory> {
    const profiles = (await this.providers.listAsync()).filter(t => t.kind === kind).map(t => t.profileDir);
    return new TurnMemory(join(this.root, teammateId ?? Resources.defaultTeammateMemoryName), this.readFollowsTeammate(), profiles);
  }

  public async passOnAsync(teammate: Teammate, all: readonly Teammate[]): Promise<void> {
    if (teammate.temporary || all.some(t => !t.temporary && t.id < teammate.id))
      return;
    try {
      await cp(join(this.root, Resources.defaultTeammateMemoryName), join(this.root, teammate.id), { recursive: true, preserveTimestamps: true });
    }
    catch (error) {
      if (!FileSystemErrors.isMissing(error))
        this.log?.write(Resources.formatNotesNotPassedOn(teammate.id, Resources.formatFailureKind(error)));
    }
  }
}
