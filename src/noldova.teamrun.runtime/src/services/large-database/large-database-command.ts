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
import type { LargeChatShape } from "../../models/large-database/large-chat-shape.js";
import { DevelopmentDataFolder } from "../development-data-folder.js";
import { StressChatResources } from "../stress-chat/stress-chat-resources.js";
import { LargeDatabaseResources } from "./large-database-resources.js";
import { LargeDatabaseSeeder } from "./large-database-seeder.js";

export class LargeDatabaseCommand {
  private readonly folder: DevelopmentDataFolder;
  private readonly output: Writable;
  private readonly shapes: readonly LargeChatShape[];

  public constructor(appFolder: string, environment: NodeJS.ProcessEnv, homeFolder: string, output: Writable,
    shapes: readonly LargeChatShape[] = LargeDatabaseResources.shapes) {
    this.folder = new DevelopmentDataFolder(appFolder, environment, homeFolder);
    this.output = output;
    this.shapes = shapes;
  }

  public async runAsync(commandArguments: readonly string[]): Promise<number> {
    const bytes = LargeDatabaseCommand.readBytes(commandArguments);
    if (Object.isNull(bytes)) {
      this.output.write(LargeDatabaseResources.usage);
      return StressChatResources.usageExitCode;
    }

    try {
      await new LargeDatabaseSeeder(await this.folder.locateAsync(), this.output, this.shapes).seedAsync(bytes);
      return 0;
    }
    catch (error) {
      if (!(error instanceof RuntimePartException))
        throw error;
      this.output.write(`${error.message}\n`);
      return StressChatResources.failureExitCode;
    }
  }

  private static readBytes(commandArguments: readonly string[]): number | null {
    const [option, size, ...rest] = commandArguments;
    if (option !== LargeDatabaseResources.sizeOption || Object.isUndefined(size) || rest.length > 0 || !LargeDatabaseResources.sizePattern.test(size) || Number(size) === 0)
      return null;
    return Number(size) * LargeDatabaseResources.bytesPerGigabyte;
  }
}
