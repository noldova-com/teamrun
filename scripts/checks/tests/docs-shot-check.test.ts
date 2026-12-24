/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { DocsShotCheck } from "../docs-shot-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";
import type { CheckRun } from "./fixtures/check-run.fixture.ts";

class DocsShotRepository {
  public static readonly PAGE: string = `${DocsShotCheck.PAGES}git.md`;
  public static readonly SPEC: string = `${DocsShotCheck.SPECS}git.spec.ts`;
  public static readonly OTHER_SPEC: string = `${DocsShotCheck.SPECS}home.spec.ts`;
  public static readonly LIGHT: string = `${DocsShotCheck.SCREENSHOTS}git-chip.png`;
  public static readonly DARK: string = `${DocsShotCheck.SCREENSHOTS}git-chip-dark.png`;
  public static readonly LINKED: string = "# Git\n\n![The chip](/screenshots/git-chip.png)\n";
  public static readonly TAKEN: string = "await DocsShot.takeAsync(page, \"git-chip\");\n";
  public static readonly FULL: string = `${"-".repeat(16)}\0\0\x06\0`;
  public static readonly NARROW: string = `${"-".repeat(16)}\0\0\x03\0`;
  public static readonly UNREASONED: string = `${DocsShotCheck.OWN_SIZES}: names "git-chip" without a reason.`;
  public static readonly repositories: CheckRepository[] = [];

  public static async runAsync(sources: Readonly<Record<string, string>>): Promise<CheckRun> {
    const repository = await CheckRepository.createAsync({ [DocsShotCheck.OWN_SIZES]: "{}", ...sources });
    DocsShotRepository.repositories.push(repository);
    return await repository.runAsync(new DocsShotCheck(repository.root, repository.files));
  }

  public static async runNarrowAsync(reason: string): Promise<CheckRun> {
    return await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED, [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN,
      [DocsShotRepository.LIGHT]: DocsShotRepository.NARROW, [DocsShotRepository.DARK]: DocsShotRepository.NARROW,
      [DocsShotCheck.OWN_SIZES]: `{ "git-chip": ${reason} }` });
  }
}

describe("DocsShotCheck", () => {
  afterEach(async () => {
    await Promise.all(DocsShotRepository.repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("passes a page's screenshot that a spec takes, with both its light and dark files", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeAsync(app.page, \"git-chip\", chip);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a window component spec takes by its name first", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [`${DocsShotCheck.WINDOW_SPECS}git.spec.ts`]: "await DocsShot.takeAsync(\"git-chip\", framed);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a spec takes with a margin around an element", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeAroundAsync(page, \"git-chip\", chip);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a spec takes as a message's row with its avatar", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeRowAsync(page, \"git-chip\", reply);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a spec takes from a message down to the end of its frame", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeFromAsync(page, \"git-chip\", panel, asked);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a spec takes from a first element to a last one", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeSpanAsync(page, \"git-chip\", first, last);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("passes a page's screenshot that a spec takes of an element down to a last one", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: "await DocsShot.takeDownToAsync(app, \"git-chip\", pane, list);\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("refuses a page's screenshot that no spec takes, at its line, and counts a dark link as its light shot", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: "# Git\n\nText.\n![The chip](/screenshots/git-chip-dark.png)\n",
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, [
      `${DocsShotRepository.PAGE}:4: shows the screenshot "git-chip-dark.png", which no spec in ${DocsShotCheck.SPECS} or ${DocsShotCheck.WINDOW_SPECS} takes`,
      "Checked 0 docs shots against 1 screenshots the docs pages show."
    ]);
    assert.equal(passed, false);
  });

  it("refuses a shot a spec takes whose dark file is missing", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.LIGHT]: DocsShotRepository.FULL });

    assert.deepEqual(lines, [
      `${DocsShotRepository.PAGE}:3: shows "git-chip", but ${DocsShotRepository.DARK} is missing`,
      "Checked 1 docs shots against 1 screenshots the docs pages show."
    ]);
    assert.equal(passed, false);
  });

  it("refuses a screenshot file no page shows and a shot no page shows", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: "# Git\n",
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, [
      `${DocsShotRepository.DARK}: no docs page shows it`,
      `${DocsShotRepository.SPEC}:1: takes the docs shot "git-chip", which no docs page shows`,
      "Checked 1 docs shots against 0 screenshots the docs pages show."
    ]);
    assert.equal(passed, false);
  });

  it("refuses a shot two specs take, at the second", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.OTHER_SPEC]: `\n${DocsShotRepository.TAKEN}`,
      [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, [
      `${DocsShotRepository.OTHER_SPEC}:2: takes the docs shot "git-chip" again, which ${DocsShotRepository.SPEC}:1 already takes`,
      "Checked 1 docs shots against 1 screenshots the docs pages show."
    ]);
    assert.equal(passed, false);
  });

  it("leaves out links outside the docs pages and files outside the screenshots folder", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ "README.md": DocsShotRepository.LINKED,
      "src/noldova.teamrun.docs/public/assets/social.png": DocsShotRepository.FULL, "src/noldova.teamrun/tests/e2e/git.spec.ts": DocsShotRepository.TAKEN });

    assert.deepEqual(lines, ["Checked 0 docs shots against 0 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("fails each file of a screenshot narrower than the text column that has no reason for a size of its own", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.LIGHT]: DocsShotRepository.NARROW, [DocsShotRepository.DARK]: DocsShotRepository.FULL });

    assert.deepEqual(lines, [`${DocsShotRepository.LIGHT}: is 768 px wide, narrower than the text column's 1472`,
      "Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, false);
  });

  it("passes a narrower screenshot whose reason for a size of its own is given", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.LIGHT]: DocsShotRepository.NARROW, [DocsShotRepository.DARK]: DocsShotRepository.NARROW,
      [DocsShotCheck.OWN_SIZES]: "{ \"git-chip\": \"A chip is as wide as its words.\" }" });

    assert.deepEqual(lines, ["Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, true);
  });

  it("fails a reason for a screenshot that is as wide as the text column", async () => {
    const { passed, lines } = await DocsShotRepository.runAsync({ [DocsShotRepository.PAGE]: DocsShotRepository.LINKED,
      [DocsShotRepository.SPEC]: DocsShotRepository.TAKEN, [DocsShotRepository.LIGHT]: DocsShotRepository.FULL, [DocsShotRepository.DARK]: DocsShotRepository.FULL,
      [DocsShotCheck.OWN_SIZES]: "{ \"git-chip\": \"A chip is as wide as its words.\" }" });

    assert.deepEqual(lines, [`${DocsShotCheck.OWN_SIZES}: gives a reason for "git-chip", but no screenshot of that name is narrower than the text column`,
      "Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, false);
  });

  it("fails an empty reason for a narrower screenshot", async () => {
    const { passed, lines } = await DocsShotRepository.runNarrowAsync("\" \"");

    assert.deepEqual(lines, [DocsShotRepository.UNREASONED, "Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, false);
  });

  it("fails a missing reason for a narrower screenshot", async () => {
    const { passed, lines } = await DocsShotRepository.runNarrowAsync("null");

    assert.deepEqual(lines, [DocsShotRepository.UNREASONED, "Checked 1 docs shots against 1 screenshots the docs pages show."]);
    assert.equal(passed, false);
  });
});
