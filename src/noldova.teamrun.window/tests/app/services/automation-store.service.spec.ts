/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { GitRemote, GitStatus, RemoteTransport } from "@noldova/git.protocol";
import { Automation, AutomationAgreeParams, AutomationHoldParams, AutomationIdParams, AutomationModeLevel, AutomationOffer, AutomationRepeat,
  AutomationRule, AutomationRun, AutomationRunState, AutomationSaveParams, AutomationsPayload, AutomationSwitchParams, AutomationTime, EventName,
  MethodName } from "@noldova/teamrun.protocol";

import { AutomationStoreService } from "../../../src/app/services/automation-store.service";
import { EngineResync } from "../../../src/app/services/engine-resync";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../fixtures/pull-request-samples.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("AutomationStoreService", () => {
  const rule = new AutomationRule("Morning check", "alice", null, null, "Look at what is new.", null,
    new AutomationTime(AutomationRepeat.Daily, "09:00", null, [], null), null);
  const opened = new AutomationModeLevel("claude", "ask", 1);
  const shown = new AutomationModeLevel("claude", "read", 0);
  const automation = new Automation("a1", rule, true, null, null, null, null, opened);
  const run = (id: string, automationId: string): AutomationRun =>
    new AutomationRun(id, automationId, "Morning check", AutomationRunState.Done, SampleData.timestamp, null, null, null, null, null);
  const payload = (isHeld: boolean): AutomationsPayload => new AutomationsPayload([automation], [run("r2", "a1"), run("r1", "a1")], isHeld);
  let context: FakeWindowPartContext;
  let store: AutomationStoreService;

  const create = (configure: (context: FakeWindowPartContext) => void = () => undefined): void => {
    context = SampleData.createContext().answer(MethodName.AutomationList, () => payload(false).toJson());
    configure(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, AutomationStoreService] });
    store = TestBed.inject(AutomationStoreService);
  };

  it("reads the automations, follows what the runtime tells and reads again on a resync, until it is gone", async () => {
    create();
    expect([store.shown(), store.lastRunOf(automation)]).toEqual([null, null]);
    await Wait.until(() => expect(store.shown()?.isHeld).toBe(false));
    expect([store.lastRunOf(automation)?.id, store.lastRunOf(new Automation("a2", rule, true, null, null, null))]).toEqual(["r2", null]);

    context.emit(EventName.AutomationsChanged, new AutomationsPayload([automation], [run("skipped", "a1"),
      new AutomationRun("open", "a1", "Morning check", AutomationRunState.WaitsForPerson, SampleData.timestamp, SampleData.timestamp, null, null, "c1", null)], false).toJson());
    expect(store.lastRunOf(automation)?.id).toBe("open");
    context.emit(EventName.AutomationsChanged, payload(true).toJson());
    expect(store.shown()?.isHeld).toBe(true);
    EngineResync.request(context);
    await Wait.until(() => expect(store.shown()?.isHeld).toBe(false));

    TestBed.resetTestingModule();
    context.emit(EventName.AutomationsChanged, payload(true).toJson());
    expect(store.shown()?.isHeld).toBe(false);
  });

  it("keeps what the runtime told while a list was on its way, since that list may be older", async () => {
    const late = new DeferredResponse();
    create(t => t.answer(MethodName.AutomationList, () => late.promise));
    context.emit(EventName.AutomationsChanged, payload(false).toJson());
    late.resolve(payload(true).toJson());
    await late.promise;
    await Wait.until(() => expect(context.allParametersOf(MethodName.AutomationList)).toHaveLength(1));
    const kept = store.shown()?.isHeld;
    context.answer(MethodName.AutomationList, () => payload(true).toJson());
    EngineResync.request(context);

    await Wait.until(() => expect(store.shown()?.isHeld).toBe(true));
    expect(kept).toBe(false);
  });

  it("sends each change, shows what it answers and says while one runs that it is busy", async () => {
    create();
    await Wait.until(() => expect(store.shown()?.isHeld).toBe(false));
    const late = new DeferredResponse();
    context.answer(MethodName.AutomationSave, () => late.promise);
    for (const method of [MethodName.AutomationRemove, MethodName.AutomationSwitch, MethodName.AutomationRunNow, MethodName.AutomationStop, MethodName.AutomationHold,
      MethodName.AutomationAgree])
      context.answer(method, () => payload(false).toJson());

    const saving = store.saveAsync(automation, rule, shown);
    const isBusy = store.isBusy();
    late.resolve(payload(true).toJson());
    expect([await saving, isBusy, store.isBusy(), store.shown()?.isHeld]).toEqual([null, true, false, true]);
    expect(await Promise.all([store.removeAsync(automation), store.switchAsync(automation, false), store.runNowAsync(automation), store.stopAsync(automation),
      store.holdAsync(true), store.agreeAsync(automation, new AutomationOffer("k1", "Allow it"))])).toEqual([null, null, null, null, null, null]);

    const id = new AutomationIdParams("a1").toJson();
    expect([MethodName.AutomationSave, MethodName.AutomationRemove, MethodName.AutomationSwitch, MethodName.AutomationRunNow, MethodName.AutomationStop,
      MethodName.AutomationHold, MethodName.AutomationAgree].map(t => context.parametersOf(t))).toEqual([new AutomationSaveParams("a1", rule, opened, shown).toJson(), id,
      new AutomationSwitchParams("a1", false).toJson(), id, id, new AutomationHoldParams(true).toJson(), new AutomationAgreeParams("a1", "k1").toJson()]);
  });

  it("gives a refused change's words back, keeps what it shows, and throws what is no refusal", async () => {
    create();
    await Wait.until(() => expect(store.shown()?.isHeld).toBe(false));
    context.fail(MethodName.AutomationStop, "It ended.");
    context.answer(MethodName.AutomationHold, () => ({}));

    expect([await store.stopAsync(automation), store.shown()?.isHeld, store.isBusy()]).toEqual(["It ended.", false, false]);
    await expect(store.holdAsync(true)).rejects.toThrow();
    expect(store.isBusy()).toBe(false);
  });

  it("shows nothing and says why while the automations can't be read", async () => {
    create(t => t.fail(MethodName.AutomationList, "unread"));
    await Wait.until(() => expect(context.allParametersOf(MethodName.AutomationList)).toHaveLength(1));
    await Wait.until(() => expect(store.failure()).toBe("unread"));
    context.answer(MethodName.AutomationList, () => ({}));
    EngineResync.request(context);
    await Wait.until(() => expect(context.allParametersOf(MethodName.AutomationList)).toHaveLength(2));
    await Wait.until(() => expect(store.failure()).not.toBe("unread"));

    expect([store.shown(), Object.isNull(store.failure())]).toEqual([null, false]);
  });

  it("lets a fault of its own through", async () => {
    const rejections = UnhandledRejections.catch();
    try {
      create(t => t.answer(MethodName.AutomationList, PullRequestSamples.fault));

      await Wait.until(() => expect(rejections.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      rejections.stop();
    }
  });

  it("finds the GitHub repository of a folder, and none of another host's or of a folder Git can't read", async () => {
    create();
    const statusOf = (host: string): JsonValue =>
      new GitStatus("main", null, null, [], false, "f", null, new GitRemote("origin", host, "ada/notes", RemoteTransport.Https)).toJson();
    const found: (string | null)[] = [];
    for (const answer of [(): JsonValue => statusOf("github.com"), (): JsonValue => statusOf("git.example")]) {
      context.answerModule("git.status", answer);
      found.push(await store.repositoryOfAsync("/repo"));
    }
    context.answerModule("git.status", () => {
      throw new RuntimeRequestException(FailureCode.Internal, "No repository.");
    });
    found.push(await store.repositoryOfAsync("/repo"));

    expect(found).toEqual(["ada/notes", null, null]);
    context.answerModule("git.status", () => ({}));
    await expect(store.repositoryOfAsync("/repo")).rejects.toThrow();
  });
});
