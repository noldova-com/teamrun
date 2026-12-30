/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { writeFileSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { CodexDouble } from "./codex-double.ts";
import { DocsShot } from "./docs-shot.ts";
import type { DocsTool } from "./docs-tool.ts";

export class DocsScene {
  public static readonly SHOT_SWITCHES: readonly string[] = Object.isNull(DocsShot.folder) ? []
    : ["--force-device-scale-factor=2", "--disable-partial-raster"];
  public static readonly ACCOUNT: string = "you@example.com";
  public static readonly MODEL: string = "gpt-5.5-codex";
  private static readonly FILE: string = "codex-scene.json";
  private static readonly FIVE_HOURS: number = 300;
  private static readonly WEEK: number = 10_080;
  private static readonly HOUR_SECONDS: number = 3_600;
  private static readonly DAY_SECONDS: number = 86_400;

  private readonly turns: object[] = [];

  public get answers(): object {
    const now = Math.floor(Date.now() / 1_000);
    return {
      "account/read": { account: { type: "chatgpt", email: DocsScene.ACCOUNT, planType: "plus" } },
      "account/rateLimits/read": {
        rateLimits: {
          limitId: "codex",
          primary: { usedPercent: 34, windowDurationMins: DocsScene.FIVE_HOURS, resetsAt: now + 3 * DocsScene.HOUR_SECONDS },
          secondary: { usedPercent: 12, windowDurationMins: DocsScene.WEEK, resetsAt: now + 5 * DocsScene.DAY_SECONDS }
        },
        rateLimitsByLimitId: null
      },
      "model/list": {
        data: [
          DocsScene.modelOf(DocsScene.MODEL, "GPT-5.5-Codex", "The model tuned for coding work", true),
          DocsScene.modelOf("gpt-5.5", "GPT-5.5", "The broad model for work beyond code", false),
          DocsScene.modelOf("gpt-5.5-mini", "GPT-5.5-Mini", "A faster, cheaper model for small tasks", false)
        ],
        nextCursor: null
      }
    };
  }

  public reply(asked: string, answer: string, items: readonly object[] = []): this {
    this.turns.push({ asked, answer, items });
    return this;
  }

  public ask(asked: string, command: string): this {
    this.turns.push({ asked, asks: command });
    return this;
  }

  public hold(asked: string, answer: string): this {
    this.turns.push({ asked, answer, holds: true });
    return this;
  }

  public release(asked: string): this {
    this.turns.splice(0, this.turns.length, ...this.turns.map(t => "asked" in t && t.asked === asked ? { ...t, holds: false } : t));
    return this;
  }

  public command(asked: string, command: string, answer: string): this {
    this.turns.push({ asked, answer, command });
    return this;
  }

  public tools(asked: string, tools: readonly DocsTool[], answer: string): this {
    this.turns.push({ asked, answer, tools });
    return this;
  }

  public variablesIn(folder: string): Readonly<Record<string, string>> {
    const file = path.join(folder, DocsScene.FILE);
    writeFileSync(file, JSON.stringify({ answers: this.answers, turns: this.turns }));
    return { [CodexDouble.SCENE_VARIABLE]: file };
  }

  private static modelOf(model: string, displayName: string, description: string, isDefault: boolean): object {
    const efforts = [{ reasoningEffort: "low" }, { reasoningEffort: "medium" }, { reasoningEffort: "high" }];
    return { model, hidden: false, displayName, description, isDefault, inputModalities: ["text", "image"],
      supportedReasoningEfforts: isDefault ? [...efforts, { reasoningEffort: "persistent" }] : efforts };
  }
}
