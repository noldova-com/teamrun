/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { StepPlace } from "../../../src/app/models/step-place";
import { Required } from "../../fixtures/required.fixture";
import { StepMoveCase } from "../../fixtures/step-move-case.fixture";

describe("StepPlace", () => {
  const row = document.createElement("div");
  const placeOf = (text: string, top: number, height: number): StepPlace => {
    const body = document.createElement("div");
    const content = document.createElement("div");
    body.dataset["loneStep"] = "4";
    content.className = "call-body";
    content.textContent = text;
    content.style.marginTop = `${String(top)}px`;
    content.style.height = `${String(height)}px`;
    body.style.display = "flow-root";
    body.append(content);
    row.replaceChildren(body);
    return Required.of(StepPlace.of(body, row)[0]);
  };

  beforeEach(() => document.body.append(row));

  afterEach(() => row.remove());

  it.each([
    new StepMoveCase("end where the text loses its start", "Then go.", 20),
    new StepMoveCase("start where the text stays", "Check it. Then go.", -10),
    new StepMoveCase("start where the text becomes another", "Then stop.", -10),
    new StepMoveCase("start where the text grows", "First, Check it. Then go.", -10)
  ])("measures a step's move from its $name", ({ after, moved }) => {
    const before = placeOf("Check it. Then go.", 10, 60);

    expect(before.movedTo(placeOf(after, 20, 30))).toBe(moved);
  });

  it("finds no place in a step with nothing open", () => {
    expect(StepPlace.of(document.createElement("div"), row)).toEqual([]);
  });
});
