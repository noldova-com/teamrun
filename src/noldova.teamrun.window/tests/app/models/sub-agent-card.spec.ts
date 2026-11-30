/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { MessageFocus } from "../../../src/app/models/message-focus";
import { SubAgentCard } from "../../../src/app/models/sub-agent-card";

describe("SubAgentCard", () => {
  const agent = new SubAgent("ta", "Explore", "Explore the parser", "claude-haiku-5", SubAgentStatus.Running, false, 3, 1200);
  const card = new SubAgentCard(new MessageFocus("c1", "m1", 2, false, 4), agent, 1000, "Alice", "A", 3, false, "claude-haiku-5", null);

  it("keeps its agent, author and model, keyed by its message and step", () => {
    expect([card.agent, card.startedAt, card.author, card.initials, card.color, card.isAuthorUnavailable, card.model, card.stopRefusal, card.key])
      .toEqual([agent, 1000, "Alice", "A", 3, false, "claude-haiku-5", null, "m1:4"]);
  });

  it("shows only a focus on its own message and step", () => {
    expect([card.shows(new MessageFocus("c9", "m1", 0, true, 4)), card.shows(new MessageFocus("c1", "m1", 2, false, 5)),
      card.shows(new MessageFocus("c1", "m2", 2, false, 4)), card.shows(null)]).toEqual([true, false, false, false]);
  });
});
