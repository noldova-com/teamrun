/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { PackageManifest } from "./package-manifest.ts";

export class PackedPackage {
  public readonly manifest: PackageManifest;
  public readonly inputs: string;
  public readonly artifacts: readonly string[];

  public constructor(manifest: PackageManifest, inputs: string, artifacts: readonly string[]) {
    this.manifest = manifest;
    this.inputs = inputs;
    this.artifacts = artifacts;
  }
}
