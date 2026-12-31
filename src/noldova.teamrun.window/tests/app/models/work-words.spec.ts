/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WorkWords } from "../../../src/app/models/work-words";

describe("WorkWords", () => {
  it.each([
    ["", ""],
    ["  \n\n ", ""],
    ["Draw the map\nThen fold it", "Draw the map"],
    ["## Plan for the **map**\n\nMore", "Plan for the map"],
    ["> **Shall I go on?**\n> It takes an hour.\n\nyes, go on", "yes, go on"],
    ["> Only a quote", "Only a quote"],
    ["- See [the page](https://example.com) and `npm test`", "See the page and npm test"]
  ])("takes the first line of %j outside its quotes as plain text", (text, expected) => {
    expect(WorkWords.lineOf(text)).toBe(expected);
  });

  it.each([
    ["ok", "The map is drawn.", "Draw the whole map", "The map is drawn."],
    ["1.25", "The map is drawn.", "", "The map is drawn."],
    ["stay with thicker!", "The map is drawn.", "", "The map is drawn."],
    ["draw the map again", "The map is drawn.", "Draw the whole map", "draw the map again"],
    ["ok", "", "Draw the whole map", "Draw the whole map"],
    ["ok", "", "ok", ""],
    ["ok", "", "", ""],
    ["", "The map is drawn.", "", "The map is drawn."],
    ["地图上所有小屋的名字都要改成德语", "The map is drawn.", "", "地图上所有小屋的名字都要改成德语"]
  ])("says %j after %j in work begun with %j as %j, so a short answer never stands alone", (asked, said, startedWith, expected) => {
    expect(WorkWords.ofReply(asked, said, startedWith)).toBe(expected);
  });
});
