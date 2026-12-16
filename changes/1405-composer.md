### Fixed

- **Type as soon as a chat opens:** the message box takes text at once, also while a long chat and its unsent message still load (#1405).
  The unsent message then appears above what you typed, with an empty line between them.
- **No unsent message is lost:** what you typed stays when you close a tab and open it again at once, when you leave a chat and come back, and when a save fails (#1441).
  When an unsent message can't be saved as you close, the window stays open and one error names the chat and the reason.
  Close again to quit without it.
- **Two windows can change the same unsent message:** when another window saved a newer one, yours no longer loses what you typed.
  Lines only you changed stay changed, and the rest of what you typed goes below the other window's text.
  Files you removed stay removed, and the other window's files are never taken for yours.
- **A changed waiting message isn't lost with its tab:** when you close the tab or the window, or open another chat, while you edit a waiting message, your changed text goes into the chat's message box as an unsent message.
  Escape and Cancel still drop the change.
