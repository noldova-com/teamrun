/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Assert } from "@noldova/context.testing";
import { type ForkRequest, type IProviderAdapter, type ISignInListener, type ITurnListener, SignInCheck, TurnDetail, TurnOutcome, type TurnRequest, TurnResult,
  TurnStart } from "@noldova/teamrun.core";
import { AuthStatus, DetailKind, type ForkedSession, ObservedSettings, type Provider, ProviderKind, ProviderMode, ProviderModel,
  ProviderModelList } from "@noldova/teamrun.protocol";

export class ReportingAdapter implements IProviderAdapter {
  public static readonly id: string = "reporting";
  public static readonly handOff: string = "Hand it down";
  public static readonly task: string = "Check the build";
  public static readonly answer: string = "The build passes.";

  public readonly descriptor: ProviderKind = new ProviderKind(ReportingAdapter.id, "Reporting provider", true, false);
  public readonly modes: readonly ProviderMode[] = [new ProviderMode("ask", "Ask", null, false, false, false, true)];
  public readonly defaultMode: string | null = "ask";
  public readonly takesTeamRunTools: boolean = true;
  public readonly prompts: string[] = [];
  public readonly woken: PromiseWithResolvers<void> = Promise.withResolvers<void>();
  public reportId: string = String.empty;

  public checkSignIn(_provider: Provider): Promise<SignInCheck> {
    return Promise.resolve(new SignInCheck(AuthStatus.LoggedIn, null, "1.0.0", null));
  }

  public signIn(_provider: Provider, _signal: AbortSignal, _listener: ISignInListener): Promise<void> {
    return Promise.resolve();
  }

  public listModels(_provider: Provider | null): Promise<ProviderModelList> {
    return Promise.resolve(new ProviderModelList([new ProviderModel("model", "model", "Fixture", ["high"], true, null, true)], true));
  }

  public async runTurn(request: TurnRequest, listener: ITurnListener, signal: AbortSignal): Promise<TurnResult> {
    const observed = new ObservedSettings(ReportingAdapter.id, "model", "high", "1.0.0");
    await listener.onStartedAsync(new TurnStart(`session-${this.prompts.length}`, false));
    await listener.onObservedAsync(observed);
    this.prompts.push(request.prompt);
    if (request.prompt.includes(ReportingAdapter.answer))
      this.woken.resolve();
    else if (request.prompt.includes(ReportingAdapter.handOff)) {
      Assert.isNotNull(request.tools);
      await request.tools.host.callToolAsync("teamrun_message_report", { teammate_id: this.reportId, text: ReportingAdapter.task }, signal);
    }
    else if (request.prompt.includes(ReportingAdapter.task))
      await listener.onDetailAsync(new TurnDetail(DetailKind.Text, ReportingAdapter.answer, null, null));

    return new TurnResult(TurnOutcome.Completed, `session-${this.prompts.length}`, observed, null);
  }

  public forkSession(_request: ForkRequest): Promise<ForkedSession> {
    return Promise.reject(new Error("The fixture forks no sessions."));
  }

  public shutdown(): Promise<void> {
    return Promise.resolve();
  }
}
