/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ConversationCreateParams, MethodName, TeammateCreateParams } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { Resources } from "../../../../src/resources";
import { FirstTeammatePart } from "../../../fixtures/first-teammate-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("FirstTeammateComponent", () => {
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
});
