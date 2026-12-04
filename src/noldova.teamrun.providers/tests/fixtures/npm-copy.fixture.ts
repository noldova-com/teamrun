/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CommandRunner,
  ExecutableSource,
  FoundProgramInstallation,
  LocatedExecutable,
  NodeProcessStarter,
  NpmFoundInstallation,
  ProcessTerminator,
  Resources
} from "@noldova/teamrun.providers";

export class NpmCopy {
  public static of(folder: string, packageName: string, isNpmInstall: boolean): NpmFoundInstallation {
    mkdirSync(folder, { recursive: true });
    const program = join(folder, "program.cmd");
    writeFileSync(program, "program");
    if (isNpmInstall) {
      const packageFolder = join(folder, Resources.acpNpmModulesFolder, ...packageName.split("/"));
      mkdirSync(packageFolder, { recursive: true });
      writeFileSync(join(packageFolder, Resources.acpNpmManifestName), JSON.stringify({ name: packageName, version: "1.0.0" }));
    }
    return new NpmFoundInstallation(new FoundProgramInstallation(() => new LocatedExecutable(program, ExecutableSource.Path), packageName), packageName, packageName,
      Resources.windowsPlatform, () => null, new CommandRunner(new NodeProcessStarter(new ProcessTerminator(process.platform))), {}, "http://127.0.0.1:9/", 1000, 1000);
  }
}
