/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Writable } from "node:stream";

import "@noldova/context.core";

import { RuntimePartException } from "../../exceptions/runtime-part.exception.js";
import { DevelopmentDataFolder } from "../development-data-folder.js";
import { StressChatResources } from "./stress-chat-resources.js";
import { StressChatSeeder } from "./stress-chat-seeder.js";

export class StressChatCommand {
  private readonly appFolder: string;
  private readonly environment: NodeJS.ProcessEnv;
  private readonly homeFolder: string;
  private readonly output: Writable;

  public constructor(appFolder: string, environment: NodeJS.ProcessEnv, homeFolder: string, output: Writable) {
    this.appFolder = appFolder;
    this.environment = environment;
    this.homeFolder = homeFolder;
    this.output = output;
  }

  public async runAsync(commandArguments: readonly string[]): Promise<number> {
    const pairs = StressChatCommand.readPairs(commandArguments);
    if (Object.isNull(pairs)) {
      this.output.write(StressChatResources.usage);
      return StressChatResources.usageExitCode;
    }

    try {
      const started = Date.now();
      const project = await new StressChatSeeder(await new DevelopmentDataFolder(this.appFolder, this.environment, this.homeFolder).locateAsync(), this.output).seedAsync(pairs);
      this.output.write(StressChatResources.formatSeeded(pairs, project.rootPath, Date.now() - started));
      return 0;
    }
    catch (error) {
      if (!(error instanceof RuntimePartException))
        throw error;
      this.output.write(`${error.message}\n`);
      return StressChatResources.failureExitCode;
    }
  }

  private static readPairs(commandArguments: readonly string[]): number | null {
    if (commandArguments.length === 0)
      return StressChatResources.defaultPairs;
    const [option, count, ...rest] = commandArguments;
    if (option !== StressChatResources.pairsOption || Object.isUndefined(count) || rest.length > 0 || !StressChatResources.pairsPattern.test(count))
      return null;
    const pairs = Number(count);
    return pairs <= StressChatResources.maximumPairs ? pairs : null;
  }
}
