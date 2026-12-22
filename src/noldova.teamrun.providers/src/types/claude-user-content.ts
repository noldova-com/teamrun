/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";

export type ClaudeUserContent = Extract<SDKUserMessage["message"], { readonly role: "user" }>["content"];
