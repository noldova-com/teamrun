/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { VirtualRowLight } from "@noldova/ui.components.angular";

import type { OtherChatsFeed } from "./other-chats-feed.fixture";
import { Required } from "./required.fixture";

export class LightRowCheck {
  private static readonly parts: string = ".nol-message-author, .nol-message-avatar, .nol-message-time, .sender-place, .name-work, .name-text, "
    + ".nol-message-content, .nol-message-footer, .nol-message-actions, .stats-button, .nol-markdown-blocks *:not(pre *, svg *), "
    + "nol-teamrun-edited-files, nol-teamrun-edited-files *, .header-chip, .reply-error, .reply-error *, .activity-label, "
    + "nol-teamrun-work-check, nol-teamrun-work-check *";
  private static readonly spoken: string = "[role], [aria-label], [aria-labelledby], [aria-hidden], [aria-expanded], [aria-checked], "
    + "[alt], [title], a, button, input, h1, h2, h3, h4, h5, h6, p, ul, ol, li, table, thead, tbody, tr, th, td, blockquote, pre, code, hr, img, time";
  private static readonly states: readonly string[] = ["role", "aria-label", "aria-expanded", "aria-checked", "aria-haspopup", "aria-pressed", "alt", "title",
    "href", "type", "scope", "start"];
  private static readonly styles: readonly string[] = ["color", "background-color", "font", "opacity", "visibility", "text-decoration-line", "border-color",
    "cursor"];
  private readonly feed: OtherChatsFeed;

  public constructor(feed: OtherChatsFeed) {
    this.feed = feed;
  }

  public light(slot: Element): VirtualRowLight | null {
    const draw = this.feed.view.history()["lightRowOf"];
    const id = Required.of(slot.querySelector<HTMLElement>("nol-teamrun-history-message")).dataset["messageId"];
    const message = Required.of(Array.from({ length: this.feed.count() }, (_, i) => this.feed.messageAt(i)).find(t => t.id === id));
    const label = Required.of(slot.querySelector(".nol-message-label"));
    return draw({ $implicit: message, index: Number(slot.getAttribute("data-nol-row")), height: 0, labelId: label.id, descriptionId: "", previousEnd: null });
  }

  public slots(): readonly HTMLElement[] {
    return [...this.feed.view.element().querySelectorAll<HTMLElement>("[data-nol-row]")];
  }

  public compare(slot: HTMLElement): string {
    const full = slot.querySelector<HTMLElement>("nol-teamrun-history-message");
    if (Object.isNull(full))
      return "another kind";
    const light = this.light(slot);
    if (Object.isNull(light))
      return "full";
    const holder = slot.cloneNode(false) as HTMLElement;
    holder.style.width = `${slot.getBoundingClientRect().width}px`;
    holder.append(light.element);
    slot.after(holder);
    const [wanted, drawn] = [LightRowCheck.boxes(slot, full), LightRowCheck.boxes(holder, light.element)];
    const classes = [full.className, light.element.className].map(t => t.split(" ").filter(u => u.length > 0).sort().join(" "));
    const spoken = [full, light.element].map(t => LightRowCheck.spokenIn(t));
    const texts = [full, light.element].map(t => (t.textContent ?? "").replace(/\s+/g, " ").trim());
    holder.remove();
    const faults = wanted.flatMap((t, i) => t === drawn.at(i) ? [] : [`${t} is ${drawn.at(i)}`]).slice(0, 4);
    if (wanted.length !== drawn.length)
      faults.push(`${wanted.length} parts are ${drawn.length}`);
    if (classes.at(0) !== classes.at(1))
      faults.push(`classes ${classes.join(" are ")}`);
    if (spoken.at(0) !== spoken.at(1))
      faults.push(`spoken ${spoken.join("\nis\n")}`);
    if (texts.at(0) !== texts.at(1))
      faults.push(`text ${texts.join(" is ")}`);
    return faults.length === 0 ? "light" : faults.join("; ");
  }

  private static spokenIn(row: Element): string {
    return [row, ...row.querySelectorAll(LightRowCheck.spoken)].filter(t => Object.isNull(t.closest("[aria-hidden=true], svg"))).map(t => {
      const states = LightRowCheck.states.filter(u => t.hasAttribute(u)).map(u => `${u}=${t.getAttribute(u)}`);
      return [t.tagName.toLowerCase(), ...states, ...LightRowCheck.namesOf(t)].join(" ");
    }).join("\n");
  }

  private static namesOf(element: Element): readonly string[] {
    const ids = (element.getAttribute("aria-labelledby") ?? "").split(" ").filter(t => t.length > 0);
    return ids.map(t => `named by ${document.getElementById(t)?.textContent.trim()}`);
  }

  private static boxes(slot: Element, row: Element): readonly string[] {
    const { left, top } = slot.getBoundingClientRect();
    return [slot, row, ...row.querySelectorAll(LightRowCheck.parts)].map(t => {
      const box = t.getBoundingClientRect();
      const look = getComputedStyle(t);
      const name = [t.tagName.toLowerCase(), ...[...t.classList].sort()].join(".");
      if (["contents", "none"].includes(look.display))
        return `${name} ${look.display}`;
      const place = [box.left - left, box.top - top, box.width, box.height].map(u => (Math.round(u * 8) / 8).toString()).join(" ");
      return [name, place, ...LightRowCheck.styles.map(u => look.getPropertyValue(u))].join(" ");
    });
  }
}
