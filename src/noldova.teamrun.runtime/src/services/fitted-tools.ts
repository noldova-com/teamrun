/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IToolDescriptor, IToolHandler, Registration } from "@noldova/desktop.runtime";

import type { IPageToolRegistry } from "../interfaces/pages/i-page-tool-registry.js";
import { FittedTool } from "./fitted-tool.js";

export class FittedTools implements IPageToolRegistry {
  private readonly tools: IPageToolRegistry;

  public constructor(tools: IPageToolRegistry) {
    this.tools = tools;
  }

  public register(descriptor: IToolDescriptor, handler: IToolHandler): Registration {
    return this.tools.register(descriptor, new FittedTool(handler));
  }
}
