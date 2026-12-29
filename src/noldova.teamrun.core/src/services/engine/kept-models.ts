/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { type Provider, ProviderListModelsParams, type ProviderModel } from "@noldova/teamrun.protocol";

import type { IKnownModels } from "../../interfaces/i-known-models.js";
import { ModelsRead } from "../../models/models-read.js";

export class KeptModels {
  private readonly models: IKnownModels | null;
  private readonly reads: Map<string, ModelsRead> = new Map();

  public constructor(models: IKnownModels | null) {
    this.models = models;
  }

  public async ofAsync(provider: Provider): Promise<readonly ProviderModel[]> {
    const source = KeptModels.sourceOf(provider);
    const known = this.models?.knownModelsOf(provider.id) ?? [];
    const kept = this.reads.get(provider.id);
    const isCurrent = kept?.source === source;
    if (known.length > 0 && (Object.isUndefined(kept) || isCurrent && known !== kept.replaced)) {
      this.reads.set(provider.id, new ModelsRead(source, null, Promise.resolve(known)));
      return known;
    }
    if (isCurrent)
      return kept.models;
    const read = new ModelsRead(source, known, this.readAsync(provider));
    this.reads.set(provider.id, read);
    return read.models;
  }

  private async readAsync(provider: Provider): Promise<readonly ProviderModel[]> {
    const list = await this.models?.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id)).catch(() => null);
    return Object.isNullOrUndefined(list) || list.partial ? [] : list.models;
  }

  private static sourceOf(provider: Provider): string {
    return JSON.stringify([provider.kind, provider.enabled, provider.authStatus, provider.identity?.toJson() ?? null, provider.harnessVersion, provider.binaryPath,
      provider.apiKeyId, provider.serverAddress]);
  }
}
