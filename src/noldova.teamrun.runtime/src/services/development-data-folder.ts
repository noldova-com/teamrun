/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import { DataDirectory } from "@noldova/desktop.runtime";

import { RuntimePartException } from "../exceptions/runtime-part.exception.js";
import { StressChatResources } from "./stress-chat/stress-chat-resources.js";

export class DevelopmentDataFolder {
  private readonly appFolder: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly homeFolder: string;

  public constructor(appFolder: string, environment: NodeJS.ProcessEnv, homeFolder: string) {
    this.appFolder = appFolder;
    this.environment = environment;
    this.homeFolder = homeFolder;
  }

  public async locateAsync(): Promise<DataDirectory> {
    const product = JsonReader.parse(await readFile(join(this.appFolder, StressChatResources.manifestFileName), StressChatResources.utf8Encoding))
      .readObject(StressChatResources.desktopField).readObject(StressChatResources.productField);
    const variable = product.readNonBlankString(StressChatResources.dataDirectoryVariableField);
    const installed = resolve(this.homeFolder, ...product.readNonBlankString(StressChatResources.dataFolderField).split(StressChatResources.dataFolderSeparator));
    const named = this.environment[variable];
    if (Object.isUndefined(named) || String.isNullOrWhitespace(named))
      return new DataDirectory(join(this.appFolder, ...StressChatResources.developmentDataFolder));
    if (!isAbsolute(named))
      throw new RuntimePartException(StressChatResources.formatRelativeFolder(variable, named));
    if (DevelopmentDataFolder.isSameFolder(resolve(named), installed))
      throw new RuntimePartException(StressChatResources.formatInstalledFolder(installed, variable));
    return new DataDirectory(named);
  }

  private static isSameFolder(first: string, second: string): boolean {
    return first.toLowerCase() === second.toLowerCase();
  }
}
