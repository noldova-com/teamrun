/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../resources.js";

export class SemanticVersion {
  public readonly release: string;
  public readonly preRelease: string | null;

  public constructor(release: string, preRelease: string | null) {
    this.release = release;
    this.preRelease = preRelease;
  }

  public get major(): string {
    return this.release.split(Resources.versionSeparator, 1).join();
  }

  public static parse(version: string): SemanticVersion {
    const build = version.indexOf(Resources.versionBuildSeparator);
    const plain = build < 0 ? version : version.slice(0, build);
    const at = plain.indexOf(Resources.versionPreReleaseSeparator);
    return at < 0 ? new SemanticVersion(plain, null) : new SemanticVersion(plain.slice(0, at), plain.slice(at + 1));
  }

  public compareTo(other: SemanticVersion): number {
    const release = SemanticVersion.compareRelease(this.release, other.release);
    if (release !== 0)
      return release;
    if (Object.isNull(this.preRelease) || Object.isNull(other.preRelease))
      return Object.isNull(this.preRelease) === Object.isNull(other.preRelease) ? 0 : Object.isNull(this.preRelease) ? 1 : -1;
    return SemanticVersion.comparePreRelease(this.preRelease.split(Resources.versionSeparator), other.preRelease.split(Resources.versionSeparator));
  }

  private static compareRelease(left: string, right: string): number {
    const leftParts = left.split(Resources.versionSeparator).map(SemanticVersion.numberOf);
    const rightParts = right.split(Resources.versionSeparator).map(SemanticVersion.numberOf);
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
      const difference = SemanticVersion.comparePart(part, other);
      if (difference !== 0)
        return difference;
    }
    return left.length < right.length ? -1 : 0;
  }

  private static comparePart(left: string, right: string): number {
    const leftNumeric = Resources.versionNumericPart.test(left);
    const rightNumeric = Resources.versionNumericPart.test(right);
    if (leftNumeric && rightNumeric)
      return Math.sign(SemanticVersion.numberOf(left) - SemanticVersion.numberOf(right));
    if (leftNumeric !== rightNumeric)
      return leftNumeric ? -1 : 1;
    return left < right ? -1 : left > right ? 1 : 0;
  }

  private static numberOf(part: string): number {
    return Number.parseInt(part, 10) || 0;
  }
}
