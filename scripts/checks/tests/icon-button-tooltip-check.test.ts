/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";

import { IconButtonTooltipCheck } from "../icon-button-tooltip-check.ts";
import { CheckRepository } from "./fixtures/check-repository.fixture.ts";
import type { CheckRun } from "./fixtures/check-run.fixture.ts";

const VIEW = "src/noldova.teamrun.window/src/app/view.component";
const FINDING = "an icon button has no tooltip";

const repositories: CheckRepository[] = [];

const runAsync = async (sources: Readonly<Record<string, string>>): Promise<CheckRun> => {
  const repository = await CheckRepository.createAsync(sources);
  repositories.push(repository);
  return await repository.runAsync(new IconButtonTooltipCheck(repository.root, repository.files));
};

describe("IconButtonTooltipCheck", () => {
  afterEach(async () => {
    await Promise.all(repositories.splice(0).map(async t => await t.removeAsync()));
  });

  it("passes icon buttons with a tooltip, an inert one that only keeps space, and other buttons", async () => {
    const { passed, lines } = await runAsync({
      [`${VIEW}.html`]: "<button nol-icon-button [label]=\"a > b ? 'x' : 'y'\"\n  [nolTooltip]=\"label\"></button>\n<a nol-icon-button nolTooltip='Open'></a>\n"
        + "<button nol-icon-button [label]=\"removeLabel\" inert aria-hidden=\"true\"></button>\n<button nol-button>Save</button>\n",
      "src/noldova.teamrun.window/tests/app/host.fixture.ts": "const template = \"<button nol-icon-button></button>\";\n"
    });

    assert.deepEqual(lines, ["Checked the tooltips of 2 icon buttons."]);
    assert.equal(passed, true);
  });

  it("names each icon button without a tooltip by its line, in a template file and in a component", async () => {
    const { passed, lines } = await runAsync({
      [`${VIEW}.html`]: "<div>\n  <button type=\"button\" nol-icon-button [disabled]=\"count > 1\"\n    [label]=\"nolTooltip\"></button>\n"
        + "  <button nol-icon-button [nolTooltipSide]=\"below\"></button>\n</div>\n",
      [`${VIEW}.ts`]: "const template = `\n  <a nol-icon-button />`;\n"
    });

    assert.equal(passed, false);
    assert.deepEqual(lines, [`${VIEW}.html:2: ${FINDING}`, `${VIEW}.html:4: ${FINDING}`, `${VIEW}.ts:2: ${FINDING}`, "Checked the tooltips of 3 icon buttons."]);
  });

  it("refuses an empty tooltip and one that is switched off for good, but not one that is off at times", async () => {
    const blanks = ["nolTooltip", "nolTooltip=\" \"", "[nolTooltip]=\"''\"", "[nolTooltip]=\"' '\"", "[nolTooltip]=\"\"",
      "[nolTooltip]=\"null\"", "[nolTooltip]='undefined'"];
    const off = ["nolTooltipDisabled", "[nolTooltipDisabled]=\"true\"", "nolTooltipDisabled=\"true\""];
    const { passed, lines } = await runAsync({
      [`${VIEW}.html`]: [...blanks.map(t => `<button nol-icon-button ${t}></button>`),
        ...off.map(t => `<button nol-icon-button [nolTooltip]="label" ${t}></button>`),
        "<button nol-icon-button [nolTooltip]=\"label\" [nolTooltipDisabled]=\"isOpen()\"></button>"].join("\n")
    });

    assert.equal(passed, false);
    assert.deepEqual(lines, [...blanks.map((_, index) => `${VIEW}.html:${index + 1}: an icon button's tooltip is empty`),
      ...off.map((_, index) => `${VIEW}.html:${blanks.length + index + 1}: an icon button's tooltip is switched off for good`),
      "Checked the tooltips of 11 icon buttons."]);
  });

  it("names an icon button it can't read, beside one that passes", async () => {
    const { passed, lines } = await runAsync({
      [`${VIEW}.html`]: "<button nol-icon-button [nolTooltip]=\"label\"></button>\n<button type=button nol-icon-button></button>\n"
        + "<button type=button\n  nol-icon-button></button>\n",
      [`${VIEW}.ts`]: "const template = \"<button type=\\\"button\\\" nol-icon-button></button>\";\n"
    });

    assert.equal(passed, false);
    assert.deepEqual(lines, [`${VIEW}.html:2: this icon button can't be read`, `${VIEW}.html:4: this icon button can't be read`,
      `${VIEW}.ts:1: this icon button can't be read`, "Checked the tooltips of 4 icon buttons."]);
  });

  it("fails when it finds no icon button to check", async () => {
    const { passed, lines } = await runAsync({ [`${VIEW}.html`]: "<button nol-button>Save</button>\n" });

    assert.equal(passed, false);
    assert.deepEqual(lines, ["Found no icon button in the templates, so the check read nothing."]);
  });
});
