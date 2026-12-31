/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import {
  ApiKey,
  ApiKeyVendor,
  AuthStatus,
  DiscoveredProfile,
  EventName,
  LimitPool,
  MethodName,
  PlanUsage,
  PlanWindow,
  PlanWindowName,
  Provider,
  ProviderIdentity,
  ProviderIdParams,
  ProviderKind,
  ProviderKindInstallation,
  ProviderKindInstallState,
  ProviderProfile,
  ProviderSignIns,
  UsageReset,
  UsageResets,
  Resources as ProtocolResources
} from "@noldova/teamrun.protocol";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import type { ResetOffer } from "../../../src/app/models/reset-offer";
import { ProviderRows } from "../../../src/app/services/provider-rows";
import { UsageFormatterService } from "../../../src/app/services/usage-formatter.service";
import { Resources } from "../../../src/resources";
import { DeferredResponse } from "../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { FakeTerminalLauncher } from "../../fixtures/fake-terminal-launcher.fixture";
import { RowProvider } from "../../fixtures/row-provider.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ProviderRows", () => {
  const ann = new ProviderIdentity("Ann@example.com", "pro_plus", "Acme");
  const readAt = "2026-10-22T09:00:00.000Z";
  const kinds = [
    new ProviderKind("pi", "Pi", true, false, null, new ProviderProfile("PI_CODING_AGENT_DIR", "pi")),
    SampleData.codex,
    new ProviderKind("claude", "Claude Code", true, false, null, new ProviderProfile("CLAUDE_CONFIG_DIR", "claude login", null, "claude"), false, "/logout"),
    new ProviderKind("copilot", "GitHub Copilot", true, false, null, new ProviderProfile("COPILOT_HOME", null, null, "copilot"), false, "copilot logout", true)];
  const desk = RowProvider.of("c1", "claude", "Desk", AuthStatus.LoggedOut);
  const lounge = RowProvider.of("c2", "claude", "Lounge", AuthStatus.LoggedIn);
  const wing = RowProvider.of("w1", "copilot", "Wing", AuthStatus.LoggedIn);
  const agent = RowProvider.of("p1", "pi", "Agent", AuthStatus.LoggedOut);
  const listed = [desk, lounge, wing, agent];
  let context: FakeWindowPartContext;
  let terminals: FakeTerminalLauncher;
  let store: ChatStoreService;
  let usage: UsageFormatterService;
  let rows: ProviderRows;

  beforeEach(async () => {
    terminals = new FakeTerminalLauncher();
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => kinds.map(t => t.toJson()))
      .answer(MethodName.ProviderList, () => listed.map(t => t.toJson()))
      .answer(MethodName.ProviderSignInCommand, () => null)
      .answer(MethodName.ProviderCheck, t => listed.find(u => u.id === ProviderIdParams.fromJson(t).providerId)
        ?.withCheck(AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null).toJson() ?? null);
    TestBed.configureTestingModule({});
    store = ChatStoreService.of(context, terminals);
    await Wait.until(() => expect([store.kinds().length, store.loaded()]).toEqual([4, true]));
    usage = TestBed.inject(UsageFormatterService);
    rows = new ProviderRows(store, usage);
  });

  afterEach(() => ChatStoreService.release(context));

  it("says how many resets a signed-in provider has left and when the next expires, and nothing without one, once they expire or while it is signed out", async () => {
    const at = Date.parse("2026-12-24T12:00:00.000Z");
    const early = new UsageReset("early", "2026-12-25T12:00:00.000Z");
    const late = new UsageReset("late", "2026-12-30T12:00:00.000Z");
    let sequence = 0;
    const said = async (resets: UsageResets | null, now: number = at, provider: Provider = lounge): Promise<string | null> => {
      const usage = new PlanUsage(provider.kind, provider.id, [], new Date(at + ++sequence).toISOString(), null, false, null, null, resets);
      context.emit(EventName.PlanUsageUpdated, usage.toJson());
      await Wait.until(() => expect(store.planUsagesOf(provider.kind, provider.id).map(t => t.readAt)).toEqual([usage.readAt]));
      return new ProviderRows(store, TestBed.inject(UsageFormatterService), "Win32", () => now).groupOf(provider.kind, [provider]).rows[0]?.reset?.text ?? null;
    };

    expect([await said(new UsageResets(1, [early])), await said(new UsageResets(2, [late, early])), await said(new UsageResets(2, [late, early]), Date.parse("2026-12-26T00:00:00.000Z")),
      await said(new UsageResets(1)), await said(new UsageResets(3)), await said(new UsageResets(1, [early]), Date.parse("2026-12-26T00:00:00.000Z")), await said(null),
      await said(new UsageResets(1, [early]), at, desk)])
      .toEqual(["1 free reset, use it by Dec 25", "2 free resets, use one by Dec 25", "1 free reset, use it by Dec 30", "1 free reset", "3 free resets", null, null, null]);
  });

  it("offers the reset that ends first when all are of one kind, none when they differ, and says how many more there are", async () => {
    const at = Date.parse("2026-12-24T12:00:00.000Z");
    const early = new UsageReset("early", "2026-12-26T12:00:00.000Z", "5-hour reset", "Resets your 5-hour limit.");
    const open = new UsageReset("open", null);
    let sequence = 0;
    const offer = async (resets: UsageResets): Promise<ResetOffer | null> => {
      const usage = new PlanUsage(lounge.kind, lounge.id, [], new Date(at + ++sequence).toISOString(), null, false, null, null, resets);
      context.emit(EventName.PlanUsageUpdated, usage.toJson());
      await Wait.until(() => expect(store.planUsagesOf(lounge.kind, lounge.id).map(t => t.readAt)).toEqual([usage.readAt]));
      return new ProviderRows(store, TestBed.inject(UsageFormatterService), "Win32", () => at).groupOf(lounge.kind, [lounge]).rows[0]?.reset ?? null;
    };

    const mixed = await offer(new UsageResets(4, [open, early]));
    expect([mixed?.next, mixed?.choices.map(t => [t.resetId, t.name, t.description]), mixed?.more])
      .toEqual([null, [["early", "5-hour reset, ends Dec 26", "Resets your 5-hour limit."], ["open", "Full reset, no end date", null]], `2 more, ${rows.kindNameOf(lounge.kind)} doesn't say when they end`]);
    const alike = await offer(new UsageResets(2, [open]));
    expect([alike?.next?.resetId, alike?.choices.length, alike?.more]).toEqual(["open", 1, `1 more, ${rows.kindNameOf(lounge.kind)} doesn't say when it ends`]);
    const counted = await offer(new UsageResets(2));
    expect([counted?.next?.resetId, counted?.next?.question, counted?.choices, counted?.more]).toEqual([null, "Use one free reset now? You'll have 1 left. You can't undo this.", [], null]);
  });

  it("orders kinds by name, each once, and names a kind it doesn't know by its id", () => {
    expect([rows.kindsInOrder(["zed", "pi", "claude", "codex", "claude", "abc"]), rows.kindNameOf("pi"), rows.kindNameOf("zed")])
      .toEqual([["abc", "claude", "codex", "pi", "zed"], "Pi", "zed"]);
  });

  it("notes a turned-off or unchecked provider, shows a signed-in provider's check error as an error, and marks a later provider on the same account", () => {
    const group = rows.groupOf("codex", [
      new Provider("a1", "codex", "Work", "D:\\profiles\\a1", AuthStatus.LoggedIn, ann, "1.0", SampleData.timestamp, null, SampleData.timestamp),
      new Provider("a2", "codex", "Home", "D:\\profiles\\a2", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com"), "1.0", SampleData.timestamp, null,
        SampleData.timestamp),
      new Provider("a3", "codex", "Off", "D:\\profiles\\a3", AuthStatus.LoggedIn, ann, "1.0", SampleData.timestamp, null, SampleData.timestamp).withEnabled(false),
      new Provider("a4", "codex", "Broken", "D:\\profiles\\a4", AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, "Check failed", SampleData.timestamp),
      new Provider("a5", "codex", "Unchecked", "D:\\profiles\\a5", AuthStatus.Unknown, null, "1.0", SampleData.timestamp, null, SampleData.timestamp)]);

    expect([group.kind, group.name, group.installation, group.rows.map(t => [t.status, t.account, t.isNote, t.isFailed, t.isError, t.sameAccountAs])])
      .toEqual(["codex", "Codex", null, [
        [Resources.providerStatusLabels[AuthStatus.LoggedIn], ProviderIdentity.describeAccount(AuthStatus.LoggedIn, ann), false, false, false, null],
        [Resources.providerStatusLabels[AuthStatus.LoggedIn], "ann@example.com", false, false, false, "Work"],
        [Resources.disabledProviderLabel, "Ann@example.com", true, false, false, null],
        [Resources.providerStatusLabels[AuthStatus.Error], "Check failed", true, true, true, null],
        [Resources.providerStatusLabels[AuthStatus.Unknown], Resources.providerStatusLabels[AuthStatus.Unknown], true, false, false, null]]]);
    expect([group.rows[0]?.plan, group.rows[4]?.plan]).toEqual(["Pro Plus", Resources.noPlanTag]);
    expect([group.rows[0]?.accountDetail, group.rows[2]?.accountDetail]).toEqual([
      ["Ann@example.com", "Acme", Resources.formatProfileFolder("D:\\profiles\\a1")].join(Resources.titleSeparator),
      [Resources.disabledProviderHint, "Ann@example.com", "Acme", Resources.formatProfileFolder("D:\\profiles\\a3")].join(Resources.titleSeparator)]);
  });

  it("says which API key a provider runs on, by its name once the keys are listed, and none for a provider without one", async () => {
    context.answer(MethodName.ApiKeyList, () => [new ApiKey("k1", ApiKeyVendor.Anthropic, "Team", SampleData.timestamp, SampleData.timestamp).toJson()]);
    const keyed = lounge.withApiKey("k1");
    const onWindows = new ProviderRows(store, usage, "Win32");
    const before = onWindows.groupOf("claude", [keyed, desk]).rows.map(t => t.apiKey);

    await store.listApiKeys();

    expect([before, onWindows.groupOf("claude", [keyed, desk]).rows.map(t => t.apiKey)])
      .toEqual([["Runs on an API key, through TeamRun's key helper.", null], ["Runs on the API key Team, through TeamRun's key helper.", null]]);
  });

  it("says a Claude Code key goes through the key helper on Windows, and with the update below the gate, a prerelease of it included, or unread", async () => {
    context.answer(MethodName.ApiKeyList, () => [new ApiKey("k1", ApiKeyVendor.Anthropic, "Team", SampleData.timestamp, SampleData.timestamp).toJson()]);
    await store.listApiKeys();
    const gate = ProtocolResources.claudeKeyDescriptorVersion;
    const linux = new ProviderRows(store, usage, "Linux x86_64");
    const helper = `Runs on the API key Team, through TeamRun's key helper. Update Claude Code to ${gate} or later so it reads the key once when it starts.`;

    const lines = ["1.0 (Claude Code)", "2.1 (Claude Code)", null, "Claude Code", `${gate}-rc.1 (Claude Code)`, `${gate} (Claude Code)`, `${gate}.1`, "999.0.0"]
      .map(t => lounge.withApiKey("k1").withCheck(AuthStatus.LoggedIn, null, t, SampleData.timestamp, null))
      .flatMap(t => linux.groupOf("claude", [t]).rows.map(u => u.apiKey));
    const servedProvider = RowProvider.served("s1", "claude", "Served", AuthStatus.LoggedIn, "http://127.0.0.1:9").withApiKey("k1");
    const served = linux.groupOf("claude", [servedProvider]).rows.map(t => t.apiKey);
    const other = linux.groupOf("copilot", [wing.withApiKey("k1")]).rows.map(t => t.apiKey);
    const windows = new ProviderRows(store, usage, "Win32").groupOf("claude", [lounge.withApiKey("k1")]).rows.map(t => t.apiKey);

    expect(lines).toEqual([helper, helper, helper, helper, helper, "Runs on the API key Team", "Runs on the API key Team", "Runs on the API key Team"]);
    expect([...served, ...other]).toEqual(["Runs on the API key Team", "Runs on the API key Team"]);
    expect(windows).toEqual(["Runs on the API key Team, through TeamRun's key helper."]);
  });

  it("matches accounts by email or user name, and never matches two providers that report neither", () => {
    const group = rows.groupOf("codex", [RowProvider.of("a1", "codex", "First", AuthStatus.LoggedIn), RowProvider.of("a2", "codex", "Second", AuthStatus.LoggedIn),
      RowProvider.of("a3", "codex", "Named", AuthStatus.LoggedIn, new ProviderIdentity(undefined, undefined, undefined, undefined, " Ann ")),
      RowProvider.of("a4", "codex", "Again", AuthStatus.LoggedIn, new ProviderIdentity(undefined, undefined, undefined, undefined, "ann"))]);

    expect(group.rows.map(t => [t.account, t.sameAccountAs])).toEqual([[ProtocolResources.accountNotReported, null],
      [ProtocolResources.accountNotReported, null], [" Ann ", null], ["ann", "Named"]]);
  });

  it("shows an error that isn't a check error with the provider's own status, a lapsed sign-in as a warning, and a provider that must sign in again as failed", () => {
    const group = rows.groupOf("codex", [
      RowProvider.of("a1", "codex", "Revoked", AuthStatus.LoggedOut, null, "Token revoked"),
      RowProvider.of("a2", "codex", "Unread", AuthStatus.Unknown, null, "Check failed"),
      RowProvider.of("a3", "codex", "Lapsed", AuthStatus.Expired, ann),
      RowProvider.of("a4", "codex", "Lapsed bare", AuthStatus.Expired),
      RowProvider.of("a5", "codex", "Failed", AuthStatus.Error),
      RowProvider.of("a6", "codex", "Out", AuthStatus.LoggedOut)]);

    expect(group.rows.map(t => [t.status, t.dot, t.account, t.isNote, t.isFailed, t.isError, t.warning])).toEqual([
      [Resources.providerStatusLabels[AuthStatus.LoggedOut], Resources.providerStatusDots[AuthStatus.LoggedOut], "Token revoked", true, true, true, null],
      [Resources.providerStatusLabels[AuthStatus.Error], Resources.failedStatusDot, "Check failed", true, true, true, null],
      [Resources.providerStatusLabels[AuthStatus.Expired], Resources.providerStatusDots[AuthStatus.Expired], "Ann@example.com", false, false, false,
        Resources.providerStatusLabels[AuthStatus.Expired]],
      [Resources.providerStatusLabels[AuthStatus.Expired], Resources.providerStatusDots[AuthStatus.Expired], "", false, false, false,
        Resources.providerStatusLabels[AuthStatus.Expired]],
      [Resources.providerStatusLabels[AuthStatus.Error], Resources.failedStatusDot, Resources.providerStatusLabels[AuthStatus.Error], true, true, true, null],
      [Resources.providerStatusLabels[AuthStatus.LoggedOut], Resources.providerStatusDots[AuthStatus.LoggedOut], Resources.providerStatusLabels[AuthStatus.LoggedOut],
        true, true, false, null]]);
  });

  it("shows a provider's model server as its account, warns of one reached unencrypted, and shows one that isn't answering as failed", () => {
    const group = rows.groupOf("codex", [
      RowProvider.served("s1", "codex", "Here", AuthStatus.LoggedIn, "http://127.0.0.1:11434"),
      RowProvider.served("s2", "codex", "Lab", AuthStatus.LoggedIn, "http://192.168.1.20:11434"),
      RowProvider.served("s3", "codex", "Gone", AuthStatus.Error, "http://127.0.0.1:1234", "The model server at http://127.0.0.1:1234 isn't answering."),
      RowProvider.served("s4", "codex", "Far", AuthStatus.Error, "http://192.168.1.20:1234", "The model server at http://192.168.1.20:1234 isn't answering.")]);

    expect(group.rows.map(t => [t.account, t.isFailed, t.isError, t.warning])).toEqual([
      [Resources.formatServerAddress("http://127.0.0.1:11434"), false, false, null],
      [Resources.formatServerAddress("http://192.168.1.20:11434"), false, false, Resources.unencryptedServerWarning],
      ["The model server at http://127.0.0.1:1234 isn't answering.", true, true, null],
      ["The model server at http://192.168.1.20:1234 isn't answering.", true, true, Resources.unencryptedServerWarning]]);
  });

  it("notes a provider of a kind no longer offered, even one turned off", () => {
    const group = rows.groupOf("gone", [RowProvider.of("g1", "gone", "Old", AuthStatus.LoggedIn, ann).withEnabled(false)]);

    expect([group.name, group.rows.map(t => [t.status, t.dot, t.account, t.isNote, t.isFailed, t.accountDetail.startsWith(Resources.unsupportedProviderHint)])])
      .toEqual(["gone", [[Resources.unsupportedProviderLabel, Resources.quietStatusDot, Resources.unsupportedProviderLabel, true, false, true]]]);
  });

  it("notes a missing or unavailable tool unless the provider runs its own, and shows an installed tool's error and found path", async () => {
    const plain = RowProvider.of("a1", "codex", "Work", AuthStatus.LoggedIn, ann);
    const own = plain.withBinaryPath("/opt/codex").withCheck(AuthStatus.LoggedIn, ann, "1.0", SampleData.timestamp, null);
    const failed = RowProvider.of("a2", "codex", "Home", AuthStatus.LoggedOut, null, "Token revoked");
    context
      .emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("codex", ProviderKindInstallState.Unavailable, "unzip is missing").toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.state).toBe(ProviderKindInstallState.Unavailable));
    const unavailable = rows.groupOf("codex", [plain, own]);
    context.emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("codex", ProviderKindInstallState.NotInstalled).toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.state).toBe(ProviderKindInstallState.NotInstalled));
    const missing = rows.groupOf("codex", [plain]).rows[0];
    context.emit(EventName.ProviderKindInstallationChanged,
      new ProviderKindInstallation("codex", ProviderKindInstallState.NotInstalled, "The download stopped.").toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.reason).toBe("The download stopped."));
    const stopped = rows.groupOf("codex", [plain]).rows[0];
    context.emit(EventName.ProviderKindInstallationChanged,
      new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, "The update failed.", 0, 0, null, null, true, null, "/usr/bin/codex").toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.state).toBe(ProviderKindInstallState.Installed));
    const installed = rows.groupOf("codex", [plain, failed]).rows;

    expect([unavailable.installation?.state, unavailable.rows.map(t => [t.status, t.dot, t.account, t.isFailed])])
      .toEqual([ProviderKindInstallState.Unavailable, [
        [Resources.notInstalledLabel, Resources.failedStatusDot, "unzip is missing", true],
        [Resources.providerStatusLabels[AuthStatus.LoggedIn], Resources.providerStatusDots[AuthStatus.LoggedIn], "Ann@example.com", false]]]);
    expect(unavailable.rows[1]?.accountDetail.endsWith(Resources.formatBinaryPath("/opt/codex"))).toBe(true);
    expect([missing, stopped].map(t => [t?.status, t?.dot, t?.account, t?.isFailed])).toEqual([
      [Resources.notInstalledLabel, Resources.quietStatusDot, Resources.notInstalledLabel, false],
      [Resources.notInstalledLabel, Resources.failedStatusDot, "The download stopped.", true]]);
    expect(installed.map(t => [t.status, t.account, t.isError, t.accountDetail.endsWith(Resources.formatBinaryPath("/usr/bin/codex"))])).toEqual([
      [Resources.providerStatusLabels[AuthStatus.LoggedIn], "The update failed.", true, true],
      [Resources.providerStatusLabels[AuthStatus.LoggedOut], "Token revoked", true, true]]);
  });

  it("keeps a quiet Not installed, not its last check's error, while its kind installs for the first time, and its account while the kind updates", async () => {
    const missing = RowProvider.of("a1", "codex", "Work", AuthStatus.Error, null, "The Codex executable was not found.");
    const signedIn = RowProvider.of("a2", "codex", "Home", AuthStatus.LoggedIn, ann);
    context
      .emit(EventName.ProviderKindInstallationChanged, new ProviderKindInstallation("codex", ProviderKindInstallState.Installing, null, 420, 1000).toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.state).toBe(ProviderKindInstallState.Installing));
    const installing = rows.groupOf("codex", [missing]).rows[0];
    context.emit(EventName.ProviderKindInstallationChanged,
      new ProviderKindInstallation("codex", ProviderKindInstallState.Installing, null, 420, 1000, "0.166.0").toJson());
    await Wait.until(() => expect(store.installations().get("codex")?.version).toBe("0.166.0"));
    const updating = rows.groupOf("codex", [signedIn]).rows[0];

    expect([installing, updating].map(t => [t?.status, t?.dot, t?.account, t?.isFailed])).toEqual([
      [Resources.notInstalledLabel, Resources.quietStatusDot, Resources.notInstalledLabel, false],
      [Resources.providerStatusLabels[AuthStatus.LoggedIn], Resources.providerStatusDots[AuthStatus.LoggedIn], "Ann@example.com", false]]);
  });

  it("shows a provider signing in through the browser as live, with the browser's hint", async () => {
    context.emit(EventName.ProviderSignInsChanged, new ProviderSignIns(["a1"]).toJson());
    await Wait.until(() => expect(store.signingIn().has("a1")).toBe(true));

    const row = rows.groupOf("codex", [RowProvider.of("a1", "codex", "Work", AuthStatus.LoggedOut, null, "Token revoked")]).rows[0];

    expect([row?.status, row?.dot, row?.account, row?.announcement, row?.command, row?.isNote, row?.isFailed, row?.accountDetail.startsWith(Resources.signingInHint)])
      .toEqual([Resources.signingInLabel, Resources.liveStatusDot, Resources.signingInBrowserNote, Resources.formatLiveStatus("Work", Resources.signingInLabel), null,
        true, false, true]);
  });

  it("shows a terminal sign-in with its command once read and the kind's own hint, then an unfinished one as failed until the provider signs in",
    async () => {
      const command = new DeferredResponse();
      context.answer(MethodName.ProviderSignInCommand, () => command.promise);
      const signingIn = [store.signInProvider("c1"), store.signInProvider("p1")];
      await Wait.until(() => expect([store.terminalSignIns().size, store.signInCommands().size]).toEqual([2, 0]));
      const unread = rows.groupOf("claude", [desk]).rows[0];
      command.resolve(null);
      await Wait.until(() => expect([terminals.launches.length, store.terminalSignIns().size, store.signInCommands().size]).toEqual([2, 2, 2]));
      const live = [rows.groupOf("claude", [desk]).rows[0], rows.groupOf("pi", [agent]).rows[0]];

      terminals.end(0);
      terminals.end(1);
      await Promise.all(signingIn);
      const unfinished = rows.groupOf("claude", [desk]).rows[0];
      const signedIn = rows.groupOf("claude", [RowProvider.of("c1", "claude", "Desk", AuthStatus.LoggedIn, ann)]).rows[0];

      expect(live.map(t => [t?.status, t?.dot, t?.account, t?.announcement, t?.command])).toEqual([
        [Resources.signingInLabel, Resources.liveStatusDot, Resources.signingInTerminalNote, Resources.formatLiveStatus("Desk", Resources.signingInLabel), "claude login"],
        [Resources.signingInLabel, Resources.liveStatusDot, Resources.signingInTerminalNote, Resources.formatLiveStatus("Agent", Resources.signingInLabel), "pi"]]);
      expect(live.map(t => t?.accountDetail.split(Resources.titleSeparator)[0]))
        .toEqual([Resources.terminalSigningInHint, Resources.terminalSigningInHints.get("pi")]);
      expect([store.unfinishedSignIns().get("c1"), unfinished?.status, unfinished?.dot, unfinished?.account, unfinished?.isError])
        .toEqual(["claude login", Resources.providerStatusLabels[AuthStatus.LoggedOut], Resources.failedStatusDot, Resources.formatSignInUnfinished("claude login"), true]);
      expect([signedIn?.status, signedIn?.account, signedIn?.isNote]).toEqual([Resources.providerStatusLabels[AuthStatus.LoggedIn], "Ann@example.com", false]);
      expect([unread?.status, unread?.command]).toEqual([Resources.signingInLabel, null]);
    });

  it("shows a terminal sign-out as signing out, with the hint for a kind whose sign-out ends with its command or the one for its own session", async () => {
    const signingOut = [store.signOutInTerminal("c2"), store.signOutInTerminal("w1")];
    await Wait.until(() => expect([terminals.launches.length, store.terminalSignOuts().size]).toEqual([2, 2]));
    const live = [rows.groupOf("claude", [lounge]).rows[0], rows.groupOf("copilot", [wing]).rows[0]];

    terminals.end(0);
    terminals.end(1);
    await Promise.all(signingOut);

    expect(live.map(t => [t?.status, t?.dot, t?.account, t?.announcement, t?.command, t?.isNote, t?.isFailed])).toEqual([
      [Resources.signingOutLabel, Resources.quietStatusDot, Resources.signingOutLabel, Resources.formatLiveStatus("Lounge", Resources.signingOutLabel), null, true, false],
      [Resources.signingOutLabel, Resources.quietStatusDot, Resources.signingOutLabel, Resources.formatLiveStatus("Wing", Resources.signingOutLabel), null, true, false]]);
    expect([live[0]?.accountDetail.startsWith(Resources.terminalSigningOutHint), live[1]?.accountDetail.startsWith(Resources.terminalSigningOutCommandHint)])
      .toEqual([true, true]);
  });

  it("tags a plan from the identity or else the plan usage, names known plans, shows the usage's limits or that it reports none, and marks a used-up account",
    async () => {
      const windows = [new PlanWindow(PlanWindowName.FiveHour, 30, null), new PlanWindow(PlanWindowName.Weekly, 20, null),
        new PlanWindow(PlanWindowName.WeeklyCredits, 10, null)];
      const full = new PlanUsage("codex", "a1", windows, readAt, "pro");
      const usedUp = new PlanUsage("codex", "a6", [new PlanWindow(PlanWindowName.FiveHour, 100, null)], readAt, null, true);
      const usages = [full, new PlanUsage("codex", "a2", [], readAt, "team"), new PlanUsage("codex", "a4", windows, readAt, "pro"),
        new PlanUsage("codex", "a5", [], readAt, "pro"), usedUp];
      for (const planUsage of usages)
        context.emit(EventName.PlanUsageUpdated, planUsage.toJson());
      await Wait.until(() => expect(usages.map(t => store.planUsageOf("codex", t.providerId, null))).toEqual(usages));

      const group = rows.groupOf("codex", [
        RowProvider.of("a1", "codex", "Usage plan", AuthStatus.LoggedIn, new ProviderIdentity("a1@example.com")),
        RowProvider.of("a2", "codex", "Blank plan", AuthStatus.LoggedIn, new ProviderIdentity("a2@example.com", "  ")),
        RowProvider.of("a3", "codex", "No usage", AuthStatus.LoggedIn, new ProviderIdentity("a3@example.com")),
        RowProvider.of("a4", "codex", "Off", AuthStatus.LoggedIn, new ProviderIdentity("a4@example.com")).withEnabled(false),
        RowProvider.of("a5", "codex", "Own plan", AuthStatus.LoggedIn, new ProviderIdentity("a5@example.com", "custom_Tier")),
        RowProvider.of("a6", "codex", "Used up", AuthStatus.LoggedIn, new ProviderIdentity("a6@example.com"))]);
      const others = usage.otherLines(full);

      expect(group.rows.map(t => [t.plan, t.limits.length, t.limitsNote])).toEqual([["Pro", 2, null], ["Business", 0, Resources.formatNoLimits("Codex")],
        [Resources.noPlanTag, 0, null], [Resources.noPlanTag, 0, null], ["custom_Tier", 0, Resources.formatNoLimits("Codex")], [Resources.noPlanTag, 1, null]]);
      expect([others.length, group.rows[0]?.accountDetail]).toEqual([1,
        ["a1@example.com", ...others, Resources.formatProfileFolder("D:\\profiles\\a1")].join(Resources.titleSeparator)]);
      expect([group.rows[5]?.status, group.rows[5]?.dot, group.rows[5]?.account, group.rows[5]?.isNote, group.rows[5]?.isUsedUp,
        group.rows[5]?.warning, group.rows[0]?.isUsedUp]).toEqual([
        Resources.providerStatusLabels[AuthStatus.LoggedIn], Resources.warningStatusDot, "a6@example.com", false, true, null, false]);
    });

  it("marks a refused account as used up below 100% until a report shows room, on the limit that stopped it, with its last figure in the tooltip", async () => {
    const reset = "2999-10-27T09:00:00.000Z";
    const refused = (percent: number, usedUp: boolean): PlanUsage => new PlanUsage("codex", "a1", [new PlanWindow(PlanWindowName.FiveHour, percent, reset),
      new PlanWindow(PlanWindowName.Weekly, 40, "2999-10-29T09:00:00.000Z")], readAt, null, usedUp, usedUp ? reset : null);
    const shown = async (read: PlanUsage): Promise<readonly unknown[]> => {
      context.emit(EventName.PlanUsageUpdated, read.toJson());
      await Wait.until(() => expect(store.planUsageOf("codex", "a1", null)).toEqual(read));
      const row = rows.groupOf("codex", [RowProvider.of("a1", "codex", "Work", AuthStatus.LoggedIn, new ProviderIdentity("a1@example.com"))]).rows[0];
      return [row?.isUsedUp, row?.limits.map(t => `${t.label} ${t.percent}`),
        row?.limits[0]?.description.startsWith(`5-hour: ${read.windows[0]?.usedPercent}% used`)];
    };

    expect(await shown(refused(97, true))).toEqual([true, ["5h 0", "Week 60"], true]);
    expect(await shown(refused(96, false))).toEqual([false, ["5h 4", "Week 60"], true]);
  });

  it("shows the limits of each of a kind's pools in their order, by the pool's name, with one plan tag, and marks the account when one pool is used up", async () => {
    const pooled = (pool: string, ...used: number[]): PlanUsage => new PlanUsage("antigravity", "g1", [PlanWindowName.FiveHour, PlanWindowName.Weekly]
      .map((t, index) => new PlanWindow(t, used[index] ?? 0, null, null, null, false, null, pool)), readAt, "Google AI Pro", used.includes(100));
    const antigravity = ProviderKind.fromJson({ ...new ProviderKind("antigravity", "Antigravity", true).toJson(),
      limitPools: [new LimitPool("gemini", "Gemini", "gemini-"), new LimitPool("3p", "Claude and GPT", "")].map(t => t.toJson()) });
    context.answer(MethodName.ProviderKindList, () => [...kinds, antigravity].map(t => t.toJson()));
    await store.initialize();
    await Wait.until(() => expect(store.kinds().some(t => t.id === "antigravity")).toBe(true));
    for (const planUsage of [pooled("3p", 10, 0), pooled("gemini", 100, 25)])
      context.emit(EventName.PlanUsageUpdated, planUsage.toJson());
    await Wait.until(() => expect(store.planUsagesOf("antigravity", "g1").map(t => t.pool)).toEqual(["gemini", "3p"]));

    const row = rows.groupOf("antigravity", [RowProvider.of("g1", "antigravity", "Work", AuthStatus.LoggedIn)]).rows[0];

    expect([row?.plan, row?.limits.map(t => `${t.label} ${t.percent}`), row?.isUsedUp]).toEqual(["Google AI Pro",
      ["Gemini 5h 0", "Gemini week 75", "Claude and GPT 5h 90", "Claude and GPT week 100"], true]);
  });

  it("names every plan Codex sends as words, and one it doesn't know by its code's words", () => {
    const named = [["Free", "free"], ["Go", "go"], ["Plus", "plus"], ["Pro", "pro"], ["Pro Lite", "prolite"], ["Pro Max", "promax"],
      ["Business", "team", "business", "self_serve_business_usage_based"], ["Business Pro Lite", "self_serve_business_prolite"],
      ["Enterprise", "enterprise", "ent26", "hc", "hc_consumption", "law", "finserv", "enterprise_cbp_automation", "enterprise_cbp_usage_based"],
      ["Edu", "edu", "education"], ["Edu Plus", "edu_plus"], ["Edu Pro", "edu_pro"], ["Academic Researchers", "sci"], ["Academic Researchers Plus", "sci_plus"],
      ["Brand New", "brand_new"]];
    const tagOf = (code: string): string | undefined =>
      rows.groupOf("codex", [RowProvider.of("p1", "codex", "Work", AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", code))]).rows[0]?.plan;

    for (const [name, ...codes] of named)
      expect(codes.map(t => tagOf(t))).toEqual(codes.map(() => name));
  });

  it("describes an unchecked found profile as checked once added, a signed-out one by its status, and a signed-in one by its account, organization and plan", () => {
    const unchecked = rows.foundRowOf(new DiscoveredProfile("pi", "D:\\profiles\\pi", "Pi", true, AuthStatus.Unknown), false);
    const signedOut = rows.foundRowOf(new DiscoveredProfile("pi", "D:\\profiles\\pi", "Pi", true, AuthStatus.LoggedOut), false);
    const signedIn = rows
      .foundRowOf(new DiscoveredProfile("pi", "D:\\profiles\\pi", "Pi", true, AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com", "MAX", "Acme")), false);

    expect([[unchecked.account, unchecked.state, unchecked.isNote, unchecked.plan, unchecked.accountDetail],
      [signedOut.account, signedOut.state, signedOut.isNote, signedOut.accountDetail], [signedIn.account, signedIn.isNote, signedIn.plan, signedIn.accountDetail.includes("Acme")]])
      .toEqual([[ProtocolResources.accountNotReported, Resources.checksWhenAdded, true, null,
        [ProtocolResources.accountNotReported, Resources.formatProfileFolder("D:\\profiles\\pi")].join(Resources.titleSeparator)],
      ["", Resources.providerStatusLabels[AuthStatus.LoggedOut], true, Resources.formatProfileFolder("D:\\profiles\\pi")],
      [ProviderIdentity.describeAccount(AuthStatus.LoggedIn, new ProviderIdentity("ann@example.com")), false, "MAX", true]]);
  });
});
