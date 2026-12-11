/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { Exception } from "@noldova/context.exceptions";
import { AbilityAnswer, type OwnMcpServer, type Provider, ProviderAbility, ProviderMode, type RequestedSettings } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { LaunchServers } from "../../models/launch-servers.js";
import { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import { Resources } from "../../resources.js";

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

  public static async refusalAsync(adapter: IProviderAdapter, provider: Provider | null, folders: readonly string[]): Promise<string | null> {
    const descriptor = adapter.descriptor;
    const cell = descriptor.abilities?.cellOf(ProviderAbility.OwnServersSwitch) ?? null;
    if (adapter.startsNoOwnServers === true || adapter.readOnlyRefusesOwnServerTools === true || cell?.answer === AbilityAnswer.Works
      || (Object.isNull(cell) && Object.isNull(descriptor.ownMcpServersUnavailable)))
      return null;
    const reason = Object.isNull(cell) ? descriptor.ownMcpServersUnavailable : cell.reasonFor(descriptor.displayName);
    const list = adapter.listOwnMcpServers;
    if (adapter.listsProjectMcpServers !== true || Object.isUndefined(list))
      return Resources.formatReadOnlyOwnServersRefused(descriptor.displayName, reason);
    const servers = await ReadOnlyLaunch.ownServersOfAsync(list.bind(adapter), provider, folders);
    return servers?.length === 0 ? null : Resources.formatReadOnlyOwnServersRunning(descriptor.displayName, reason);
  }

  private static providerOf(provider: Provider | null): Provider | null {
    return Object.isNull(provider) || !provider.ownMcpServers ? provider : provider.withOwnMcpServers(false);
  }

  private static async ownServersOfAsync(list: NonNullable<IProviderAdapter["listOwnMcpServers"]>, provider: Provider | null, folders: readonly string[])
    : Promise<readonly OwnMcpServer[] | null> {
    try {
      return await list(provider, folders);
    }
    catch (error) {
      if (error instanceof Exception)
        return null;
      throw error;
    }
  }
}
