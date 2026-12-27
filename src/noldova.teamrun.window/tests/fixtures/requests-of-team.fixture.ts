/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import {
  ApprovalKind, type ApprovalQuestion, Chat, ChatListParams, Department, Harness, MethodName, OrganizationChat, OrganizationParent, Teammate, TeammatePlacement
} from "@noldova/teamrun.protocol";

import { OldRequests } from "./old-requests.fixture";
import { Required } from "./required.fixture";
import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class RequestsOfTeam extends OldRequests {
  public static readonly below: readonly string[] = ["Nora", "Bob", "Mia", "Leo", "Zoe", "Dan"];
  private static readonly department: Department =
    new Department("d1", "Trail notes", "department", OrganizationParent.teammate("lead"), "nora", 0, "c", "u");
  private static readonly placements: readonly TeammatePlacement[] = [new TeammatePlacement("lead", OrganizationParent.person, 0),
    new TeammatePlacement("eve", OrganizationParent.person, 1), new TeammatePlacement("nora", OrganizationParent.department("d1"), 0),
    ...["bob", "mia", "leo", "zoe"].map((t, index) => new TeammatePlacement(t, OrganizationParent.department("d1"), index + 1)),
    new TeammatePlacement("dan", OrganizationParent.teammate("bob"), 0)];

  private readonly names: Map<string, string> = new Map<string, string>();

  public constructor(width: string = "900px") {
    super(width);
    const people = ["Lead", "Eve", ...RequestsOfTeam.below];
    this.feed.context.answer(MethodName.ChatList, t => (ChatListParams.fromJson(t).projectId === SampleData.project.id
      ? [new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp)] : people.map(u => RequestsOfTeam.chatOf(u))).map(u => u.toJson()))
      .answer(MethodName.OrganizationList, () => [SampleData.organizationOf([RequestsOfTeam.department], RequestsOfTeam.placements).toJson()])
      .answer(MethodName.TeammateList, () => people.map(t => new Teammate(t.toLowerCase(), this.names.get(t) ?? t, null, "a1", Harness.Provider, null, null, "t", "t").toJson()));
  }

  public wait(name: string, words: string, minute: number, kind: ApprovalKind = ApprovalKind.Command, payload: JsonValue = null,
    questions: readonly ApprovalQuestion[] = []): string {
    return this.askFrom(`org-${name.toLowerCase()}`, name, words, minute, kind, payload, questions);
  }

  public rename(name: string, shown: string): void {
    this.names.set(name, shown);
  }

  public async openAsync(count: number): Promise<void> {
    await this.feed.openWithComposerAsync();
    await this.waitingAsync(count);
    await this.shownAsync(count > 0);
  }

  public rows(): readonly HTMLElement[] {
    return this.feed.all("nol-teamrun-waiting-row");
  }

  public texts(): readonly string[] {
    return this.rows().map(t => this.wordsIn(t));
  }

  public buttonOf(row: number, label: string): HTMLButtonElement {
    return Required.of([...Required.of(this.rows()[row]).querySelectorAll("button")].find(t => t.textContent.trim() === label));
  }

  public more(): HTMLElement {
    return Required.of(this.feed.all(".nol-teamrun-waiting-more")[0]);
  }

  public async pressAsync(button: HTMLElement): Promise<void> {
    button.focus();
    button.click();
    await this.feed.view.settleAsync();
  }

  public async listAsync(count: number): Promise<void> {
    await this.pressAsync(this.more());
    await Wait.until(() => expect(this.rows()).toHaveLength(count));
  }

  private static chatOf(name: string): Chat {
    const id = name.toLowerCase();
    return new Chat(id === "lead" ? "c1" : `org-${id}`, null, `Organization · ${name}`, SampleData.timestamp, SampleData.timestamp, false, null, null, false, null, false, [], false, false,
      null, new OrganizationChat(SampleData.organizationOf([], []).id, id));
  }
}
