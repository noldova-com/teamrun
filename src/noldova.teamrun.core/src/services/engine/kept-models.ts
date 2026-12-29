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
import type { ITimer } from "../../interfaces/i-timer.js";
import { ModelsRead } from "../../models/models-read.js";
import { Resources } from "../../resources.js";

export class KeptModels {
  private readonly models: IKnownModels | null;
  private readonly timer: ITimer;
  private readonly reads: Map<string, ModelsRead> = new Map();
  private readonly failures: Map<string, number> = new Map();

  public constructor(models: IKnownModels | null, timer: ITimer) {
    this.models = models;
    this.timer = timer;
  }

  public async ofAsync(provider: Provider): Promise<readonly ProviderModel[]> {
    const source = KeptModels.sourceOf(provider);
    const known = this.knownOf(provider);
    const kept = this.reads.get(provider.id);
    const isSame = kept?.source === source;
    if (known.length > 0 && (Object.isUndefined(kept) || isSame && known !== kept.replaced)) {
      this.reads.set(provider.id, new ModelsRead(source, null, Promise.resolve(known)));
      return known;
    }
    if (isSame && !this.isFailureOver(provider.id))
      return kept.models;
    this.failures.delete(provider.id);
    const read = new ModelsRead(source, known, this.readAsync(provider));
    this.reads.set(provider.id, read);
    return read.models;
  }

  public knownOf(provider: Provider): readonly ProviderModel[] {
    return this.models?.knownModelsOf(provider.id) ?? [];
  }

  private async readAsync(provider: Provider): Promise<readonly ProviderModel[]> {
    const list = await this.models?.modelCatalogAsync(new ProviderListModelsParams(provider.kind, provider.id)).catch(() => null);
    if (!Object.isNullOrUndefined(list) && !list.partial)
      return list.models;
    this.failures.set(provider.id, this.timer.now());
    return [];
  }

  private isFailureOver(providerId: string): boolean {
    const failedAt = this.failures.get(providerId);
    return !Object.isUndefined(failedAt) && this.timer.now() - failedAt >= Resources.modelsRetryInterval;
  }

  private static sourceOf(provider: Provider): string {
    return JSON.stringify([provider.kind, provider.enabled, provider.authStatus, provider.identity?.toJson() ?? null, provider.harnessVersion, provider.binaryPath,
      provider.apiKeyId, provider.serverAddress]);
  }
}
