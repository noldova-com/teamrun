/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { rmSync } from "node:fs";
import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { type ILog, ProfileSearch, SharedMcpRefusal } from "@noldova/teamrun.core";
import { InstructionKey, type Provider, ProviderKind, ProviderMode, type ProviderModel, ProviderProfile, type RequestedSettings, type SharedMcpTransport } from "@noldova/teamrun.protocol";

import { ExecutableNotFoundException } from "../../exceptions/executable-not-found.exception.js";
import type { IAcpAgent } from "../../interfaces/i-acp-agent.js";
import type { IAcpSignOutReader } from "../../interfaces/i-acp-sign-out.reader.js";
import type { IAcpAccountReader } from "../../interfaces/i-acp-account.reader.js";
import type { IAcpQuestionReader } from "../../interfaces/i-acp-question.reader.js";
import type { IAcpToDoReader } from "../../interfaces/i-acp-to-do.reader.js";
import type { IAcpUsageReader } from "../../interfaces/i-acp-usage.reader.js";
import { AcpLaunch } from "../../models/acp-launch.js";
import { AcpMcpTool } from "../../models/acp-mcp-tool.js";
import type { AcpModelMember } from "../../models/acp-model-member.js";
import type { AcpPermissionSwitch } from "../../models/acp-permission-switch.js";
import { AntigravityRelease } from "../../models/antigravity-release.js";
import type { AntigravityServer } from "../../models/antigravity-server.js";
import { ProviderAbilityTable } from "../../models/provider-ability-table.js";
import { Resources } from "../../resources.js";
import { AntigravityEnvironment } from "./antigravity-environment.js";
import { AntigravityInstructions } from "./antigravity-instructions.js";
import { AntigravityProfile } from "./antigravity-profile.js";

export class AntigravityAgent implements IAcpAgent {
  private readonly locate: (chosen: string | null) => AntigravityServer | null;
  private readonly platform: string;
  private readonly defaultProfileDirectory: string;
  private readonly tempRoot: string;
  private readonly log: ILog | null;
  private cleared: boolean = false;
  private plan: string | null = null;

  public readonly descriptor: ProviderKind;
  public readonly baseEnvironment: NodeJS.ProcessEnv;
  public readonly profileSearch: ProfileSearch = new ProfileSearch([], [Resources.profileMarker]);
  public readonly toolTitle: string = Resources.antigravityToolTitle;
  public readonly authMethod: string = Resources.antigravityAuthMethod;
  public readonly authMeta: JsonObject | null = null;
  public readonly initializeMeta: JsonObject | null = null;
  public readonly stopReasons: readonly string[] = [Resources.acpRefusal];
  public readonly prefersResume: boolean = true;
  public readonly forkMethods: readonly string[] = [];
  public readonly sendsResourceLinks: boolean = false;
  public readonly signInUnavailable: string = Resources.antigravitySignInUnavailable;
  public readonly signOut: IAcpSignOutReader | null = null;
  public readonly logsOut: boolean = true;
  public readonly authenticates: boolean = false;
  public readonly signInProbe: string = Resources.acpSessionList;
  public readonly effortAtLaunch: boolean = false;
  public readonly modelAtLaunch: boolean = false;
  public readonly fallbackModels: readonly string[] = [];
  public readonly compacts: boolean = false;
  public readonly compactsIfListed: boolean = true;
  public readonly sharedServerTransports: readonly SharedMcpTransport[] = [];
  public readonly sharedServerRefusal: SharedMcpRefusal | null = new SharedMcpRefusal(Resources.antigravitySharedServersKept,
    Resources.antigravitySharedServersKeptShort);
  public readonly followsTasks: boolean = false;
  public readonly backgroundSubAgentsNote: InstructionKey | null = InstructionKey.SubAgentsAcp;
  public readonly subAgentUnavailable: string | undefined = Resources.acpSubAgentUnavailable;
  public readonly routedMcpTool: string | null = null;
  public readonly awaitsTeamRunTools: boolean = false;
  public readonly usage: IAcpUsageReader | null = null;
  public readonly account: IAcpAccountReader | null = null;
  public readonly toDos: IAcpToDoReader | null = null;
  public readonly levelNames: Readonly<Record<string, string>> = Resources.antigravityLevelNames;
  public readonly questions: IAcpQuestionReader | null = null;
  public readonly interactiveSignIn: boolean = true;
  public readonly modes: readonly ProviderMode[] = [
    new ProviderMode(Resources.antigravityDefaultMode, Resources.antigravityDefaultModeName, Resources.antigravityDefaultModeDescription, false, false, false,
      true),
    new ProviderMode(Resources.antigravityAcceptEditsMode, Resources.antigravityAcceptEditsModeName, Resources.antigravityAcceptEditsModeDescription, false,
      false, true),
    new ProviderMode(Resources.antigravityAutoMode, Resources.antigravityAutoModeName, Resources.antigravityAutoModeDescription, false, false, true),
    new ProviderMode(Resources.antigravityPlanMode, Resources.antigravityPlanModeName, Resources.antigravityPlanModeDescription, false, false, false, true),
    new ProviderMode(Resources.antigravityYoloMode, Resources.antigravityYoloModeName, Resources.antigravityYoloModeDescription, true)];
  public readonly defaultMode: string | null = Resources.antigravityDefaultMode;
  public readonly isolatedMode: string = Resources.antigravityDefaultMode;
  public readonly planMode: string = Resources.antigravityPlanMode;
  public readonly permissionSwitch: AcpPermissionSwitch | null = null;
  public readonly launchMode: string = Resources.antigravityYoloMode;

