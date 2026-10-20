# WebSocket chat — FE/BE contract

## Endpoint
`ws(s)://{host}/posts/{post_id}/chat`

**Авторизация — HttpOnly cookie `access_token`** (тот же, что ставят
`/auth/login` и `/auth/refresh`). Браузер сам шлёт Cookie на handshake.
`?token=<access_token>` в query — **deprecated** legacy-fallback
(backend#54), НЕ использовать в новых интеграциях: JWT в URL течёт в логи
браузера/прокси. FE не должен передавать токен через query.

## Client → Server
| type     | payload                                                          |
|----------|------------------------------------------------------------------|
| message  | `{ "type": "message", "message": "text" }`                       |
| delete   | `{ "type": "delete", "message_id": "uuid" }`                     |
| reaction | `{ "type": "reaction", "message_id": "uuid", "reaction": "👍" }` |

## Server → Client
| type     | payload                                                                                          |
|----------|--------------------------------------------------------------------------------------------------|
| history  | `{ "type": "history", "messages": [...] }` — old → new (FE **не** переворачивает)                |
| message  | `{ "type": "message", "message": { ... } }`                                                      |
| delete   | `{ "type": "delete", "message_id": "uuid" }` — broadcast всем                                    |
| reaction | `{ "type": "reaction", "message_id": "...", "reaction": "👍", "user_id": "..." }` — broadcast    |
| error    | `{ "type": "error", "message": "..." }` — только отправителю; FE → EN через `mapChatWsError`     |

## Auth & Guest
- Авторизация решается на handshake по HttpOnly cookie `access_token` (backend#54).
- Авторизованный пользователь может `message` / `delete` / `reaction`.
- Гость подключается **без cookie** — read-only: получает `history`, но
  `send` / `delete` / `reaction` возвращают `error`.
- В UI гостю показывается кнопка «Sign in to join the chat».
