/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  ModelListSource,
  PlanUsage,
  PlanUsageParams,
  ProviderKind,
  ProviderKindInstallParams,
  ProviderKindParams,
  ProviderKindInstallation,
  ProviderListModelsParams,
  ProviderTool,
  UsageResetAnswer,
  UsageResetParams
} from "@noldova/teamrun.protocol";

import type { IKnownModels } from "./i-known-models.js";

export interface IProviderKindsService extends IKnownModels {
  list(): readonly ProviderKind[];
  listAsync(refresh: boolean): Promise<readonly ProviderKind[]>;
  listModelsAsync(params: ProviderListModelsParams): Promise<readonly string[]>;
  listModelListWaits(): readonly ModelListSource[];
  exactModelAsync(providerId: string, model: string | null): Promise<string | null>;
  listInstallations(): Promise<readonly ProviderKindInstallation[]>;
  checkInstallationsAsync(): Promise<readonly ProviderKindInstallation[]>;
  listTools(): Promise<readonly ProviderTool[]>;
  install(params: ProviderKindInstallParams): Promise<ProviderKindInstallation>;
  isInstalling(kind: string): boolean;
  cancelInstall(params: ProviderKindParams): void;
  readPlanUsageAsync(params: PlanUsageParams): Promise<PlanUsage | null>;
  useUsageResetAsync(params: UsageResetParams): Promise<UsageResetAnswer>;
}
