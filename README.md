# Тепло без Имени: игра

Пиксельный квест в браузере. Чистый JavaScript и canvas, без сборки и зависимостей.

- Играть локально: открыть `public/game/index.html`. Сразу вторая сцена: `index.html#stop`.
- Проверка: `node --experimental-websocket tools/playtest.mjs <сценарий> <папка для снимков>`, нужен Chrome.
- Публикация: Cloudflare Worker, `wrangler.jsonc`, адрес `warmthwithoutname.com/game/`.
- Замысел сцен: `design/`.
