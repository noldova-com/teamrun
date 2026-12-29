/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PointedRow } from "./pointed-row.fixture";

describe("PointedRow", () => {
  const title = "Compare the new coastal survey with the map of last year";

  const changesWith = async (rule: string): Promise<readonly string[]> => {
    PointedRow.applyLook();
    const style = document.head.appendChild(document.createElement("style"));
    const row = document.body.appendChild(document.createElement("div"));
    onTestFinished(() => {
      style.remove();
      row.remove();
    });
    style.textContent = `.probe-row { position: relative; display: flex; gap: 8px; width: 200px; height: 24px; }
      .probe-icon { flex: none; width: 16px; height: 16px; background: green; mask-image: linear-gradient(black, black); }
      .probe-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .probe-button { position: absolute; top: 0; right: 0; width: 24px; height: 24px; padding: 0; }
      .probe-row:not(:hover) .probe-button { display: none; } .probe-count { flex: none; width: 32px; margin-right: 32px; text-align: end; } ${rule}`;
    row.className = "probe-row";
    row.innerHTML = `<span class="probe-icon"></span><span class="probe-title">${title}</span><span class="probe-count">12</span><button type="button" class="probe-button" aria-label="More"></button>`;
    return (await PointedRow.changesAsync(row)).map(t => t.replace(/ from .*/, ""));
  };

  it("finds nothing in a row whose button has a place of its own", async () => {
    expect(await changesWith("")).toEqual([]);
  });

  it.each([
    ["an icon without text that disappears", ".probe-row:hover .probe-icon { opacity: 0; }", ["gone: probe-icon \"\""]],
    ["an icon without text that moves", ".probe-row:hover .probe-icon { transform: translateY(2px); }", ["moved: probe-icon \"\""]],
    ["a count that disappears", ".probe-row:hover .probe-count { visibility: hidden; }", ["gone: probe-count \"12\""]],
    ["a long title that loses room inside a box that stays", ".probe-title { box-sizing: border-box; } .probe-row:hover .probe-title { padding-right: 24px; }",
      [`moved: probe-title "${title.slice(0, 40)}"`]],
    ["a button over the count", ".probe-count { margin-right: 0; }", ["covered: probe-count \"12\" by More"]],
    ["a button over an icon without text", ".probe-button { right: auto; left: 0; }", ["covered: probe-icon \"\" by More"]]
  ])("finds %s", async (_name, rule, changes) => {
    expect(await changesWith(rule)).toEqual(changes);
  });
});
