/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { tmpdir } from "node:os";

import "@noldova/context.core";

import { Resources } from "../../resources.js";
import type { StartedProcess } from "../process/started-process.js";
import { LocalResources } from "./local-resources.js";
import { LocalShell } from "./local-shell.js";
import type { LocalSources } from "./local-sources.js";

export class LocalModuleSearch {
  private readonly sources: LocalSources;
  private shell: StartedProcess | null = null;

  public constructor(sources: LocalSources) {
    this.sources = sources;
  }

  public startOnce(environment: NodeJS.ProcessEnv): void {
    if (this.sources.platform !== LocalResources.windowsPlatform || !Object.isNull(this.shell))
      return;
    this.shell = this.sources.starter.start(LocalShell.commandOf(LocalShell.moduleSearch, this.sources.platform).inOwnGroup(), environment, tmpdir());
    this.shell.on(Resources.errorEvent, () => undefined);
    this.shell.stdin.end();
    this.shell.stdout.resume();
    this.shell.stderr.resume();
  }

  public stop(): void {
    this.shell?.kill();
  }
}
