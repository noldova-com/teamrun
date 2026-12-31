/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { Writable } from "node:stream";
import "@noldova/context.core";
import { type JsonObject, JsonReader } from "@noldova/context.json";
import {
  AcpClient,
  AcpRequestException,
  AntigravityAgent,
  AntigravityInstaller,
  type AntigravityRelease,
  AntigravityReleaseChannel,
  AntigravityServer,
  CommandRunner,
  ExecutableLocator,
  ExecutableSource,
  NodeProcessStarter,
  ProcessCommand,
  ProcessTerminator,
  ProviderTimings,
  Resources
} from "@noldova/teamrun.providers";

export class AntigravityLatestCheck {
  private static readonly FEED_TIMEOUT: number = 15_000;
  private static readonly UNPACK_TIMEOUT: number = 600_000;
  private readonly output: Writable;

  public constructor(output: Writable) {
    this.output = output;
  }

  public async runAsync(): Promise<number> {
    const key = AntigravityReleaseChannel.keyOf(process.platform, process.arch, Resources.muslLoaderPaths.some(t => existsSync(t)));
    if (Object.isNull(key)) {
      this.output.write(`Google's update feed has no Antigravity CLI for ${process.platform} ${process.arch}.\n`);
      return 1;
    }
    const folder = mkdtempSync(join(tmpdir(), "teamrun-antigravity-latest-"));
    const channel = new AntigravityReleaseChannel(`${Resources.antigravityFeedAddress}${key}${Resources.antigravityManifestExtension}`, process.platform,
      AntigravityLatestCheck.FEED_TIMEOUT);
    const release = await channel.readAsync();
    this.output.write(`Google's update feed names the Antigravity CLI ${release.version} for ${key} at ${release.url}.\n`);
    const home = join(folder, "home");
    const work = join(folder, "work");
    mkdirSync(home);
    mkdirSync(work);
    const environment: NodeJS.ProcessEnv = { HOME: home, USERPROFILE: home, APPDATA: join(home, "roaming"), LOCALAPPDATA: join(home, "local") };
    for (const name of ["PATH", "SystemRoot", "WINDIR", "ComSpec", "PATHEXT", "LANG"])
      if (process.env[name] !== undefined)
        environment[name] = process.env[name];
    const locator = new ExecutableLocator(process.platform, process.arch, (process.env["PATH"] ?? "").split(delimiter), home);
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));
    const installer = new AntigravityInstaller(() => channel.readAsync(), join(folder, "install"), locator.locateTar(), process.platform,
      new CommandRunner(starter), AntigravityLatestCheck.UNPACK_TIMEOUT);
    const program = await installer.install(() => undefined, new AbortController().signal);
    this.output.write(`TeamRun installed it, unchanged, at ${program}.\n`);
    const agent = new AntigravityAgent(() => new AntigravityServer(new ProcessCommand(program, []), ExecutableSource.Managed), process.platform, environment,
      join(folder, "profile"), join(folder, "temp"));
    const launch = agent.launch(null);
    if (launch.command.executable !== program || launch.command.arguments[0] !== Resources.antigravityAcpArgument) {
      this.output.write(`TeamRun would start ${launch.command.executable} ${launch.command.arguments.join(" ")}, not ${program} acp.\n`);
      return 1;
    }
    const client = new AcpClient(launch.command, launch.environment, work, starter, ProviderTimings.createDefault());
    client.start();
    try {
      return await this.talkAsync(client, agent, release, work);
    }
    finally {
      await client.stop();
    }
  }

  private async talkAsync(client: AcpClient, agent: AntigravityAgent, release: AntigravityRelease, folder: string): Promise<number> {
    const initialized = JsonReader.fromValue(await client.request(Resources.acpInitialize, {
      protocolVersion: 1, clientInfo: { name: "teamrun-antigravity-check", version: "1.0.0" },
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false }
    }));
    const version = agent.readVersion(initialized);
    if (version !== release.version) {
      this.output.write(`initialize reported version ${version ?? "none"}, not ${release.version}.\n`);
      return 1;
    }
    this.output.write(`initialize answered with version ${version}.\n`);
    const listed = await this.signedOutAsync(client, Resources.acpSessionList, { cwd: folder });
    if (!listed) {
      this.output.write(`${Resources.acpSessionList} answered without a sign-in, so TeamRun can't tell a signed-out CLI from a signed-in one.\n`);
      return 1;
    }
    const started = await this.signedOutAsync(client, Resources.acpSessionNew, { cwd: folder, mcpServers: [] });
    this.output.write(started ? `${Resources.acpSessionNew} also asked for a sign-in.\n` : `${Resources.acpSessionNew} started a session without a sign-in.\n`);
    return 0;
  }

  private async signedOutAsync(client: AcpClient, method: string, params: JsonObject): Promise<boolean> {
    try {
      await client.request(method, params);
      return false;
    }
    catch (error) {
      if (!(error instanceof AcpRequestException) || error.code !== Resources.acpAuthRequiredCode)
        throw error;
      this.output.write(`${method} answered ${error.code}, asking for a sign-in, as the CLI does without an account: ${error.message}\n`);
      return true;
    }
  }
}

if (import.meta.main)
  process.exitCode = await new AntigravityLatestCheck(process.stdout).runAsync();
