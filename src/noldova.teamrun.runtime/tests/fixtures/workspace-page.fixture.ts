/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type IToolDescriptor, ToolContent, ToolDescriptor, ToolFailure, ToolFailureCode, ToolFailureException, ToolResult } from "@noldova/desktop.runtime";
import "@noldova/context.core";
import { Resources } from "@noldova/teamrun.runtime";

import { RecordingTool } from "./recording-tool.fixture.js";
import type { RegistryToolsContext } from "./registry-tools-context.fixture.js";

export class WorkspacePage {
  public readonly asked: string[] = [];
  public workspace: string;

  public constructor(workspace: string) {
    this.workspace = workspace;
  }

  public register(context: RegistryToolsContext, descriptor: IToolDescriptor): void {
    context.registry.register("browser", new ToolDescriptor(descriptor, [descriptor.name]), new RecordingTool(call => {
      const workspace = String(call.bindings[Resources.browserProfileBinding]);
      this.asked.push(workspace);

      return workspace === this.workspace ? Promise.resolve(new ToolResult([ToolContent.fromText("Clicked.", null)]))
        : Promise.reject(new ToolFailureException(new ToolFailure(ToolFailureCode.Unavailable, "The page is in another workspace.", Resources.browserUnboundCode, [])));
    }), [descriptor.name], { write: () => undefined });
  }
}
