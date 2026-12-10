/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { join } from "node:path";

import "@noldova/context.core";

import type { IProvidersService } from "../../interfaces/i-providers.service.js";
import { TurnMemory } from "../../models/turn-memory.js";
import { Resources } from "../../resources.js";

export class TurnMemories {
  private readonly root: string;
  private readonly providers: IProvidersService;
  private readonly readFollowsTeammate: () => boolean;

  public constructor(dataDirectory: string, providers: IProvidersService, readFollowsTeammate: () => boolean) {
    this.root = join(dataDirectory, Resources.memoryDirectoryName);
    this.providers = providers;
    this.readFollowsTeammate = readFollowsTeammate;
  }

  public async ofAsync(teammateId: string | null, kind: string): Promise<TurnMemory> {
    const profiles = (await this.providers.listAsync()).filter(t => t.kind === kind).map(t => t.profileDir);
    return new TurnMemory(join(this.root, teammateId ?? Resources.defaultTeammateMemoryName), this.readFollowsTeammate(), profiles);
  }
}