  public constructor(locate: (chosen: string | null) => AntigravityServer | null, platform: string, environment: NodeJS.ProcessEnv, defaultProfileDirectory: string,
    tempRoot: string, log: ILog | null = null) {
    this.descriptor = new ProviderKind(Resources.antigravityKindId, Resources.antigravityDisplayName, true, true, null,
      new ProviderProfile(Resources.antigravityHomeVariable, null, defaultProfileDirectory),
      true, null, false, Resources.antigravityOneAccountPerComputer, false, null, ProviderAbilityTable.antigravity, false, false,
      { resume: false, fork: false, ownMcpServersUnavailable: null }, null, true, true, true, false, [], false, Resources.antigravityLimitPools);
    this.locate = locate;
    this.platform = platform;
    this.baseEnvironment = environment;
    this.defaultProfileDirectory = defaultProfileDirectory;
    this.tempRoot = tempRoot;
    this.log = log;
  }

  public get planName(): string | null {
    return this.plan;
  }

  public static resetDelayOf(notice: string): number | null {
    const parts = Resources.antigravityLimitPattern.exec(notice)?.slice(1) ?? [];
    return parts.every(t => Object.isUndefined(t)) ? null
      : parts.reduce((sum, part, index) => sum + Number(part ?? 0) * Resources.antigravityResetUnits[index]!, 0);
  }

  public launch(provider: Provider | null, requested: RequestedSettings | null = null, _workingDirectory: string | null = null,
    _approvedTools: readonly string[] | null = null, environment: NodeJS.ProcessEnv = this.baseEnvironment, chatTurn: boolean = false): AcpLaunch {
    const server = this.serverOf(provider);
    const profile = this.profileOf(provider);
    if (chatTurn)
      for (const failure of profile.linkPersonFiles(AntigravityInstructions.home(environment, this.platform)))
        this.log?.write(failure);
    const home = chatTurn ? profile.directory : profile.prepareHiddenHome();
    const unrestricted = requested?.mode === this.launchMode ? [Resources.antigravityUnrestrictedArgument] : [];
    const command = server.command.withArguments(Resources.antigravityAcpArgument, Resources.antigravityGeminiDirArgument, home, ...unrestricted);
    return new AcpLaunch(command, AntigravityEnvironment.build(this.platform, environment, profile), profile.directory);
  }

  public usageLaunch(provider: Provider | null, environment: NodeJS.ProcessEnv): AcpLaunch {
    const server = this.serverOf(provider);
    const profile = this.profileOf(provider);
    return new AcpLaunch(server.command.withArguments(Resources.antigravityUsageArgument, Resources.jsonArgument),
      AntigravityEnvironment.build(this.platform, environment, profile), profile.directory);
  }

