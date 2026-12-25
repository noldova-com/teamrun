/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalKind, PermissionDetail, PermissionDetailKind } from "@noldova/teamrun.protocol";

import { AppAsk } from "../../fixtures/app-ask.fixture";
import { TierWords } from "../../fixtures/tier-words.fixture";
import { AppRequest } from "../../../src/app/models/app-request";

describe("AppRequest", () => {
  const flip = String.fromCodePoint(0x202e);
  const wordsOf = (details: readonly PermissionDetail[]): readonly string[] | undefined => AppRequest.of(AppAsk.approval(details))?.rows.map(t => `${t.label}: ${t.value}`);

  it.each([
    new TierWords("ViewOnly", "See it only"),
    new TierWords("ClickOnly", "Click and scroll only"),
    new TierWords("Full", "Click, type and use keys"),
    new TierWords("Later", "Later")
  ])("names each part of a request for an app in plain words, and the tier $tier as $words", ({ tier, words }) => {
    expect(wordsOf(AppAsk.details(tier, "Example Corp")))
      .toEqual(["App: Trail Notes", `Program: ${AppAsk.PROGRAM}`, "From: Example Corp", `What it can do: ${words}`, "Reason: Read the notes."]);
  });

  it("says that an app without a publisher is from an unknown one, and nothing where the request leaves the publisher out", () => {
    expect([wordsOf(AppAsk.details("Full", "none"))?.[2], wordsOf(AppAsk.details("Full", null))?.[2]]).toEqual(["From: unknown", "What it can do: Click, type and use keys"]);
  });

  it("sets only the program in code, and keeps the warnings apart from the rows", () => {
    const shown = AppRequest.of(AppAsk.approval([...AppAsk.details("Full", null), AppAsk.detail("warning", "It reaches files.")]));

    expect([shown?.rows.filter(t => t.isCode).map(t => t.label), shown?.rows.some(t => t.value.includes("reaches")), shown?.warnings]).toEqual([["Program"], false, ["It reaches files."]]);
  });

  it("shows a part it doesn't know under its own name", () => {
    expect(wordsOf([...AppAsk.details("Full", null), AppAsk.detail("display", "Left")])?.at(-1)).toBe("display: Left");
  });

  it("shows unseen characters by their codes, and a line break as such only in the reason", () => {
    const details = [AppAsk.detail("app", `Trail${flip}\nNotes`), ...AppAsk.details("Full", null, `Read${flip}\nthem.`).slice(1)];
    const shown = wordsOf(details);

    expect([shown?.[0], shown?.at(-1)]).toEqual(["App: Trail\\u{202E}\\u{000A}Notes", "Reason: Read\\u{202E}\nthem."]);
  });

  it("leaves every other request, and one with a part missing or hidden, to the card's own text", () => {
    const whole = AppAsk.details("Full", null);
    const asked = [AppAsk.approval(whole, "computer-use.controlScreen"), AppAsk.approval(whole, "computer-use.controlApp", ApprovalKind.Tool),
      AppAsk.approval(whole.filter(t => t.label !== "tier")), AppAsk.approval([...whole, new PermissionDetail("text", PermissionDetailKind.Secret, null)])];

    expect(asked.map(t => AppRequest.of(t))).toEqual([null, null, null, null]);
  });
});
