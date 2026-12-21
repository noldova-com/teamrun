/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { BuildLayout } from "../packages/build-layout.ts";
import type { PackageManifest } from "../packages/package-manifest.ts";
import type { ICoverageProject } from "./interfaces/i-coverage-project.ts";

export class PackageCoverageScope {
  private static readonly SOURCE_FOLDER: string = "src";
  private static readonly WINDOW_ENTRY: string = "api/window.ts";

  public readonly projects: readonly ICoverageProject[];
  public readonly leftOut: ReadonlySet<string>;

  public constructor(layout: BuildLayout, packages: readonly PackageManifest[]) {
    const covered = packages.filter(t => !t.isAngular);
    const angular = new Set(packages.filter(t => t.isAngular).map(t => t.name));
    this.projects = covered.map(t => ({ name: t.name, productionDirectory: layout.locateInstalled(t.name), sourceDirectory: layout.locateSource(t, PackageCoverageScope.SOURCE_FOLDER) }));
    this.leftOut = new Set(covered.filter(t => t.dependencies.some(u => angular.has(u))).map(t => `${t.name}/${PackageCoverageScope.WINDOW_ENTRY}`));
  }
}
