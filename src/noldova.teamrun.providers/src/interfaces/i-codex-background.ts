/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AppServerClient } from "../services/codex/app-server-client.js";
import type { CodexSubAgents } from "../services/codex/codex-sub-agents.js";
import type { CodexTasks } from "../services/codex/codex-tasks.js";

export interface ICodexBackground {
  readonly client: AppServerClient;
  readonly mode: string | null;
  readonly tasks: CodexTasks;
  readonly subAgents: CodexSubAgents;
}
