/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalDetail } from "../../../src/app/models/approval-detail";
import { ApprovalTextForm } from "../../../src/app/enums/approval-text-form";

describe("ApprovalDetail", () => {
  it("puts a short value beside its label, and one of several lines below it, each behind a bar", () => {
    expect([new ApprovalDetail("Folder", "/w").text, new ApprovalDetail("Text", "a\n\nb  c").text])
      .toEqual(["Folder: /w", "Text:\n│ a\n│ \n│ b  c"]);
  });

  it("quotes an empty value and one with spaces around it, and writes a value that isn't text as JSON", () => {
    expect(["", " a ", 7, ["a"], null].map(t => new ApprovalDetail("mode", t).text))
      .toEqual(["mode: \"\"", "mode: \" a \"", "mode: 7", "mode: [\"a\"]", "mode: null"]);
  });

  it("shows hidden characters and line breaks of a label by name, and a blank label in quotes", () => {
    expect([new ApprovalDetail("a‮\nb", 1).text, new ApprovalDetail(" ", 1).text]).toEqual(["a\\u{202E}\\nb: 1", "\" \": 1"]);
  });

  it("keeps the indentation of a file's text and, after its marks, of a diff", () => {
    expect([new ApprovalDetail("Content", "\ta", ApprovalTextForm.FileText).text, new ApprovalDetail("Edit a.ts", "-\ta\n+\t\tb", ApprovalTextForm.Diff, true).text,
      new ApprovalDetail("text", "\ta\tb").text]).toEqual(["Content:\n│ \ta", "Edit a.ts:\n│ -\ta\n│ +\t\tb", "text: \"\\ta\\tb\""]);
  });

  it("marks each line of a text with a bar", () => {
    expect(ApprovalDetail.marked("a\nb")).toBe("│ a\n│ b");
  });
});
