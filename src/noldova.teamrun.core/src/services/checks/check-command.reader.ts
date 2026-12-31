/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createHash } from "node:crypto";
import { readdir, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";

import "@noldova/context.core";
import { type JsonObject, JsonReader, type JsonValue } from "@noldova/context.json";

import { CheckCommands } from "../../models/check-commands.js";
import { JsonObjects } from "../../models/json-objects.js";
import { Resources } from "../../resources.js";

export class CheckCommandReader {
  private static readonly none: CheckCommands = new CheckCommands(null, null, String.empty, String.empty);

  public static async readAsync(folder: string): Promise<CheckCommands> {
    const place = await realpath(folder).catch(() => null);
    if (Object.isNull(place))
      return CheckCommandReader.none;
    const names = await readdir(place).catch((): string[] => []);
    const scripted = names.includes(Resources.packageManifestFile) ? await CheckCommandReader.ofScriptsAsync(place, names) : CheckCommandReader.none;
    if (scripted.all.length > 0)
      return scripted;
    const [, build, test] = Resources.workCheckTools.find(([pattern]) => names.some(t => pattern.test(t))) ?? [null, null, null];
    return CheckCommandReader.of(place, build, test, {});
  }

  private static async ofScriptsAsync(folder: string, names: readonly string[]): Promise<CheckCommands> {
    const scripts = await CheckCommandReader.scriptsAsync(folder);
    const [, tool] = Resources.workCheckScriptTools.find(([lock]) => names.includes(lock)) ?? [null, Resources.workCheckScriptTool];
    const build = CheckCommandReader.says(scripts[Resources.buildScript]) ? Resources.formatBuildCommand(tool) : null;
    const hasTests = CheckCommandReader.says(scripts[Resources.testScript]) && scripts[Resources.testScript] !== Resources.noTestScript;
    return CheckCommandReader.of(folder, build, hasTests ? Resources.formatTestCommand(tool) : null, scripts);
  }

  private static says(script: JsonValue | undefined): boolean {
    return Object.isString(script) && !String.isNullOrWhitespace(script);
  }

  private static async scriptsAsync(folder: string): Promise<JsonObject> {
    try {
      const scripts = JsonReader.parse(await readFile(join(folder, Resources.packageManifestFile), Resources.utf8Encoding)).toJson()[Resources.scriptsField];
      return JsonObjects.is(scripts) ? scripts : {};
    }
    catch {
      return {};
    }
  }

  private static of(place: string, build: string | null, test: string | null, scripts: JsonObject): CheckCommands {
    if (Object.isNull(build) && Object.isNull(test))
      return CheckCommandReader.none;
    const key = createHash(Resources.keyDigestAlgorithm).update(JSON.stringify([place, build, test, scripts])).digest("hex");
    return new CheckCommands(build, test, key, place);
  }
}
