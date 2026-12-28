/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type {
  BackgroundTask,
  BackgroundTaskClearParams,
  BackgroundTaskIdParams,
  BackgroundTaskListParams,
  BackgroundTaskPage,
  BackgroundTasksClearedPayload,
  ChatIdParams
} from "@noldova/teamrun.protocol";

import type { TaskEnd } from "../models/task-end.js";
import type { TaskStart } from "../models/task-start.js";

export interface IBackgroundTasksService {
  startAsync(chatId: string, messageId: string, kind: string, start: TaskStart, teammateId?: string | null): Promise<BackgroundTask | null>;
  write(messageId: string, taskId: string, text: string): void;
  endAsync(messageId: string, end: TaskEnd): Promise<void>;
  listAsync(params: ChatIdParams): Promise<readonly BackgroundTask[]>;
  pageAsync(params: BackgroundTaskListParams): Promise<BackgroundTaskPage>;
  readAsync(params: BackgroundTaskIdParams): Promise<BackgroundTask>;
  stop(params: BackgroundTaskIdParams): Promise<BackgroundTask>;
  listRunning(): readonly BackgroundTask[];
  endedOfAsync(messageId: string, taskId: string): Promise<BackgroundTask | null>;
  ownersOf(chatId: string, taskIds: readonly string[]): readonly string[];
  clearFinishedAsync(params: BackgroundTaskClearParams): Promise<BackgroundTasksClearedPayload>;
  forget(chatIds: readonly string[]): void;
  stopReplies(messageIds: ReadonlySet<string>): void;
  stopTeammate(teammateId: string, chatId: string | null): void;
}
