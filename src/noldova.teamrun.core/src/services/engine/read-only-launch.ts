/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { AbilityAnswer, type OwnMcpServer, type Provider, ProviderAbility, type RequestedSettings } from "@noldova/teamrun.protocol";

import type { IProviderAdapter } from "../../interfaces/i-provider-adapter.js";
import { LaunchServers } from "../../models/launch-servers.js";
import { SharedMcpSelection } from "../../models/shared-mcp-selection.js";
import { Resources } from "../../resources.js";

export class ReadOnlyLaunch {
  public static isReadOnly(requested: RequestedSettings, adapter: IProviderAdapter): boolean {
    if (requested.planFirst)
      return true;
    const id = requested.mode ?? adapter.defaultMode;
    return adapter.modes.find(t => t.id === id)?.readOnly === true;
  }

  public static async serversAsync(readOnly: boolean, provider: Provider | null,
    selectAsync: (provider: Provider | null) => Promise<SharedMcpSelection>): Promise<LaunchServers> {
    return readOnly ? new LaunchServers(ReadOnlyLaunch.providerOf(provider), SharedMcpSelection.none) : new LaunchServers(provider, await selectAsync(provider));
  }

  public static providerOf(provider: Provider | null): Provider | null {
    return Object.isNull(provider) || !provider.ownMcpServers ? provider : provider.withOwnMcpServers(false);
  }

  public static async refusalAsync(adapter: IProviderAdapter, provider: Provider | null): Promise<string | null> {
    const cell = adapter.descriptor.abilities?.cellOf(ProviderAbility.OwnServersSwitch) ?? null;
    const list = adapter.listOwnMcpServers;
    if (Object.isNull(cell) || cell.answer !== AbilityAnswer.Cannot || Object.isUndefined(list))
      return null;
    if ((await ReadOnlyLaunch.ownServersOfAsync(list.bind(adapter), provider))?.length === 0)
      return null;
    return Resources.formatReadOnlyOwnServersRefused(adapter.descriptor.displayName, cell.reasonFor(adapter.descriptor.displayName));
  }

  private static async ownServersOfAsync(list: NonNullable<IProviderAdapter["listOwnMcpServers"]>, provider: Provider | null)
    : Promise<readonly OwnMcpServer[] | null> {
    try {
      return await list(provider);
    }
    catch {
      return null;
    }
  }
}
