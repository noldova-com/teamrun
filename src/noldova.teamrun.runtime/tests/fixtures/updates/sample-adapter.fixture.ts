/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ApprovalAsk, type ForkRequest, type IProviderAdapter, type ISignInListener, type ITurnListener, ProviderKindRegistry, SignInCheck, TurnDetail,
  TurnOutcome, type TurnRequest, TurnResult, TurnStart } from "@noldova/teamrun.core";
import { ApprovalKind, ApprovalOption, ApprovalOutcome, ApprovalScope, AuthStatus, DetailKind, type ForkedSession, ObservedSettings, type Provider,
  ProviderKind, ProviderMode, ProviderModel, ProviderModelList } from "@noldova/teamrun.protocol";
import type { IProviderKindRegistryFactory } from "@noldova/teamrun.runtime";

import { SampleTurn } from "./sample-turn.fixture.js";

export class SampleAdapter implements IProviderAdapter {
  public static readonly model: string = "sample-large";
  public static readonly effort: string = "high";
  public static readonly mode: string = "ask";

  public readonly descriptor: ProviderKind;
  public readonly modes: readonly ProviderMode[] = [new ProviderMode(SampleAdapter.mode, "Ask", null, false, false, false, true)];
  public readonly defaultMode: string | null = SampleAdapter.mode;
  public turn: SampleTurn = SampleTurn.Text;
  public text: string = "Done.";
  private turns: number = 0;
  private held: PromiseWithResolvers<void> = Promise.withResolvers<void>();

  public constructor(kind: string, name: string) {
    this.descriptor = new ProviderKind(kind, name, true, false, null, null, false, null, false, null, false, null, null, false, false,
      { resume: false, fork: false, ownMcpServersUnavailable: null }, null, false, true);
  }

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    const model = new ProviderModel(SampleAdapter.model, "Sample Large", "A sample model", ["medium", SampleAdapter.effort], true, null, true);
    return Promise.resolve(new ProviderModelList([model], true));
  }

  public async runTurn(_request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const session = `${this.descriptor.id}-session-${++this.turns}`;
    const observed = new ObservedSettings(this.descriptor.id, SampleAdapter.model, SampleAdapter.effort, "1.0.0");
    await listener.onStartedAsync(new TurnStart(session, false));
    await listener.onObservedAsync(observed);
    if (this.turn === SampleTurn.Steps)
      await SampleAdapter.workAsync(listener);
    if (this.turn === SampleTurn.Approval)
      await listener.onApprovalRequested(SampleAdapter.ask());
    await listener.onDetailAsync(new TurnDetail(DetailKind.Text, this.text, null, null));
    if (this.turn === SampleTurn.Hold) {
      const aborted = Promise.withResolvers<void>();
      signal.addEventListener("abort", () => aborted.resolve(), { once: true });
      this.held.resolve();
      await aborted.promise;
      return new TurnResult(TurnOutcome.Interrupted, session, observed, null);
    }
    return this.turn === SampleTurn.Failure
      ? new TurnResult(TurnOutcome.Failed, session, observed, "The sample provider stopped.")
      : new TurnResult(TurnOutcome.Completed, session, observed, null);
  }

  public async whenHeldAsync(): Promise<void> {
    await this.held.promise;
    this.held = Promise.withResolvers<void>();
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The sample provider forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }

  public static registriesOf(adapters: readonly SampleAdapter[]): IProviderKindRegistryFactory {
    const registry = new ProviderKindRegistry();
    for (const adapter of adapters)
      registry.register(adapter);
    return { create: () => registry };
  }

  private static async workAsync(listener: ITurnListener): Promise<void> {
    await listener.onDetailAsync(new TurnDetail(DetailKind.Reasoning, "The page needs a heading first.", null, "reasoning"));
    const command = "npm run build";
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, command, { command, status: "inProgress" }, "build"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.Command, command, { command, status: "completed", exitCode: 0, output: "Built 3 pages." }, "build"));
    await listener.onDetailAsync(new TurnDetail(DetailKind.FileChange, "index.html", { files: ["index.html"], status: "completed" }, "change"));
  }

  private static ask(): ApprovalAsk {
    return new ApprovalAsk("ask-1", ApprovalKind.Command, "command", "npm publish", { command: "npm publish" }, [
      new ApprovalOption("allow", "Allow once", ApprovalOutcome.Approved, ApprovalScope.Once),
      new ApprovalOption("deny", "Deny", ApprovalOutcome.Denied, ApprovalScope.Once)
    ]);
  }
}
