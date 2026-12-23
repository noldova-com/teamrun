/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ProviderListModelsParams, ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";

export interface IKnownModels {
  knownModelsOf(providerId: string | null): readonly ProviderModel[];
  modelCatalogAsync(params: ProviderListModelsParams): Promise<ProviderModelList>;
}
