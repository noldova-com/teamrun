/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ProviderModel } from "./provider-model.js";

export class ModelNames {
  private readonly models: readonly ProviderModel[];

  public constructor(models: readonly ProviderModel[]) {
    this.models = [...models];
  }

  public static levelName(level: string): string {
    return level.charAt(0).toUpperCase() + level.slice(1);
  }

  public modelOf(model: string | null): ProviderModel | undefined {
    return ProviderModel.findIn(this.models, model) ?? this.familyOf(model);
  }

  public familyOf(model: string | null): ProviderModel | undefined {
    return Object.isNull(model) || this.models.some(t => t.matches(model)) ? undefined : this.models.find(t => t.effortLevels?.includes(model) === true);
  }

  public selectedEffortOf(model: string | null): string | null {
    const listed = this.modelOf(model);
    return listed?.configuredEffort ?? listed?.defaultEffort ?? null;
  }

  public modelName(model: string | null): string | null {
    return this.modelOf(model)?.displayName ?? (Object.isNull(model) ? null : ProviderModel.nameOf(model));
  }

  public effortName(model: string | null, effort: string | null): string | null {
    const level = effort ?? (Object.isUndefined(this.familyOf(model)) ? this.selectedEffortOf(model) : model);
    return Object.isNull(level) ? null : this.modelOf(model)?.effortNames[level] ?? ModelNames.levelName(level);
  }

  public speedName(model: string | null, speed: string): string {
    return this.modelOf(model)?.speeds.find(t => t.id === speed)?.name ?? ModelNames.levelName(speed);
  }
}
