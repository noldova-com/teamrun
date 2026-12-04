/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { mkdtempSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import type { Writable } from "node:stream";
import "@noldova/context.core";
import { JsonReader } from "@noldova/context.json";
import {
  AcpClient,
  AcpRegistryAgent,
  AcpRegistrySource,
  AcpRequestException,
  AntigravityAgent,
  AntigravityInstaller,
  AntigravityRelease,
  AntigravityReleaseChannel,
  CommandRunner,
  ExecutableLocator,
  NodeProcessStarter,
  ProcessCommand,
  ProcessTerminator,
  ProviderTimings,
  Resources
} from "@noldova/teamrun.providers";

export class AntigravityLatestCheck {
  private static readonly REGISTRY_FILE: string = "registry.json";
  private static readonly REGISTRY_TIMEOUT: number = 15_000;
  private static readonly UNPACK_TIMEOUT: number = 600_000;
  private static readonly SIGN_TIMEOUT: number = 60_000;
  private static readonly CODESIGN: string = "/usr/bin/codesign";
  private readonly output: Writable;

  public constructor(output: Writable) {
    this.output = output;
  }

  public async runAsync(): Promise<number> {
    const target = AcpRegistryAgent.targetOf(process.platform, process.arch);
    if (Object.isNull(target)) {
      this.output.write(`The ACP registry names no Antigravity target for ${process.platform} ${process.arch}.\n`);
      return 1;
    }
    const folder = mkdtempSync(join(tmpdir(), "teamrun-antigravity-latest-"));
    const registry = new AcpRegistrySource(Resources.acpRegistryUrl, join(folder, AntigravityLatestCheck.REGISTRY_FILE), 0,
      AntigravityLatestCheck.REGISTRY_TIMEOUT);
    const channel = new AntigravityReleaseChannel(() => registry.readAsync(), target, process.platform);
    const release = await channel.readAsync();
    this.output.write(`The ACP registry names Antigravity's server ${release.version} at ${release.url}.\n`);
    const locator = new ExecutableLocator(process.platform, process.arch, (process.env["PATH"] ?? "").split(delimiter), homedir());
    const starter = new NodeProcessStarter(new ProcessTerminator(process.platform));
    const installDirectory = join(folder, "install");
    const installer = new AntigravityInstaller(() => channel.readAsync(), installDirectory, locator.locateUnzip(), process.platform, process.arch,
      new ProcessCommand(AntigravityLatestCheck.CODESIGN, []), new CommandRunner(starter), AntigravityLatestCheck.UNPACK_TIMEOUT, AntigravityLatestCheck.SIGN_TIMEOUT);
    await installer.install(() => undefined, new AbortController().signal);
    const agent = new AntigravityAgent(chosen => locator.locateAntigravityServer(installDirectory, chosen), process.platform, process.env, join(folder, "profile"),
      join(folder, "temp"));
    const launch = agent.launch(null);
    const client = new AcpClient(launch.command, launch.environment, launch.directory, starter, ProviderTimings.createDefault());
    client.start();
    try {
      return await this.talkAsync(client, agent, release, folder);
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
    try {
      const started = JsonReader.fromValue(await client.request(Resources.acpSessionNew, { cwd: folder, mcpServers: [] }));
      this.output.write(`session/new started session ${started.readNonBlankString("sessionId")}.\n`);
    }
    catch (error) {
      if (!(error instanceof AcpRequestException) || error.code !== Resources.acpAuthRequiredCode)
        throw error;
      this.output.write(`session/new asked for a sign-in, as a server without an account does: ${error.message}\n`);
    }
    return 0;
  }
}

if (import.meta.main)
  process.exitCode = await new AntigravityLatestCheck(process.stdout).runAsync();
