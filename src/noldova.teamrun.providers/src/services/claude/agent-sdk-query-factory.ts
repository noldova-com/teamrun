/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Options, type Query, type SDKUserMessage, type SpawnedProcess, type SpawnOptions, query } from "@anthropic-ai/claude-agent-sdk";

import "@noldova/context.core";

import type { IClaudeQuery } from "../../interfaces/i-claude-query.js";
import type { IClaudeQueryFactory } from "../../interfaces/i-claude-query-factory.js";
import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import { ProcessCommand } from "../../models/process-command.js";
import type { ProcessOrigin } from "../../models/process-origin.js";
import type { ProcessSecret } from "../../models/process-secret.js";
import { Resources } from "../../resources.js";

export class AgentSdkQueryFactory implements IClaudeQueryFactory {
  private readonly starter: IProcessStarter;

  public constructor(starter: IProcessStarter) {
    this.starter = starter;
  }

  public start(prompt: string | AsyncIterable<SDKUserMessage>, options: Options, origin: ProcessOrigin, secret: ProcessSecret | null, onExit?: (code: number | null, signal: string | null) => void): IClaudeQuery {
    return query({ prompt, options: { ...options, settingsDelivery: Resources.claudeSettingsDelivery,
      spawnClaudeCodeProcess: t => this.spawn(t, options.stderr, origin, secret, onExit) } }) as Query
      & Pick<IClaudeQuery, "getSettings" | "cancelAsyncMessage">;
  }

  private spawn(options: SpawnOptions, stderr: ((data: string) => void) | undefined, origin: ProcessOrigin, secret: ProcessSecret | null, onExit?: (code: number | null, signal: string | null) => void): SpawnedProcess {
    const child = this.starter.start(new ProcessCommand(options.command, options.args, origin).withSecret(secret), options.env,
      options.cwd ?? null, options.signal);
    let exitCode: number | null = null;
    child.once(Resources.exitEvent, (code: number | null, signal: string | null) => {
      exitCode = code;
      if (!child.killed && !options.signal.aborted)
        onExit?.(code, signal);
    });
    child.stderr.setEncoding(Resources.utf8Encoding);
    child.stderr.on(Resources.dataEvent, (chunk: string) => stderr?.(chunk));

    return {
      stdin: child.stdin,
      stdout: child.stdout,
      get killed(): boolean {
        return child.killed;
      },
      get exitCode(): number | null {
        return exitCode;
      },
      get signalCode(): NodeJS.Signals | null {
        return child.signalCode;
      },
      kill: child.kill.bind(child),
      on: child.on.bind(child),
      once: child.once.bind(child),
      off: child.off.bind(child)
    };
  }
}
