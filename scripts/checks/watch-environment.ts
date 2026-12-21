/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class WatchEnvironment {
  private static readonly NAMES: readonly string[] = ["SystemRoot", "windir", "SystemDrive", "Path", "PATHEXT", "ComSpec", "TEMP", "TMP", "PSModulePath",
    "USERPROFILE", "APPDATA", "LOCALAPPDATA", "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "CommonProgramFiles", "PROCESSOR_ARCHITECTURE", "NUMBER_OF_PROCESSORS"];

  public static of(environment: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const names = new Set(WatchEnvironment.NAMES.map(t => t.toUpperCase()));
    return Object.fromEntries(Object.entries(environment).filter(([name, value]) => names.has(name.toUpperCase()) && !Object.isUndefined(value)));
  }
}
