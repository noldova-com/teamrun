/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const root = path.resolve(import.meta.dirname, "..", "..", "..", "..", "..");
require(path.join(root, ..."electron" in process.versions ? ["app"] : [], "node_modules", "@noldova", "context.core", "api", "index.js"));

export function preloadRuntime(filename: string): void {
  const extensions = require.extensions;
  const load = extensions[".node"];
  if (Object.isUndefined(load))
    return;
  extensions[".node"] = (module: NodeJS.Module, file: string): void => {
    load(module, file);
    const addon: unknown = module.exports;
    if (!Object.isObject(addon) || !("startDetached" in addon) || !Object.isFunction(addon.startDetached))
      return;
    const start = addon.startDetached;
    const preloaded = (executable: string, launchArguments: readonly string[]): readonly string[] =>
      executable === process.execPath && !launchArguments.includes(filename) ? ["--require", filename, ...launchArguments] : launchArguments;
    module.exports = { ...addon, startDetached: (executable: string, launchArguments: readonly string[], ...rest: readonly unknown[]): unknown =>
      start(executable, preloaded(executable, launchArguments), ...rest) };
  };
}
