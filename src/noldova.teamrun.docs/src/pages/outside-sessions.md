# Outside agents

A coding agent you run outside TeamRun, on the same computer, such as Codex or Claude Code in a terminal, can write to your teammates and read their replies.
It's off until you turn it on.

## Turn it on

1. In Settings › TeamRun, under **Outside sessions**, turn on **Outside sessions**.
2. Choose **Connect outside agents**.
   The **Outside sessions** page shows the **Address** and the **Token**.
3. Where the outside agent runs, set the environment variable `TEAMRUN_TOKEN` to the token: **Show** shows it, and **Copy** copies it.
4. Add TeamRun to the agent's MCP settings.
   The page has ready settings to paste, **Codex, in config.toml** and **Claude Code, in .mcp.json**, which name the variable, never the token itself.

**Outside port**, in Settings, sets the port, from 1024 to 65535; the default is 47391.

![Outside sessions on, with the address, the token hidden, and ready settings for Codex and Claude Code](/screenshots/outside-sessions-page.png)

## What an outside agent can do

- List your teammates, and your 30 latest chats, without their messages.
- Send a message to a teammate, in the teammate's own chat for outside messages, or in a chat that's already there.
- Read the replies to its own messages.

Nothing is sent to it unasked: it reads replies when it asks for them.

## What you see

- Each teammate gets a chat named **From outside TeamRun** with the teammate's name.
- An outside message shows with an **Outside** chip and "from outside TeamRun".
- The teammate treats it as coming from someone it doesn't know.
- An outside message starts the teammate without asking you; what the teammate then does still asks as its mode in that chat says.
- The outside chat starts in the provider's default mode, never an unrestricted one.
  If an outside message goes to another chat in an unrestricted mode, that reply runs in the provider's default mode; in the outside chat itself, a mode you chose for it is used as it is.
  An [ACP agent](acp-agents.md) you added runs such a reply in its default mode, whichever mode the other chat has.
- While a chat is busy, it turns the next outside message away.

## Reset the token

Choose **Reset token**: the old token stops working at once, and you give the agent the new one.
A message the old token sent that TeamRun hadn't yet passed to its teammate isn't sent, so no teammate starts and no new chat opens on the old token's behalf after the reset.

On a Linux desktop without a keyring, outside sessions stay off, and the page says so.
While the Keychain on a Mac, or the keyring on Linux, waits for your password, the page says so, and outside sessions start by themselves once you've answered it.
