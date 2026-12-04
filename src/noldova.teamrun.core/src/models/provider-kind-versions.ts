/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class ProviderKindVersions {
  public static readonly unknown: ProviderKindVersions = new ProviderKindVersions(null, null);

  public readonly installed: string | null;
  public readonly latest: string | null;
  public readonly notice: string | null;

  public constructor(installed: string | null, latest: string | null, notice: string | null = null) {
    this.installed = installed;
    this.latest = latest;
    this.notice = notice;
  }

  public get update(): string | null {
    if (Object.isNull(this.installed) || Object.isNull(this.latest))
      return this.latest;
    return ProviderKindVersions.compare(this.latest, this.installed) > 0 ? this.latest : null;
  }

  private static compare(left: string, right: string): number {
    const [leftRelease, leftPre] = ProviderKindVersions.split(left);
    const [rightRelease, rightPre] = ProviderKindVersions.split(right);
    const release = ProviderKindVersions.compareRelease(leftRelease, rightRelease);
    if (release !== 0)
      return release;
    if (Object.isNull(leftPre) || Object.isNull(rightPre))
      return Object.isNull(leftPre) === Object.isNull(rightPre) ? 0 : Object.isNull(leftPre) ? 1 : -1;
    return ProviderKindVersions.comparePreRelease(leftPre.split(Resources.versionSeparator), rightPre.split(Resources.versionSeparator));
  }

  private static split(version: string): readonly [string, string | null] {
    const build = version.indexOf(Resources.versionBuildSeparator);
    const plain = build < 0 ? version : version.slice(0, build);
    const at = plain.indexOf(Resources.versionPreReleaseSeparator);
    return at < 0 ? [plain, null] : [plain.slice(0, at), plain.slice(at + 1)];
  }

  private static compareRelease(left: string, right: string): number {
    const leftParts = left.split(Resources.versionSeparator).map(ProviderKindVersions.numberOf);
    const rightParts = right.split(Resources.versionSeparator).map(ProviderKindVersions.numberOf);
    for (let index = 0; index < Math.max(leftParts.length, rightParts.length); index++) {
      const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
      if (difference !== 0)
        return Math.sign(difference);
    }
    return 0;
  }

  private static comparePreRelease(left: readonly string[], right: readonly string[]): number {
    for (const [index, part] of left.entries()) {
      const other = right[index];
      if (Object.isUndefined(other))
        return 1;
      const difference = ProviderKindVersions.comparePart(part, other);
      if (difference !== 0)
        return difference;
    }
    return left.length < right.length ? -1 : 0;
  }

  private static comparePart(left: string, right: string): number {
    const leftNumeric = Resources.versionNumericPart.test(left);
    const rightNumeric = Resources.versionNumericPart.test(right);
    if (leftNumeric && rightNumeric)
      return Math.sign(ProviderKindVersions.numberOf(left) - ProviderKindVersions.numberOf(right));
    if (leftNumeric !== rightNumeric)
      return leftNumeric ? -1 : 1;
    return left < right ? -1 : left > right ? 1 : 0;
  }

  private static numberOf(part: string): number {
    return Number.parseInt(part, 10) || 0;
  }
}
