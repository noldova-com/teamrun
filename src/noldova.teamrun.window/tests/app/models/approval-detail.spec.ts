/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";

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

  it("shows hidden characters and line breaks of a label by their codes, and a blank label in quotes", () => {
    expect([new ApprovalDetail("a‮\nb", 1).text, new ApprovalDetail(" ", 1).text]).toEqual(["a\\u{202E}\\u{000A}b: 1", "\" \": 1"]);
  });

  it("tells an empty or padded value from one that holds the quotes itself, which stands below its label as it is", () => {
    expect(["", "\"\"", " a ", "\" a \"", "\"", "\"a"].map(t => new ApprovalDetail("New text", t, ApprovalTextForm.FileText).text))
      .toEqual(["New text: \"\"", "New text:\n│ \"\"", "New text: \" a \"", "New text:\n│ \" a \"", "New text:\n│ \"", "New text: \"a"]);
    expect(["", "\"\"", "a ", "\"a \""].map(t => new ApprovalDetail("Add a.ts", t, ApprovalTextForm.FileText, true).text))
      .toEqual(["Add a.ts: \"\"", "Add a.ts:\n│ \"\"", "Add a.ts: \"a \"", "Add a.ts:\n│ \"a \""]);
    expect(["", "\"\""].map(t => new ApprovalDetail("text", t).text)).toEqual(["text: \"\"", "text:\n│ \"\""]);
  });

  it("doubles the backslash of a code the text itself holds, so it never reads as the hidden character beside it", () => {
    const textOf = (value: JsonValue): string => new ApprovalDetail("Text", value).text;

    expect(["a\tb", "a\\tb", "\u200b\\u{200B}", "a\\\tb", "a\\\\tb", "a\\nb"].map(t => textOf(t))).toEqual(["Text: a\\u{0009}b", "Text: a\\tb",
      "Text: \\u{200B}\\\\u{200B}", "Text: a\\\\\\u{0009}b", "Text: a\\\\tb", "Text: a\\nb"]);
    expect(textOf({ a: "\t\\t" })).toBe("Text: {\"a\":\"\\t\\\\t\"}");
    expect([new ApprovalDetail("a\nb", 1).text, new ApprovalDetail("a\\nb", 1).text, new ApprovalDetail("a\tb", 1).text, new ApprovalDetail("a\\tb", 1).text])
      .toEqual(["a\\u{000A}b: 1", "a\\nb: 1", "a\\u{0009}b: 1", "a\\tb: 1"]);
  });

  it("keeps a Windows path and a file's own codes as they are, with a tab by its code in the path and as a tab in the file", () => {
    expect(["D:\\repos\\temp", "D:\\a\temp", "\\\\tools\\share\\a.txt", "src\\test\\a.ts"].map(t => new ApprovalDetail("path", t).text))
      .toEqual(["path: D:\\repos\\temp", "path: D:\\a\\u{0009}emp", "path: \\\\tools\\share\\a.txt", "path: src\\test\\a.ts"]);
    expect(["a(\"\\t\")", "a(\"\t\")", "\\u{200B}\u200b"].map(t => new ApprovalDetail("Content", t, ApprovalTextForm.FileText).text))
      .toEqual(["Content: a(\"\\t\")", "Content: a(\"\t\")", "Content: \\\\u{200B}\\u{200B}"]);
  });

  it("has a form for a value and for a file's text", () => {
    expect(Object.values(ApprovalTextForm)).toEqual(["Value", "FileText"]);
  });

  it("keeps the indentation of a file's text and, after its marks, of a diff", () => {
    expect([new ApprovalDetail("Content", "\ta", ApprovalTextForm.FileText).text,
      new ApprovalDetail("Edit a.ts", "-\ta\n+\t\tb", ApprovalTextForm.FileText, true).text,
      new ApprovalDetail("text", "\ta\tb").text]).toEqual(["Content:\n│ \ta", "Edit a.ts:\n│ -\ta\n│ +\t\tb", "text: \"\\u{0009}a\\u{0009}b\""]);
  });

  it("marks each line of a text with a bar", () => {
    expect(ApprovalDetail.marked("a\nb")).toBe("│ a\n│ b");
  });
});
