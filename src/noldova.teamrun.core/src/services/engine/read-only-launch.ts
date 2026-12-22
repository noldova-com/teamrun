/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Provider, ProviderMode, type RequestedSettings } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { LaunchServers } from "../../models/launch-servers.js";
import { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import type { WakeTurn } from "../../models/wake-turn.js";
import type { ReplyRun } from "./reply-run.js";

export class ReadOnlyLaunch {
  public static readsOnly(mode: ProviderMode | null, planning: boolean): boolean {
    return planning || mode?.readOnly === true;
  }

  public static isReadOnly(requested: RequestedSettings, adapter: IProviderAdapter): boolean {
    const id = requested.planFirst ? adapter.planMode ?? null : requested.mode ?? adapter.defaultMode;
    return ReadOnlyLaunch.readsOnly(adapter.modes.find(t => t.id === id) ?? null, requested.planFirst);
  }

  public static toolModeOf(mode: ProviderMode | null, planning: boolean): ProviderMode | null {
    return Object.isNull(mode) || mode.readOnly || !ReadOnlyLaunch.readsOnly(mode, planning) ? mode
      : new ProviderMode(mode.id, mode.name, mode.description, false, true, false, false);
  }

  public static async serversAsync(readOnly: boolean, provider: Provider | null,
    selectAsync: (provider: Provider | null) => Promise<SharedMcpSelection>): Promise<LaunchServers> {
    return readOnly ? new LaunchServers(ReadOnlyLaunch.providerOf(provider), SharedMcpSelection.none) : new LaunchServers(provider, await selectAsync(provider));
  }

  public static plannedServersAsync(run: ReplyRun, helper: string | null, signal: AbortSignal, selectAsync: () => Promise<SharedMcpSelection>)
    : Promise<SharedMcpSelection> {
    return ReadOnlyLaunch.servedAsync(run, signal, () => run.hasLeftPlanAsync(helper), selectAsync);
  }

  public static wokenServersAsync(run: ReplyRun, wake: WakeTurn, signal: AbortSignal, selectAsync: () => Promise<SharedMcpSelection>)
    : Promise<SharedMcpSelection> {
    return ReadOnlyLaunch.servedAsync(run, signal, async () => await run.hasLeftPlanAsync() || (await wake.reachAsync())?.readOnly === false, selectAsync);
  }

  private static async servedAsync(run: ReplyRun, signal: AbortSignal, worksAsync: () => Promise<boolean>, selectAsync: () => Promise<SharedMcpSelection>)
    : Promise<SharedMcpSelection> {
    if (!await worksAsync())
      return SharedMcpSelection.none;
    const selection = await selectAsync();
    if (signal.aborted || !await worksAsync())
      return SharedMcpSelection.none;
    await run.noteServersAsync(selection.notes);
    return selection;
  }

  public static providerOf(provider: Provider | null): Provider | null {
    return Object.isNull(provider) || !provider.ownMcpServers ? provider : provider.withOwnMcpServers(false);
  }
}
