/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

import type { BuildLayout } from "../packages/build-layout.ts";
import type { PackageManifest } from "../packages/package-manifest.ts";
import type { ICoverageProject } from "./interfaces/i-coverage-project.ts";

export class PackageCoverageScope {
  private static readonly SOURCE_FOLDER: string = "src";
  private static readonly WINDOW_ENTRY: string = "api/window.ts";
  private static readonly NO_EXCLUSIONS: string = "[]";
  private static readonly EXCLUSIONS_UNSUPPORTED: string = "exclude files from coverage, which the coverage measurement can't leave out; cover them or remove the exclusions.\n";

  public readonly projects: readonly ICoverageProject[];
  public readonly leftOut: ReadonlySet<string>;
  private readonly excluding: readonly string[];

  public constructor(layout: BuildLayout, packages: readonly PackageManifest[]) {
    const covered = packages.filter(t => !t.isAngular);
    const angular = new Set(packages.filter(t => t.isAngular).map(t => t.name));
    this.projects = covered.map(t => ({ name: t.name, productionDirectory: layout.locateInstalled(t.name), sourceDirectory: layout.locateSource(t, PackageCoverageScope.SOURCE_FOLDER) }));
    this.leftOut = new Set(covered.filter(t => t.dependencies.some(u => angular.has(u))).map(t => `${t.name}/${PackageCoverageScope.WINDOW_ENTRY}`));
    this.excluding = packages.filter(t => t.coverageExclusions !== PackageCoverageScope.NO_EXCLUSIONS).map(t => t.name);
  }

  public refusesExclusions(output: Writable): boolean {
    if (this.excluding.length === 0)
      return false;
    output.write(`${this.excluding.join(", ")} ${PackageCoverageScope.EXCLUSIONS_UNSUPPORTED}`);
    return true;
  }
}
