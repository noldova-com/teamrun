/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import type { IToolDeadline, IToolDescriptor, IToolHints, IToolRiskRange } from "@noldova/desktop.runtime";

import { LowToolRisk } from "./low-tool-risk.fixture.js";
import { ReadOnlyToolHints } from "./read-only-tool-hints.fixture.js";
import { ShortToolDeadline } from "./short-tool-deadline.fixture.js";

export class PullRequestToolDescriptor implements IToolDescriptor {
  public static readonly toolName: string = "git_github_pr_create";

  public readonly name: string = PullRequestToolDescriptor.toolName;
  public readonly description: string = "Opens a pull request.";
  public readonly inputSchema: JsonObject = { type: "object" };
  public readonly hints: IToolHints = new ReadOnlyToolHints();
  public readonly risk: IToolRiskRange = new LowToolRisk();
  public readonly deadline: IToolDeadline = new ShortToolDeadline();
}
