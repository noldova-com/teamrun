/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Required } from "../../fixtures/required.fixture";
import { ShellRow } from "../../fixtures/shell-row.fixture";
import type { LightRowLook } from "../../../src/app/models/light-row-look";
import { Resources } from "../../../src/resources";

describe("LightRowShell", () => {
  let row: ShellRow;

  afterEach(() => {
    row.remove();
    vi.restoreAllMocks();
  });

  it("draws another row with its own words, and without the first row's comments, ids and text", () => {
    row = new ShellRow(`<!-- a --><p id="b"></p>${ShellRow.header()}${ShellRow.label}${ShellRow.text}`);

    const drawn = Required.of(Required.of(row.shell()).draw(ShellRow.look("worked for 6s"), document.createElement("section"), "label-2", ["odd"]));

    expect([drawn.className, drawn.querySelector(".name-text")?.textContent, drawn.querySelector(".nol-message-label")?.id, drawn.querySelector("p")?.id])
      .toEqual(["reply odd", "worked for 6s", "label-2", String.empty]);
    expect([drawn.innerHTML.includes("<!--"), drawn.querySelectorAll("section").length, drawn.querySelectorAll(".nol-markdown-blocks").length])
      .toEqual([false, 1, 0]);
  });

  it("draws a text whole and in place when the row it copies fills its own in from the end", () => {
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}<div class="nol-markdown-view nol-markdown-gradual" data-nol-fills-above>${ShellRow.text}</div>`);

    const drawn = Required.of(Required.of(row.shell()).draw(ShellRow.look(), document.createElement("section"), "label-2", []));

    expect(drawn.querySelector("section")?.parentElement?.outerHTML).toBe('<div class="nol-markdown-view"><section></section></div>');
  });

  for (const [fault, html] of Object.entries({
    "shows another name": `${ShellRow.header("worked for 7s")}${ShellRow.label}${ShellRow.text}`,
    "has no name": `<time class="nol-message-time">9:30</time>${ShellRow.label}${ShellRow.text}`,
    "has a files card the message doesn't": `${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.files("Edited a file")}`,
    "has an error the message doesn't": `${ShellRow.header()}${ShellRow.label}${ShellRow.text}<p class="reply-error-text">It failed.</p>`,
    "has a check the message doesn't": `${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.check("m1|Done")}`,
    "has no label": `${ShellRow.header()}${ShellRow.text}`,
    "has another moment in its label": `${ShellRow.header()}<span class="nol-message-label">Lead, Sunday 9:30</span>${ShellRow.text}`,
    "says its text is copied": `${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.copy("Copied")}`,
    "still copies its text": `${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.copy("Copying message…")}`,
    "has no text": `${ShellRow.header()}${ShellRow.label}`,
    "has a header on two lines": `${ShellRow.header(ShellRow.name, "display: grid")}${ShellRow.label}${ShellRow.text}`
  }))
    it(`copies no row that ${fault}`, () => {
      row = new ShellRow(html);

      expect(row.shell()).toBeNull();
    });

  it("draws no row whose words may not fit on the header's line", () => {
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}`);

    expect(Required.of(row.shell()).draw(ShellRow.look("worked for 5s and much longer ".repeat(5)), document.createElement("p"), "label-2", [])).toBeNull();
  });

  it("draws no row with other words when their width can't be measured", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}`);
    const shell = Required.of(row.shell());

    expect(shell.draw(ShellRow.look("worked for 6s"), document.createElement("p"), "label-2", [])).toBeNull();
    expect(shell.draw(ShellRow.look(), document.createElement("p"), "label-2", [])).not.toBeNull();
  });

  it("copies no row whose tokens are shown in words until their width is set, since its header seems to have more room before", () => {
    const stats = "1.2k tokens";
    const look = (name: string): LightRowLook => ShellRow.look(name, null, "shape", stats);
    const html = (style: string): string => `<nol-message style="${style}"><div class="nol-message-header" style="width: 300px; display: flex; font: 14px sans-serif">`
      + `<span class="name-text">${ShellRow.name}</span><time class="nol-message-time">9:30</time>`
      + `<i style="margin-inline-end: var(${Resources.statsWidthProperty}, 24px)">i</i></div>${ShellRow.label}${ShellRow.text}${ShellRow.stats(stats)}</nol-message>`;
    const wide = "worked for 5s, then 40s";
    row = new ShellRow(html(String.empty));
    const early = row.shell(look(ShellRow.name));
    row.remove();
    row = new ShellRow(html(`${Resources.statsWidthProperty}: 150px`));

    const shell = Required.of(row.shell(look(ShellRow.name)));

    expect(early).toBeNull();
    expect(shell.draw(look(ShellRow.name), document.createElement("p"), "label-2", [])).not.toBeNull();
    expect(shell.draw(look(wide), document.createElement("p"), "label-2", [])).toBeNull();
  });

  it("copies a row with a check only while it shows the check as it is now", () => {
    const look = (check: string): LightRowLook => ShellRow.look(ShellRow.name, null, "shape", null, check);
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.check("m1|Accepted")}`);

    const drawn = row.shell(look("m1|Accepted"))?.draw(look("m1|Accepted"), document.createElement("p"), "label-2", []);

    expect(drawn?.querySelector("nol-teamrun-work-check")?.textContent).toBe("Ben accepted it.");
    expect(row.shell(look("m1|Done"))).toBeNull();
  });

  it("leaves a files card without words as it is", () => {
    const files = ShellRow.noFiles();
    row = new ShellRow(`${ShellRow.header()}${ShellRow.label}${ShellRow.text}${ShellRow.files(files.title)}`);
    const look = ShellRow.look(ShellRow.name, files);

    const drawn = Required.of(Required.of(row.shell(look)).draw(look, document.createElement("p"), "label-2", []));

    expect([files.title, drawn.querySelector("nol-teamrun-edited-files .title")?.textContent]).toEqual([String.empty, String.empty]);
  });
});
