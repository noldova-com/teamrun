/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonReader } from "@noldova/context.json";
import { type ILog, type IProviderKindInstallation, type ITimer, type ITurnListener, NodeTimer, PlanReading, UsageLimit } from "@noldova/teamrun.core";
import type { PlanWindow, Provider } from "@noldova/teamrun.protocol";

import type { IProcessStarter } from "../../interfaces/i-process-starter.js";
import { AcpLimitStop } from "../../models/acp-limit-stop.js";
import type { AppServerClientInfo } from "../../models/app-server-client-info.js";
import type { AntigravityServer } from "../../models/antigravity-server.js";
import { ProcessOrigin } from "../../models/process-origin.js";
import type { ProviderTimings } from "../../models/provider-timings.js";
import { Resources } from "../../resources.js";
import { AcpAdapter } from "../acp/acp-adapter.js";
import type { AcpClient } from "../acp/acp-client.js";
import { CommandRunner } from "../process/command-runner.js";
import { AntigravityAgent } from "./antigravity-agent.js";
import { AntigravityInstallation } from "./antigravity-installation.js";
import { AntigravityLimitResets } from "./antigravity-limit-resets.js";
import { AntigravityServerChoice } from "./antigravity-server-choice.js";
import { AntigravityUsageReader } from "./antigravity-usage.reader.js";

export class AntigravityAdapter extends AcpAdapter {
  private readonly antigravity: AntigravityAgent;
  private readonly runner: CommandRunner;
  private readonly clock: ITimer;
  private readonly usageTimeout: number;
  private readonly resets: AntigravityLimitResets = new AntigravityLimitResets();
  private readonly usageReads: Map<string | null, Promise<readonly PlanWindow[] | null>> = new Map();
  private readonly running: Set<Promise<readonly PlanWindow[] | null>> = new Set();
  private readonly planReads: Set<Promise<void>> = new Set();
  private stopping: AbortController = new AbortController();

  public readonly installation: IProviderKindInstallation;

  public constructor(locate: (chosen: string | null) => readonly AntigravityServer[], installation: IProviderKindInstallation, platform: string,
    environment: NodeJS.ProcessEnv, defaultProfileDirectory: string, tempRoot: string, clientInfo: AppServerClientInfo, starter: IProcessStarter,
    timings: ProviderTimings, timer: ITimer = new NodeTimer(), log: ILog | null = null) {
    const choice = new AntigravityServerChoice(locate);
    const agent = new AntigravityAgent(choice.locate.bind(choice), platform, environment, defaultProfileDirectory, tempRoot, log);
    super(agent, clientInfo, starter, timings, timer, null, log);

    this.antigravity = agent;
    this.runner = new CommandRunner(starter, undefined, timer);
    this.clock = timer;
    this.usageTimeout = timings.requestTimeout;
    this.installation = new AntigravityInstallation(installation, choice, () => this.readServerVersion());
  }

  public override async readPlanUsage(provider: Provider | null): Promise<PlanReading | null> {
    const listed = await this.listModels(provider).catch(() => null);
    if (Object.isNull(listed) || listed.signedIn !== true)
      return null;
    const plan = this.antigravity.planName;
    const windows = await this.readSettled(provider);
    return Object.isNull(windows) ? null : new PlanReading(windows, plan);
  }

  public override async shutdown(): Promise<void> {
    this.stopping.abort();
    this.stopping = new AbortController();
    await Promise.all([...this.planReads, ...this.running]);
    await super.shutdown();
  }

  protected override reportPlanUsage(_client: AcpClient, provider: Provider | null, listener: ITurnListener, _reply: string): Promise<void> {
    const readAt = new Date().toISOString();
    const read: Promise<void> = this.readSettled(provider).then(t => AcpAdapter.reportPlanAsync(listener, t, readAt)).catch(() => undefined)
      .finally(() => this.planReads.delete(read));
    this.planReads.add(read);
    return Promise.resolve();
  }

  protected override async readLimitStop(notice: string, answer: JsonReader, provider: Provider | null, model: string | null, listener: ITurnListener)
    : Promise<AcpLimitStop | null> {
    const now = this.clock.now();
    const readAt = new Date().toISOString();
    const pool = this.descriptor.limitPoolOf(model);
    const windows = await this.startUsage(provider) ?? [];
    if (this.resets.hasRoom(windows, pool) && answer.hasField(Resources.usageField))
      return null;
    const delay = AntigravityAgent.resetDelayOf(notice);
    const shown = this.resets.stop(AntigravityAdapter.idOf(provider), pool, windows, Object.isNull(delay) ? null : now + delay, now);
    await AcpAdapter.reportPlanAsync(listener, shown, readAt);
    const limit = new UsageLimit(AntigravityLimitResets.latestOf(shown, pool));
    return new AcpLimitStop(notice.replace(Resources.antigravityLimitMark, String.empty).trim(), limit);
  }

  private async readSettled(provider: Provider | null): Promise<readonly PlanWindow[] | null> {
    const windows = await (this.usageReads.get(AntigravityAdapter.idOf(provider)) ?? this.startUsage(provider));
    return Object.isNull(windows) ? null : this.resets.settle(AntigravityAdapter.idOf(provider), windows, this.clock.now());
  }

  private startUsage(provider: Provider | null): Promise<readonly PlanWindow[] | null> {
    const key = AntigravityAdapter.idOf(provider);
    const read: Promise<readonly PlanWindow[] | null> = this.runUsage(provider).catch(() => null).finally(() => {
      this.running.delete(read);
      if (this.usageReads.get(key) === read)
        this.usageReads.delete(key);
    });
    this.running.add(read);
    this.usageReads.set(key, read);
    return read;
  }

  private async runUsage(provider: Provider | null): Promise<readonly PlanWindow[] | null> {
    const stopping = this.stopping.signal;
    const launch = this.antigravity.usageLaunch(provider, await this.runner.readEnvironmentAsync(this.antigravity.baseEnvironment));
    const origin = new ProcessOrigin(this.descriptor.id, AntigravityAdapter.idOf(provider));
    const result = await this.runner.run(launch.command.withOrigin(origin), launch.environment, this.usageTimeout, stopping, launch.directory);
    return result.succeeded ? AntigravityUsageReader.read(result.stdout) : null;
  }

  private static idOf(provider: Provider | null): string | null {
    return provider?.id ?? null;
  }
}
