/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AuthStatus, ConversationCreateParams, ErrorCode, MethodName, Provider, TeammateCreateParams } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { ProviderChoice } from "../../../../src/app/models/provider-choice";
import { Resources } from "../../../../src/resources";
import { FirstTeammatePart } from "../../../fixtures/first-teammate-part.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FirstTeammateComponent", () => {
  const lab = new Provider("a2", "claude", "Lab", "D:\\profiles\\lab", AuthStatus.LoggedIn, null, null, null, null, "2026-09-20T08:00:00.000Z");
  const earlierSignedOut = new Provider("a2", "claude", "Lab", "D:\\profiles\\lab", AuthStatus.LoggedOut, null, null, null, null, "2026-08-01T08:00:00.000Z");
  const workSignedOut = new Provider("a1", "codex", "Work", "D:\\profiles\\codex", AuthStatus.LoggedOut, null, "1.0", SampleData.timestamp, null, SampleData.timestamp);
  const labChoice = Resources.formatProviderChoice("Lab", "Claude Code");
  let part: FirstTeammatePart;

  afterEach(() => part.release());

  it("names the first teammate after the signed-in provider and mentions it beside the name", async () => {
    part = await FirstTeammatePart.createAsync();

    expect([part.text(".nol-teamrun-first-teammate-title"), part.nameField.value, part.text(".nol-teamrun-first-teammate-mention"), part.start.disabled,
      part.root.querySelector("form")?.getAttribute("aria-labelledby")])
      .toEqual([Resources.firstTeammateStepTitle, "Codex", Resources.formatMention("Codex"), false, "nol-teamrun-first-teammate-title"]);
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

  it("creates the teammate with its name and provider, starts a chat with it and closes", async () => {
    part = await FirstTeammatePart.createAsync();
    await part.typeAsync("Coder");

    part.start.click();
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ConversationCreate)).toBe(1));

    expect([TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).name,
      TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).providerId,
      ConversationCreateParams.fromJson(part.context.parametersOf(MethodName.ConversationCreate))])
      .toEqual(["Coder", "a1", new ConversationCreateParams(null, null, "t1")]);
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

    expect([part.one(".nol-teamrun-dialog-error").id, part.nameField.getAttribute("aria-describedby"), part.start.disabled, part.closed])
      .toEqual(["nol-teamrun-first-teammate-message", "nol-teamrun-first-teammate-message", false, 0]);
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

  it("opens the teammate dialog on Choose now with the name and provider so far, and starts a chat with the teammate it creates", async () => {
    part = await FirstTeammatePart.createAsync(undefined, [SampleData.provider, lab]);
    await part.typeAsync("Coder");
    await part.chooseProviderAsync(labChoice);

    part.one(".nol-teamrun-choose-now").click();
    await Wait.until(() => expect(part.teammateDialogName.value).toBe("Coder"));
    const drafted = part.chosenProvider(part.teammateDialog);
    await Wait.until(() => expect(part.teammateDialogSave.disabled).toBe(false));
    part.teammateDialogSave.click();
    await Wait.until(() => expect(part.closed).toBe(1));
    await Wait.until(() => expect(part.context.count(MethodName.ConversationCreate)).toBe(1));
    await Wait.until(() => expect(document.querySelector("nol-teamrun-teammate-dialog")).toBeNull());

    expect([drafted, TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).name,
      TeammateCreateParams.fromJson(part.context.parametersOf(MethodName.TeammateCreate)).providerId,
      ConversationCreateParams.fromJson(part.context.parametersOf(MethodName.ConversationCreate))])
      .toEqual([ProviderChoice.ofProvider(lab, [SampleData.codex, SampleData.claude]).fullLabel, "Coder", "a2", new ConversationCreateParams(null, null, "t1")]);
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
});
