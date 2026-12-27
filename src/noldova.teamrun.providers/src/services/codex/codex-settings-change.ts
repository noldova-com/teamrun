/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

import type { ICodexHold } from "../../interfaces/i-codex-hold.js";
import { Resources } from "../../resources.js";

export class CodexSettingsChange {
  public readonly model: string | undefined;
  public readonly effort: string | undefined;
  public readonly serviceTier: string | null | undefined;
  public readonly cwd: string | undefined;

  private constructor(model: string | undefined, effort: string | undefined, serviceTier: string | null | undefined, cwd: string | undefined) {
    this.model = model;
    this.effort = effort;
    this.serviceTier = serviceTier;
    this.cwd = cwd;
  }

  public static of(held: ICodexHold, model: string | null | undefined, effort: string | null | undefined, serviceTier: string | null | undefined,
    cwd: string | null): CodexSettingsChange | null {
    const change = new CodexSettingsChange(CodexSettingsChange.changed(held, held.model, model), CodexSettingsChange.changed(held, held.effort, effort),
      held.serviceTier === serviceTier && !held.isUnsure ? undefined : serviceTier, CodexSettingsChange.changed(held, held.cwd, cwd));
    return Object.keys(change.toJson()).length === 0 ? null : change;
  }

  private static changed(held: ICodexHold, value: string | null, chosen: string | null | undefined): string | undefined {
    return Object.isNullOrUndefined(chosen) || value === chosen && !held.isUnsure ? undefined : chosen;
  }

  public toJson(): JsonObject {
    return { ...Object.isUndefined(this.model) ? {} : { [Resources.modelField]: this.model },
      ...Object.isUndefined(this.effort) ? {} : { [Resources.effortField]: this.effort },
      ...Object.isUndefined(this.serviceTier) ? {} : { [Resources.codexServiceTierField]: this.serviceTier },
      ...Object.isUndefined(this.cwd) ? {} : { [Resources.cwdField]: this.cwd } };
  }

  public noteIn(held: ICodexHold): void {
    held.model = this.model ?? held.model;
    held.effort = this.effort ?? held.effort;
    held.serviceTier = Object.isUndefined(this.serviceTier) ? held.serviceTier : this.serviceTier;
    held.cwd = this.cwd ?? held.cwd;
  }
}
