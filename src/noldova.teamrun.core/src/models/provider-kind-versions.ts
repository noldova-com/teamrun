/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { SemanticVersion } from "./semantic-version.js";

export class ProviderKindVersions {
  public static readonly unknown: ProviderKindVersions = new ProviderKindVersions(null, null);

  public readonly installed: string | null;
  public readonly latest: string | null;
  public readonly notice: string | null;
  public readonly isWithdrawn: boolean;

  public constructor(installed: string | null, latest: string | null, notice: string | null = null, isWithdrawn: boolean = false) {
    this.installed = installed;
    this.latest = latest;
    this.notice = notice;
    this.isWithdrawn = isWithdrawn;
  }

  public get update(): string | null {
    if (this.isWithdrawn)
      return null;
    if (Object.isNull(this.installed) || Object.isNull(this.latest))
      return this.latest;
    return SemanticVersion.parse(this.latest).compareTo(SemanticVersion.parse(this.installed)) > 0 ? this.latest : null;
  }
}
