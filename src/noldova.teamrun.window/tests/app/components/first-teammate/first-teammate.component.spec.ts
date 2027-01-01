/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import type { JsonValue } from "@noldova/context.json";
import { AuthStatus, Chat, ChatCreateParams, ChatInheritance, ChatListParams, ErrorCode, EventName, Harness, MethodName, Provider, ProviderKind, RequestedSettings, SignInLinkPayload, Teammate, TeammateCreateParams } from "@noldova/teamrun.protocol";
import { ClipboardWriter, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { vi } from "vitest";

import { ProviderChoice } from "../../../../src/app/models/provider-choice";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeTerminalLauncher } from "../../../fixtures/fake-terminal-launcher.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FirstTeammatePart } from "../../../fixtures/first-teammate-part.fixture";
import { HistoryView } from "../../../fixtures/history-view.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderStepPart } from "../../../fixtures/provider-step-part.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FirstTeammateComponent", () => {
  const lab = new Provider("a2", "claude", "Lab", "D:\\profiles\\lab", AuthStatus.LoggedIn, null, null, null, null, "2026-09-20T08:00:00.000Z");
  const earlierSignedOut = new Provider("a2", "claude", "Lab", "D:\\profiles\\lab", AuthStatus.LoggedOut, null, null, null, null, "2026-08-01T08:00:00.000Z");
  const workSignedOut = new Provider("a1", "codex", "Work", "D:\\profiles\\codex", AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null,
    SampleData.timestamp, true, false, "D:\\bin\\codex");
  const signsIn = (context: FakeWindowPartContext): void => {
    context.fail(MethodName.ProviderSignIn, "No browser")
      .answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true).toJson(), SampleData.claude.toJson()]);
  };
  const labChoice = Resources.formatProviderChoice("Lab", "Claude Code");
  const earlier = new Chat("c1", "p1", "First", SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false,
    null, null, null, [], [], [], null, null, [], new ChatInheritance(new RequestedSettings("codex", "gpt-5-mini", "medium"), "a1"));
  let part: FirstTeammatePart;

  afterEach(() => {
    part.release();
    AppearanceFixture.reset();
  });

  it("names the first teammate after the signed-in provider and mentions it beside the name", async () => {
    part = await FirstTeammatePart.createAsync();

    expect([part.text(".nol-teamrun-first-teammate-title"), part.nameField.value, part.text(".nol-teamrun-first-teammate-mention"), part.start.disabled,
      part.root.querySelector("form")?.getAttribute("aria-labelledby")])
      .toEqual([Resources.firstTeammateStepTitle, "Codex", Resources.formatMention("Codex"), false, part.one(".nol-teamrun-first-teammate-title").id]);
  });

  it("keeps the mention inside the name field's row and puts Not now before Start chatting at the bottom end", async () => {
    part = await FirstTeammatePart.createAsync();
    const form = part.one("form").getBoundingClientRect();
    const row = part.one(".nol-teamrun-first-teammate-name").getBoundingClientRect();
    const mention = part.one(".nol-teamrun-first-teammate-mention").getBoundingClientRect();
    const notNow = part.one(".nol-teamrun-not-now").getBoundingClientRect();
    const start = part.start.getBoundingClientRect();

    expect([mention.left >= row.left, mention.right <= row.right, mention.top >= row.top, mention.bottom <= row.bottom, notNow.right <= start.left,
      start.bottom > row.bottom, start.right <= form.right]).toEqual([true, true, true, true, true, true, true]);
    AppearanceFixture.expectPixels(notNow.top, start.top);
  });

  it("creates the teammate with its trimmed name and provider, starts a chat with it and closes", async () => {
    part = await FirstTeammatePart.createAsync();
    await part.typeAsync("  Coder  ");

    part.start.click();
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ChatCreate)).toBe(1));

    expect([TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).name,
      TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).providerId,
      ChatCreateParams.fromJson(part.context.parametersOf(MethodName.ChatCreate))])
      .toEqual(["Coder", "a1", new ChatCreateParams(null, null, "t1")]);
  });

  it("marks a name it can't take and holds Start chatting until the name is valid", async () => {
    part = await FirstTeammatePart.createAsync();
    await part.typeAsync("bad!");
    const marked = [part.nameField.getAttribute("aria-invalid"), part.start.disabled];

    await part.typeAsync(" ");

    expect([marked, part.nameField.getAttribute("aria-invalid"), part.start.disabled]).toEqual([["true", true], null, true]);
  });

  it("shows a failed creation under the form, describes the name field with it, and stays open", async () => {
    part = await FirstTeammatePart.createAsync(t => t.fail(MethodName.TeammateCreate, "Name taken"));

    part.start.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-dialog-error")).not.toBeNull());

    const { id } = part.one(".nol-teamrun-dialog-error");
    expect([id.startsWith(Resources.firstTeammateMessageIdPrefix), part.nameField.getAttribute("aria-describedby"), part.start.disabled, part.closed])
      .toEqual([true, id, false, 0]);
  });

  it("closes from Not now without creating a teammate", async () => {
    part = await FirstTeammatePart.createAsync();

    part.one(".nol-teamrun-not-now").click();

    expect([part.closed, part.context.count(MethodName.TeammateCreate)]).toEqual([1, 0]);
  });

  it("names the first teammate after the earliest signed-in provider, passing an earlier one that is signed out", async () => {
    part = await FirstTeammatePart.createAsync(undefined, [earlierSignedOut, SampleData.provider]);

    expect([part.nameField.value, part.chosenProvider()]).toEqual(["Codex", Resources.formatProviderChoice("Work", "Codex")]);
  });

  it("names the first teammate after the earliest provider when none is signed in", async () => {
    part = await FirstTeammatePart.createAsync(undefined, [workSignedOut, earlierSignedOut]);

    expect([part.nameField.value, part.chosenProvider()]).toEqual(["Claude", labChoice]);
  });

  it.each([AuthStatus.LoggedOut, AuthStatus.Unknown, AuthStatus.Error])(
    "offers the signed-in provider under Answered by before one that is %s, and starts on it", async status => {
    part = await FirstTeammatePart.createAsync(undefined, [earlierSignedOut.withCheck(status, null, null, null, null), SampleData.provider]);
    const workChoice = Resources.formatProviderChoice("Work", "Codex");
    const started = part.chosenProvider();

    expect([started, await part.chooseProviderAsync(labChoice)]).toEqual([workChoice, [workChoice, labChoice]]);
  });

  it("says that the chosen provider isn't signed in and starts its sign-in from the form, without a move when it changes", async () => {
    part = await FirstTeammatePart.createAsync(signsIn, [lab, workSignedOut]);
    part.root.style.containerType = "inline-size";
    const signedOut = (): string | undefined => part.text(".nol-teamrun-first-teammate-signed-out");
    const chooseNow = (): boolean => part.one(".nol-teamrun-choose-now").checkVisibility({ visibilityProperty: true });
    const before = [signedOut(), chooseNow(), part.start.disabled];
    const { height } = part.one("form").getBoundingClientRect();

    await part.chooseProviderAsync(Resources.formatProviderChoice("Work", "Codex"));

    expect([before, [signedOut(), chooseNow(), part.start.disabled]])
      .toEqual([[undefined, true, false], [Resources.formatSignedOutKind("Codex"), false, false]]);
    AppearanceFixture.expectPixels(part.one("form").getBoundingClientRect().height, height);
    const words = part.one(".nol-teamrun-first-teammate-signed-out").getBoundingClientRect();
    const signIn = part.button(".nol-teamrun-step-sign-in").getBoundingClientRect();
    AppearanceFixture.expectPixels(signIn.top + signIn.bottom, words.top + words.bottom);
    AppearanceFixture.expectPixels(signIn.right, part.start.getBoundingClientRect().right);
    part.button(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.context.count(MethodName.ProviderSignIn)).toBe(1));
  });

  it("doesn't call a provider signed out when its check failed for another reason", async () => {
    const unchecked = new Provider("a1", "codex", "Work", "D:\\profiles\\codex", AuthStatus.Error, null, null, null, "No answer", SampleData.timestamp);
    part = await FirstTeammatePart.createAsync(undefined, [unchecked]);

    expect([part.nameField.value, part.root.querySelector(".nol-teamrun-first-teammate-sign-in")]).toEqual(["Codex", null]);
  });

  it("says under the form why a sign-in couldn't start", async () => {
    part = await FirstTeammatePart.createAsync(signsIn, [workSignedOut]);

    part.button(".nol-teamrun-step-sign-in").click();

    await Wait.until(() => expect(part.text(".nol-teamrun-first-teammate-sign-in-error")).toContain("No browser"));
  });

  it("says under the form why a running sign-in couldn't be cancelled", async () => {
    const configure = (context: FakeWindowPartContext): void => {
      context.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true).toJson()])
        .answer(MethodName.ProviderSignIn, () => new DeferredResponse().promise)
        .fail(MethodName.ProviderSignInCancel, "Still starting");
    };
    part = await FirstTeammatePart.createAsync(configure, [workSignedOut]);

    await Wait.until(() => expect(part.button(".nol-teamrun-step-sign-in").disabled).toBe(false));
    part.button(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-step-cancel")).not.toBeNull());
    part.button(".nol-teamrun-step-cancel").click();

    await Wait.until(() => expect(part.text(".nol-teamrun-first-teammate-sign-in-error")).toContain("Still starting"));
    expect(part.nameField.getAttribute("aria-describedby")).toBeNull();
  });

  it("forgets a failed sign-in once another provider is chosen or the sign-in is tried again, and a late failure of an earlier choice", async () => {
    const answers: DeferredResponse[] = [];
    const configure = (context: FakeWindowPartContext): void => {
      context.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true).toJson(), SampleData.claude.toJson()])
        .answer(MethodName.ProviderSignIn, () => {
          const answer = new DeferredResponse();
          answers.push(answer);
          return answer.promise;
        });
    };
    const signInAsync = async (): Promise<DeferredResponse> => {
      const count = answers.length;
      await Wait.until(() => expect(part.button(".nol-teamrun-step-sign-in").disabled).toBe(false));
      part.button(".nol-teamrun-step-sign-in").click();
      await Wait.until(() => expect(answers).toHaveLength(count + 1));
      return Required.of(answers.at(-1));
    };
    const error = (): string | undefined => part.text(".nol-teamrun-first-teammate-sign-in-error");
    const workChoice = Resources.formatProviderChoice("Work", "Codex");
    part = await FirstTeammatePart.createAsync(configure, [workSignedOut, lab]);
    await part.chooseProviderAsync(workChoice);

    (await signInAsync()).reject(new Error("No browser"));
    await Wait.until(() => expect(error()).toContain("No browser"));
    const described = part.nameField.getAttribute("aria-describedby");
    await part.chooseProviderAsync(labChoice);
    const afterChange = error();

    await part.chooseProviderAsync(workChoice);
    const late = await signInAsync();
    await part.chooseProviderAsync(labChoice);
    late.reject(new Error("Too late"));
    await Wait.until(() => expect(ChatStoreService.of(part.context).signingIn().size).toBe(0));
    await part.fixture.whenStable();
    const afterLate = error();

    await part.chooseProviderAsync(workChoice);
    (await signInAsync()).reject(new Error("No browser"));
    await Wait.until(() => expect(error()).toContain("No browser"));
    const retry = await signInAsync();
    await Wait.until(() => expect(error()).toBeUndefined());
    retry.resolve(workSignedOut.withCheck(AuthStatus.LoggedIn, null, "1.0", SampleData.timestamp, null).toJson());
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-first-teammate-sign-in")).toBeNull());

    expect([described, afterChange, afterLate, error()]).toEqual([null, undefined, undefined, undefined]);
  });

  it.each([
    { action: "Cancel", selector: ".nol-teamrun-step-cancel" },
    { action: "Open sign-in page", selector: ".nol-teamrun-step-open-sign-in" },
    { action: "Copy link", selector: ".nol-teamrun-step-copy-link" }
  ])("drops a failure of $action that comes once another provider was chosen, also after going back", async ({ selector }) => {
    const actions: DeferredResponse[] = [];
    const act = (): Promise<JsonValue> => {
      const answer = new DeferredResponse();
      actions.push(answer);
      return answer.promise;
    };
    part = await FirstTeammatePart.createAsync(t => {
      t.answer(MethodName.ProviderKindList, () => [new ProviderKind("codex", "Codex", true, true).toJson(), SampleData.claude.toJson()])
        .answer(MethodName.ProviderSignIn, () => new DeferredResponse().promise)
        .answer(MethodName.ProviderSignInCancel, act);
      vi.spyOn(t, "openLinkAsync").mockImplementation(() => act().then(() => undefined));
    }, [workSignedOut, lab]);
    const clipboard = TestBed.inject(ClipboardWriter);
    vi.spyOn(clipboard, "writeTextAsync").mockImplementation(() => act().then(() => true, () => false));
    const workChoice = Resources.formatProviderChoice("Work", "Codex");
    const error = (): string | undefined => part.text(".nol-teamrun-first-teammate-sign-in-error");
    const startAsync = async (): Promise<DeferredResponse> => {
      const count = actions.length;
      await Wait.until(() => expect(part.root.querySelector(selector)).not.toBeNull());
      part.button(selector).click();
      await Wait.until(() => expect(actions).toHaveLength(count + 1));
      return Required.of(actions.at(-1));
    };
    const failAsync = async (answer: DeferredResponse): Promise<string | undefined> => {
      answer.reject(new Error("Too late"));
      await HistoryView.renderedFrameAsync();
      await part.fixture.whenStable();
      return error();
    };
    await part.chooseProviderAsync(workChoice);
    await Wait.until(() => expect(part.button(".nol-teamrun-step-sign-in").disabled).toBe(false));
    part.button(".nol-teamrun-step-sign-in").click();
    part.context.emit(EventName.SignInLink, new SignInLinkPayload("a1", "https://auth.example.com/authorize").toJson());

    (await startAsync()).reject(new Error("Right away"));
    await Wait.until(() => expect(error()).not.toBeUndefined());
    const first = await startAsync();
    await part.chooseProviderAsync(labChoice);
    const afterSwitch = await failAsync(first);
    await part.chooseProviderAsync(workChoice);
    const second = await startAsync();
    await part.chooseProviderAsync(labChoice);
    await part.chooseProviderAsync(workChoice);

    expect([afterSwitch, await failAsync(second)]).toEqual([undefined, undefined]);
  });

  it("scrolls to and focuses a terminal sign-in's terminal in the form, which keeps its name, hides it from its × and shows it again", async () => {
    const launcher = new FakeTerminalLauncher();
    const claude = new Provider("a2", "claude", "Lab", "D:\\profiles\\lab", AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null,
      SampleData.timestamp, true, false, "D:\\bin\\claude");
    part = await FirstTeammatePart.createAsync(t => {
      t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), ProviderStepPart.inTerminal.toJson()])
        .answer(MethodName.ProviderSignInCommand, () => null);
      ChatStoreService.of(t, launcher);
    }, [claude]);
    await part.typeAsync("Coder");
    Object.assign(part.root.style, { display: "block", height: "16rem", overflow: "auto" });
    part.root.scrollTop = 0;
    const expectShown = (focused: readonly string[]): void => {
      const view = part.root.getBoundingClientRect();
      const terminal = part.one(".nol-teamrun-first-teammate-terminal").getBoundingClientRect();
      expect([part.terminals.focused, terminal.height > 0, terminal.top >= view.top - 1,
        terminal.bottom <= view.bottom + 1]).toEqual([focused, true, true, true]);
    };
    part.button(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.text(".nol-teamrun-first-teammate-terminal .nol-teamrun-fake-terminal")).toBe("terminal-1"));
    await Wait.until(() => expectShown(["terminal-1"]));
    const title = part.text(".nol-teamrun-first-teammate-terminal .nol-teamrun-terminal-title");
    const offersShow = (): boolean => part.one(".nol-teamrun-step-show-terminal").checkVisibility({ visibilityProperty: true });
    const cancel = (): number[] => {
      const box = part.one(".nol-teamrun-step-cancel").getBoundingClientRect();
      return [box.left, box.top + part.root.scrollTop];
    };
    const [openOffer, openCancel] = [offersShow(), cancel()];
    part.button(".nol-teamrun-close-terminal").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-first-teammate-terminal")).toBeNull());

    expect([openOffer, offersShow(), cancel()]).toEqual([false, true, openCancel]);
    part.root.scrollTop = 0;
    part.button(".nol-teamrun-step-show-terminal").click();
    await Wait.until(() => expectShown(["terminal-1", "terminal-1"]));

    expect([title, part.one(".nol-teamrun-first-teammate-terminal").checkVisibility(), part.nameField.value, part.context.openedDocuments])
      .toEqual([Resources.formatTerminalHeading(Resources.formatSignInTerminal("Lab", "Claude Code")), true, "Coder", []]);
    launcher.end(0);
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-first-teammate-terminal")).toBeNull());
  });

  it.each([{ label: "Claude Code", title: "Terminal · Sign in to Claude Code" }, { label: "Lab", title: "Terminal · Sign in to Claude Code · Lab" }])(
    "titles the terminal of $label's sign-in $title and keeps it as far under the sign-in's row in a narrow form as in a wide one", async ({ label, title }) => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    const launcher = new FakeTerminalLauncher();
    const claude = new Provider("a2", "claude", label, "D:\\profiles\\lab", AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null,
      SampleData.timestamp, true, false, "D:\\bin\\claude");
    part = await FirstTeammatePart.createAsync(t => {
      t.answer(MethodName.ProviderKindList, () => [SampleData.codex.toJson(), ProviderStepPart.inTerminal.toJson()])
        .answer(MethodName.ProviderSignInCommand, () => null);
      ChatStoreService.of(t, launcher);
    }, [claude]);
    part.button(".nol-teamrun-step-sign-in").click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-first-teammate-terminal")).not.toBeNull());
    const gapIn = (width: string): number => {
      Object.assign(part.root.style, { display: "block", width });
      return part.one(".nol-teamrun-first-teammate-terminal").getBoundingClientRect().top
        - part.one(".nol-teamrun-first-teammate-sign-in").getBoundingClientRect().bottom;
    };
    const wide = gapIn("50rem");

    expect([part.text(".nol-teamrun-terminal-title"), wide > 0]).toEqual([title, true]);
    AppearanceFixture.expectPixels(gapIn("24rem"), wide);
  });

  it.each([
    { name: "gives way to a signed-in one", status: AuthStatus.LoggedOut, other: lab, expected: "Claude" },
    { name: "gives way to a signed-in one while it is unchecked", status: AuthStatus.Unknown, other: lab, expected: "Claude" },
    { name: "stays while no other is signed in either", status: AuthStatus.LoggedOut, other: earlierSignedOut, expected: "Codex" }
  ])("an earlier chat's provider that isn't signed in $name", async ({ status, other, expected }) => {
    const configure = (context: FakeWindowPartContext): void => {
      context.answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === "p1" ? [earlier.toJson()] : []);
    };
    part = await FirstTeammatePart.createAsync(configure, [workSignedOut.withCheck(status, null, null, null, null), other]);

    expect(part.nameField.value).toBe(expected);
  });

  it("names the first teammate after its provider's own label when its kind suggests no name", async () => {
    const studio = new Provider("a3", "gemini", "Studio", "D:\\profiles\\gemini", AuthStatus.LoggedIn, null, null, null, null, SampleData.timestamp);
    part = await FirstTeammatePart.createAsync(undefined, [studio]);

    expect([part.nameField.value, part.text(".nol-teamrun-first-teammate-mention")]).toEqual(["Studio", Resources.formatMention("Studio")]);
  });

  it("creates the teammate on the provider chosen in Answered by", async () => {
    part = await FirstTeammatePart.createAsync(undefined, [SampleData.provider, lab]);
    await part.chooseProviderAsync(labChoice);

    part.start.click();
    await Wait.until(() => expect(part.closed).toBe(1));

    expect(TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).providerId).toBe("a2");
  });

  it("opens the teammate dialog on Choose now with the trimmed name and provider so far, and starts a chat with the teammate it creates", async () => {
    part = await FirstTeammatePart.createAsync(undefined, [SampleData.provider, lab]);
    await part.typeAsync(" Coder ");
    await part.chooseProviderAsync(labChoice);

    part.one(".nol-teamrun-choose-now").click();
    await Wait.until(() => expect(part.teammateDialogName.value).toBe("Coder"));
    const drafted = part.chosenProvider(part.teammateDialog);
    await Wait.until(() => expect(part.teammateDialogSave.disabled).toBe(false));
    part.teammateDialogSave.click();
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ChatCreate)).toBe(1));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());

    expect([drafted, TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).name,
      TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).providerId,
      ChatCreateParams.fromJson(part.context.parametersOf(MethodName.ChatCreate))])
      .toEqual([ProviderChoice.ofProvider(lab, [SampleData.codex, SampleData.claude]).fullLabel, "Coder", "a2", new ChatCreateParams(null, null, "t1")]);
  });

  it("opens the teammate dialog with an earlier chat's own model while the chat's provider is chosen", async () => {
    part = await FirstTeammatePart.createAsync(t => t.answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === "p1" ? [earlier.toJson()] : []));
    part.fixture.componentRef.setInput("chatId", "c1");
    await part.fixture.whenStable();

    part.one(".nol-teamrun-choose-now").click();

    await Wait.until(() => expect(PartReads.text(part.teammateDialog, "nol-select.nol-teamrun-model .nol-select-value")).toBe("gpt-5-mini"));
  });

  it("marks a name another teammate has taken until the name changes", async () => {
    part = await FirstTeammatePart.createAsync(t => t.refuse(MethodName.TeammateCreate, ErrorCode.Conflict, "That name is taken.", "Codex"));

    part.start.click();
    await Wait.until(() => expect(part.root.querySelector(".nol-teamrun-dialog-error")).not.toBeNull());
    const taken = [part.text(".nol-teamrun-dialog-error"), part.nameField.getAttribute("aria-invalid"), part.start.disabled, part.closed];
    await part.typeAsync("Coder");

    expect([taken, part.nameField.getAttribute("aria-invalid"), part.root.querySelector(".nol-teamrun-dialog-error")])
      .toEqual([[Resources.formatTeammateError("Codex", "That name is taken."), "true", false, 0], null, null]);
  });

  it("holds every control while the teammate is created, clearing an earlier refusal, and starts the chat once it is", async () => {
    part = await FirstTeammatePart.createAsync(t => t.refuse(MethodName.TeammateCreate, ErrorCode.Conflict, "That name is taken.", "Codex"));
    part.start.click();
    await Wait.until(() => expect(part.nameField.getAttribute("aria-invalid")).toBe("true"));
    const creation = part.holdCreation();

    part.start.click();
    await Wait.until(() => expect(part.nameField.disabled).toBe(true));
    const held = [part.start.disabled, part.providerButton.getAttribute("aria-disabled"), part.button(".nol-teamrun-choose-now").disabled,
      part.button(".nol-teamrun-not-now").disabled, part.root.querySelector(".nol-teamrun-dialog-error"), part.nameField.getAttribute("aria-invalid"), part.closed];
    creation.resolve(new Teammate("t1", "Codex", null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp).toJson());
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ChatCreate)).toBe(1));

    expect([held, part.context.count(MethodName.TeammateCreate)]).toEqual([[true, "true", true, true, null, null, 0], 2]);
  });

  it("leaves the name empty and holds Answered by and Start chatting when no provider is enabled, even once a name is typed", async () => {
    part = await FirstTeammatePart.createUnnamedAsync([]);
    const empty = [part.nameField.value, part.text(".nol-teamrun-first-teammate-mention"), part.providerButton.getAttribute("aria-disabled")];

    await part.typeAsync("Coder");

    expect([empty, part.nameField.getAttribute("aria-invalid"), part.start.disabled]).toEqual([["", "", "true"], null, true]);
  });

  it("offers each enabled provider by its kind's name, then its label, naming a kind it doesn't know by its id", async () => {
    const bench = new Provider("a4", "aider", "Bench", "D:\\profiles\\aider", AuthStatus.LoggedIn, null, null, null, null, "2026-10-01T08:00:00.000Z");
    part = await FirstTeammatePart.createAsync(undefined, [SampleData.provider, lab, bench]);

    const offered = await part.chooseProviderAsync(labChoice);

    expect(offered).toEqual([Resources.formatProviderChoice("Bench", "aider"), labChoice, Resources.formatProviderChoice("Work", "Codex")]);
  });

  it("keeps the window on its page when the form is submitted, creating the teammate instead", async () => {
    part = await FirstTeammatePart.createAsync();

    const kept = !part.one("form").dispatchEvent(new Event("submit", { cancelable: true }));
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ChatCreate)).toBe(1));

    expect([kept, part.context.count(MethodName.TeammateCreate)]).toEqual([true, 1]);
  });

  it("opens the teammate dialog as the first teammate's, and closes only that dialog from its Not now", async () => {
    part = await FirstTeammatePart.createAsync();
    part.one(".nol-teamrun-choose-now").click();
    await Wait.until(() => expect(part.teammateDialogName.value).toBe("Codex"));
    const shown = [PartReads.text(part.teammateDialog, ".nol-dialog-title"), PartReads.text(part.teammateDialog, ".nol-teamrun-cancel")];

    PartReads.buttonOf(PartReads.one(part.teammateDialog, ".nol-teamrun-cancel")).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());

    expect([shown, part.closed, part.context.count(MethodName.TeammateCreate), part.root.isConnected])
      .toEqual([[Resources.firstTeammateStepTitle, Resources.notNowLabel], 0, 0, true]);
  });
});
