/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, type WritableSignal, signal } from "@angular/core";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";

export class ChatDetails {
  private static readonly liveStepShown: WritableSignal<boolean> = signal(Resources.defaultShowLiveStep);
  private static readonly wakeReasonShown: WritableSignal<boolean> = signal(Resources.defaultShowWakeReason);
  private static readonly tokenCountsShown: WritableSignal<boolean> = signal(Resources.defaultShowTokenCounts);
  private static readonly lastTextOnlyShown: WritableSignal<boolean> = signal(Resources.defaultShowLastTextOnly);
  private static readonly failedStepsOpened: WritableSignal<boolean> = signal(Resources.defaultOpenFailedSteps);
  private static readonly otherChatsShownOpen: WritableSignal<boolean> = signal(false);
  private static readonly watches: WeakMap<IWindowPartContext, readonly (() => void)[]> = new WeakMap();

  public static readonly liveStep: Signal<boolean> = ChatDetails.liveStepShown.asReadonly();
  public static readonly wakeReason: Signal<boolean> = ChatDetails.wakeReasonShown.asReadonly();
  public static readonly tokenCounts: Signal<boolean> = ChatDetails.tokenCountsShown.asReadonly();
  public static readonly lastTextOnly: Signal<boolean> = ChatDetails.lastTextOnlyShown.asReadonly();
  public static readonly openFailedSteps: Signal<boolean> = ChatDetails.failedStepsOpened.asReadonly();
  public static readonly otherChatsOpen: Signal<boolean> = ChatDetails.otherChatsShownOpen.asReadonly();

  public static register(context: IWindowPartContext): void {
    ChatDetails.watches.set(context, [
      ChatDetails.follow(context, Resources.showLiveStepSetting, ChatDetails.liveStepShown, Resources.defaultShowLiveStep),
      ChatDetails.follow(context, Resources.showWakeReasonSetting, ChatDetails.wakeReasonShown, Resources.defaultShowWakeReason),
      ChatDetails.follow(context, Resources.showTokenCountsSetting, ChatDetails.tokenCountsShown, Resources.defaultShowTokenCounts),
      ChatDetails.follow(context, Resources.showLastTextOnlySetting, ChatDetails.lastTextOnlyShown, Resources.defaultShowLastTextOnly),
      ChatDetails.follow(context, Resources.openFailedStepsSetting, ChatDetails.failedStepsOpened, Resources.defaultOpenFailedSteps),
      ChatDetails.followOpen(context)
    ]);
  }

  public static release(context: IWindowPartContext): void {
    for (const unwatch of ChatDetails.watches.get(context) ?? [])
      unwatch();
    ChatDetails.watches.delete(context);
    ChatDetails.liveStepShown.set(Resources.defaultShowLiveStep);
    ChatDetails.wakeReasonShown.set(Resources.defaultShowWakeReason);
    ChatDetails.tokenCountsShown.set(Resources.defaultShowTokenCounts);
    ChatDetails.lastTextOnlyShown.set(Resources.defaultShowLastTextOnly);
    ChatDetails.failedStepsOpened.set(Resources.defaultOpenFailedSteps);
    ChatDetails.otherChatsShownOpen.set(false);
  }

  private static followOpen(context: IWindowPartContext): () => void {
    const apply = (value: JsonValue | undefined): void => ChatDetails.otherChatsShownOpen.set(value === Resources.otherChatMessagesOpen);
    apply(context.readSetting(Resources.otherChatMessagesSetting));
    return context.onSettingChanged(Resources.otherChatMessagesSetting, t => apply(t));
  }

  private static follow(context: IWindowPartContext, name: string, shown: WritableSignal<boolean>, fallback: boolean): () => void {
    const apply = (value: JsonValue | undefined): void => shown.set(Object.isBoolean(value) ? value : fallback);
    apply(context.readSetting(name));
    return context.onSettingChanged(name, t => apply(t));
  }
}