  public isLimitNotice(text: string): boolean {
    return Resources.antigravityLimitPattern.test(text);
  }

  public readSession(session: JsonReader): void {
    const tier = AntigravityAgent.childOf(AntigravityAgent.childOf(AntigravityAgent.childOf(session, Resources.acpMetaField), Resources.antigravityKindId),
      Resources.antigravityTierField);
    const name = tier?.toJson()[Resources.nameField];
    this.plan = Object.isString(name) && !String.isNullOrWhitespace(name) ? name : null;
  }

  public readLevels(session: JsonReader, models: readonly string[], levels: readonly string[]): ReadonlyMap<string, readonly string[]> {
    const listed = (AntigravityAgent.childOf(session, Resources.acpModelsField)?.readObjectArray(Resources.acpAvailableModelsField) ?? [])
      .map(t => t.readNonBlankString(Resources.acpModelIdField));
    const order = [...new Set([...Resources.antigravityLevels, ...levels])];
    const longest = models.toSorted((left, right) => right.length - left.length);
    const ids = listed.flatMap((id): [string, string][] => {
      const model = longest.find(t => id === t || id.startsWith(`${t}-`));
      return Object.isUndefined(model) ? [] : [[model, id.slice(model.length + 1)]];
    });
    return new Map(ids.map(([model]): [string, readonly string[]] => [model, order.filter(t => ids.some(([other, level]) => other === model && level === t))]));
  }

  public isSignedIn(_provider: Provider | null): boolean | null {
    return null;
  }

  public readModels(_initialized: JsonReader): readonly ProviderModel[] | null {
    return null;
  }

  public readVersion(initialized: JsonReader): string | null {
    const info = initialized.hasField(Resources.acpAgentInfoField) ? initialized.readNullableObject(Resources.acpAgentInfoField) : null;
    return info?.readOptionalString(Resources.acpVersionField) ?? null;
  }

  public readSignInMethod(_initialized: JsonReader): string | null {
    return this.authMethod;
  }

  public readEffort(_session: JsonReader): string | null {
    return null;
  }

  public mcpToolOf(tool: JsonReader): AcpMcpTool | null {
    return tool.toJson()[Resources.nameField] === Resources.antigravityMcpToolName
      ? AcpMcpTool.read(tool, [Resources.acpRawInputField], Resources.antigravityMcpServerField, Resources.antigravityMcpToolField,
        Resources.antigravityMcpArgumentsField, Resources.antigravityMcpToolName) : null;
  }

  public memberOf(_value: string, _name: string): AcpModelMember | null {
    return null;
  }

  public sessionMeta(): JsonObject | null {
    return null;
  }

  public formatUnsupported(version: string | null): string | null {
    return AntigravityRelease.accepts(version) ? null : Resources.formatAntigravityUnsupported(version);
  }

  public formatSignIn(_provider: Provider | null): string {
    return Resources.antigravitySignIn;
  }

  public formatStopped(reason: string): string {
    return Resources.formatAntigravityStopped(reason);
  }

  public readHomeInstructions(environment: NodeJS.ProcessEnv, workingDirectory: string | null = null): string | null {
    return AntigravityInstructions.read(environment, this.platform, workingDirectory);
  }

  private serverOf(provider: Provider | null): AntigravityServer {
    const chosen = provider?.binaryPath ?? null;
    const server = this.locate(chosen);
    if (Object.isNull(server))
      throw new ExecutableNotFoundException(Object.isNull(chosen) ? Resources.antigravityNotFound : Resources.formatAntigravityChosenNotFound(chosen));
    return server;
  }

  private profileOf(provider: Provider | null): AntigravityProfile {
    if (!this.cleared) {
      this.cleared = true;
      rmSync(this.tempRoot, { recursive: true, force: true, maxRetries: Resources.removeRetries });
    }
    const profile = new AntigravityProfile(provider?.profileDir ?? this.defaultProfileDirectory, this.tempRoot);
    profile.prepare();
    return profile;
  }

  private static childOf(reader: JsonReader | null, field: string): JsonReader | null {
    return Object.isNull(reader) || !reader.hasField(field) ? null : reader.readNullableObject(field);
  }
}
