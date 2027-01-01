/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ForkedSession, InstructionKey, OwnMcpServer, Provider, ProviderKind, ProviderMode, ProviderModelList, ProviderSignInCommand, SharedMcpServerDefinition, UsageResetAnswer } from "@noldova/teamrun.protocol";

import type { SessionCarry } from "../enums/session-carry.js";
import type { CheckerReach } from "../enums/checker-reach.js";
import type { ForkRequest } from "../models/fork-request.js";
import type { PlanReading } from "../models/plan-reading.js";
import type { ProfileSearch } from "../models/profile-search.js";
import type { SessionCompaction } from "../models/session-compaction.js";
import type { SharedMcpRefusal } from "../models/shared-mcp-refusal.js";
import type { SignInCheck } from "../models/sign-in-check.js";
import type { TurnReminder } from "../models/turn-reminder.js";
import type { TurnRequest } from "../models/turn-request.js";
import type { TurnResult } from "../models/turn-result.js";
import type { IProviderKindInstallation } from "./i-provider-kind-installation.js";
import type { ISecretWait } from "./i-secret-wait.js";
import type { ISignInListener } from "./i-sign-in-listener.js";
import type { ITurnListener } from "./i-turn-listener.js";

export interface IProviderAdapter {
  readonly descriptor: ProviderKind;
  readonly installation?: IProviderKindInstallation | undefined;
  readonly profileSearch?: ProfileSearch;
  readonly modes: readonly ProviderMode[];
  readonly defaultMode: string | null;
  readonly explorerMode?: string;
  readonly explorerUnavailable?: string;
  readonly subAgentUnavailable?: string | undefined;
  readonly backgroundSubAgentsNote?: InstructionKey | null;
  readonly takesTeamRunTools?: boolean;
  readonly answersPersonByTool?: boolean;
  readonly takesNotes?: boolean;
  readonly promptMaximumBytes?: number;
  readonly hasSlowSummaries?: boolean;
  readonly planMode?: string | null;
  readonly planExitKind?: string | null;

  checkSignIn(provider: Provider): Promise<SignInCheck>;
  checkFoundSignIn?(provider: Provider): Promise<SignInCheck>;
  refreshDescriptorAsync?(): Promise<void>;
  prepareProfile?(provider: Provider): void;
  signIn(provider: Provider, signal: AbortSignal, listener: ISignInListener): Promise<void>;
  readSignInCommand?(provider: Provider): Promise<ProviderSignInCommand | null>;
  signOut?(provider: Provider): Promise<void>;
  listModels(provider: Provider | null, refresh?: boolean, workingDirectory?: string | null, wait?: ISecretWait | null): Promise<ProviderModelList>;
  runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult>;
  readPlanUsage?(provider: Provider | null): Promise<PlanReading | null>;
  useUsageResetAsync?(provider: Provider, resetId: string | null, attemptKey: string): Promise<UsageResetAnswer>;
  askIsolated?(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult | null>;
  checkerReachAsync?(): Promise<CheckerReach>;
  plansFirst?(nativeSessionIds: readonly string[]): Promise<readonly string[]>;
  sharedServerUnavailable?(server: SharedMcpServerDefinition, provider: Provider, workingDirectory: string | null): SharedMcpRefusal | null;
  sharedServerNamespaceOf?(name: string): string;
  savedSecretsUnavailable?(server: SharedMcpServerDefinition): SharedMcpRefusal | null;
  listOwnMcpServers?(provider: Provider | null): Promise<readonly OwnMcpServer[] | null>;
  forkSession(request: ForkRequest): Promise<ForkedSession>;
  hasSessionAsync?(provider: Provider | null, nativeSessionId: string): Promise<boolean>;
  closeSessions?(nativeSessionIds: readonly string[]): Promise<void>;
  leaveSessionsAsync?(nativeSessionIds: readonly string[]): Promise<void>;
  retireProgramsAsync?(replacesFiles: boolean): Promise<void>;
  openSessionAsync?(request: TurnRequest, reminder: TurnReminder, listener: ITurnListener, signal: AbortSignal): Promise<void>;
  sessionOpenedAt?(nativeSessionId: string): number | null;
  readCompaction?(provider: Provider | null, nativeSessionId: string, wait?: ISecretWait | null): Promise<string | null>;
  carrySession?(from: Provider | null, to: Provider, nativeSessionId: string): Promise<SessionCarry>;
  compactSessionAsync?(compaction: SessionCompaction, signal: AbortSignal): Promise<void>;
  isMovingModel?(provider: Provider, model: string): boolean;
  compactsOwnSessionAt?(windowTokens: number): boolean;
  formatQuestionReply?(replyTo: string, question: string, answer: string): string;
  releaseProviderAsync?(provider: Provider): Promise<void>;
  leaveAccount?(provider: Provider): void;
  shutdown(): Promise<void>;
}
