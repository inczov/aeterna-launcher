# Функционал Mitrium Launcher - разбор

Зафиксировано по установленному у нас Mitrium Launcher 2.10.0
(`%LOCALAPPDATA%\mitrium_launcher\app-2.10.0`, `resources/app.asar`).
Это карта того, что есть у эталона: какая кнопка за что отвечает,
куда ведёт и какие папки открывает. По ней решаем, что переносим в Aeterna.

Серверную часть (`servers:*`, `server-profiles:*`, `server-profile-tunnels:*`)
в Aeterna не переносим - серверов там нет. Соцсети и аккаунт Mitrium
(`social:*`, `identity-auth:*`) тоже не трогаем: у Aeterna свой вход
по лицензии Microsoft. Остальное - по списку ниже.

---

## 1. Раскладка данных

Mitrium держит данные в `%APPDATA%\mitrium-launcher\data\`:

```
data/
  instances/<uuid>/     сборка: mods, config, saves, screenshots, resourcepacks,
                        shaderpacks, data, schematics, runtime, .fabric,
                        instance.json, icon.png, options.txt, servers.dat
  versions/<версия>/    файлы версий Minecraft (общие)
  libraries/            библиотеки (общие)
  assets/               ресурсы, скины (общие)
  metadata/             метаданные загрузчиков
```

**Отличие от нашего.** У Mitrium `versions/`, `libraries/`, `assets/`
общие на все сборки, а различаются только моды и настройки. У нас
каждая сборка - отдельная папка со своими файлами версии. Так проще
и нельзя сломать чужую сборку, но места на диске тратится больше.

## 2. Сборки (instances)

| Действие | Канал | Что делает | Куда ведёт |
|---|---|---|---|
| Список | `instances:list` | показывает все сборки | - |
| Создать | `instances:create` | новая папка в `data/instances` | `data/instances/<uuid>` |
| Дублировать | `instances:duplicate` | копия сборки | новая папка в `instances` |
| Импорт | `instances:import` | сборка из архива | `data/instances/<uuid>` |
| Экспорт | `instances:export` | сборка в архив | выбранная папка в проводнике |
| Открыть папку | `instances:open-folder` | папка сборки | `data/instances/<uuid>` |
| Удалить | `instances:remove` | снос сборки | - |
| Выбрать | `instances:select` | активная сборка | - |
| Переставить | `instances:reorder` | порядок в списке | - |
| Счётчики | `instances:get-stats` | размер, моды, версия | - |
| Настройки | `instances:update` | память, разрешение, JVM-аргументы | `instance.json` |

Файл `instance.json` хранит: `id`, `name`, `gameDirectory`,
`minecraftVersion`, `loader`, `loaderVersion`, `memory`, `resolution`,
`extraJvmArgs`, `extraGameArgs`, `createdAt`, `updatedAt`.

## 3. Версии и установка

| Действие | Канал | Что делает |
|---|---|---|
| Список версий | `versions:list` | все версии Mojang с установленными |
| Обновить список | `versions:refresh` | перечитывает манифест |
| Версия | `versions:get` | манифест конкретной версии |
| Совместимость | `versions:loader-compatibility-check` | подходит ли загрузчик под версию |
| Версии загрузчика | `versions:list-loader-versions` | какие версии Fabric/Forge есть |
| Поставить ваниллу | `install:vanilla-instance` | скачивает версию Minecraft |
| Диагностика | `install:diagnose-vanilla-instance` | что сломано в установке |
| Починка | `install:repair-vanilla-instance` | докачивает недостающее |

## 4. Моды, ресурспаки, шейдеры, датапаки

У всех пяти групп одинаковый набор действий:

| Действие | Канал |
|---|---|
| Список | `mods:list` / `resource-packs:list` / `shader-packs:list` / `data-packs:list` |
| Импорт из файла | `mods:import-local` / `resource-packs:import-local` / … |
| Открыть папку | `mods:open-folder` / `resource-packs:open-folder` / … |
| Включить/выключить | `mods:set-enabled` / `resource-packs:set-enabled` / … |
| Удалить | `mods:remove` / `resource-packs:remove` / … |
| Удалить много | `mods:remove-many` / `resource-packs:remove-many` / … |

Папки: `mods/`, `resourcepacks/`, `shaderpacks/`, `data/`.

## 5. Миры (saves) и скриншоты

| Дейтие | Канал | Что делает | Куда ведёт |
|---|---|---|---|
| Список миров | `saves:list` | миры с размерами | - |
| Размеры | `saves:sizes` | сколько занимает мир | - |
| Открыть папку | `saves:open-folder` | папка миров | `saves/` |
| Открыть мир | `saves:open-world-folder` | конкретный мир | `saves/<мир>/` |
| Экспорт | `saves:export` | мир в архив | выбранная папка |
| Удалить | `saves:remove` | снос мира | - |
| Скриншоты | `screenshots:list` | список с превью | - |
| Превью | `screenshots:preview` / `:thumbnail` | картинка | - |
| Открыть папку | `screenshots:open-folder` | папка скриншотов | `screenshots/` |
| Копировать | `screenshots:copy-to-clipboard` | скриншот в буфер | - |

## 6. Модпаки и CurseForge

| Действие | Канал | Что делает |
|---|---|---|
| Поиск | `content-providers:search` | поиск по каталогу |
| Список | `content-providers:list` | провайдеры (Modrinth, CurseForge) |
| Установить проект | `content-providers:install-project` | ставит сборку/мод |
| Версии проекта | `content-providers:list-project-versions` | список версий |
| Экспорт модпака | `content-providers:export-modpack` | .mrpack |
| Импорт архива | `content-providers:import-modpack-archive` | .mrpack / .zip → сборка |
| Обновить | `content-providers:update-installed-content` | обновление установленного |
| CurseForge | `curseforge:add-restricted-modpack-file` | файлы из закрытого мода |
| Откат | `curseforge:rollback-modpack-install` | откат установки |

## 7. Фоновые задачи

`tasks:list` / `tasks:pause` / `tasks:resume` / `tasks:cancel` / `tasks:clear-history` /
`tasks:updated` - очередь скачиваний с паузой и отменой.

## 8. Хранилище и очистка

| Действие | Канал | Что делает |
|---|---|---|
| Занято места | `storage:get-usage` | счётчик по папкам |
| Очистить кэш | `storage:clear-cache` | кэш лаунчера |
| Неиспользуемые версии | `storage:get-unused-versions` / `remove-unused-versions` | версии без сборок |
| Осиротевшие библиотеки | `storage:get-orphan-libraries` / `remove-orphan-libraries` | библиотеки без сборок |
| Временные файлы | `storage:get-temp-files` / `clear-temp-files` | недокачанное |
| База | `storage:compact-database` / `get-database-stats` | sqlite |

## 9. Настройки и система

| Действие | Канал | Что делает |
|---|---|---|
| Настройки | `settings:get` / `settings:update` | общие настройки |
| **Смена папки данных** | `settings:choose-data-root` / `change-data-root` | перенос всего в другое место |
| Java | `system:choose-java-executable` / `java:list` / `java:scan` / `java:validate` | поиск и проверка JDK |
| Память | `system:get-memory-info` | сколько в системе |
| Показать файл | `system:show-item-in-folder` | выделить файл в проводнике |
| Внешняя ссылка | `system:open-external` | открыть в браузере |
| Лог лаунчера | `system:get-launcher-log-path` | где лежит лог |

## 10. Сеть

`network:get` - состояние сети. `network-bypass:start` / `stop` / `get` /
`update-settings` - **Connection Fix**: обход блокировок (отдельный прокси-процесс,
папка `network-bypass` рядом с приложением).

## 11. Аккаунты

`accounts:microsoft-start-login` / `complete-login` / `wait-for-login` -
вход по Microsoft. `accounts:create-offline` - локальный аккаунт.
`accounts:upload-skin`, `set-active-skin`, `set-active-cape`, `hide-cape` -
скины и плащи. `accounts:remove`, `select`, `refresh-microsoft-profile`.

## 12. Запуск

`launch:instance` - запуск сборки. `launches:kill` - остановить.
`launches:list` / `list-logs` / `read-log` - журналы запусков.

## 13. Служебное

`launcher-banners:list` - баннеры на главной. `launcher-updates:*` - обновление
самого лаунчера и показ changelog. `notifications:*` - уведомления.
`service-status:*` - статус сервисов. `problem-reports:submit` - отчёт
о проблеме. `deep-link:open` - открытие по ссылке `aeterna://`.
`storage:compact-database` - уборка базы.

---

# Что уже есть в Aeterna

| Возможность | Статус |
|---|---|
| Сборки в отдельных папках `instances/` | сделано: `electron/main/game/instances.ts` |
| Имя папки `1.21.11`, `1.21.11(1)` | сделано |
| Скачивание модпака с Modrinth | сделано: `electron/main/game/modpacks.ts` |
| Файлы сборки (моды, конфиги, миры…) | сделано: `electron/main/game/files.ts` |
| Открыть папку сборки | сделано, открывает папку **выбранной** сборки |
| Очистка старых загрузок | сделано: `game:storage:clean` |
| Удаление старых версий и осиротевших библиотек | частично: чистим версии, библиотеки - нет |
| Открыть папку модов/миров/скриншотов | сделано, через блок «Файлы сборки» |
| Список миров с размерами | нет |
| Экспорт сборки в архив | нет |
| Дублирование сборки | нет |
| Перестановка сборок в списке | нет |
| Смена папки данных лаунчера | нет |
| Пауза/отмена фоновых задач | нет |
| Connection Fix (обход блокировок) | нет |
| Загрузка/смена скинов | нет |
| Отчёты о проблеме | нет |
| Баннеры на главной | нет |

# Порядок переноса

1. **Список миров и скриншотов** - самое заметное, файлы уже на диске.
2. **Экспорт и дублирование сборки** - полезно, файлы уже разложены.
3. **Смена папки данных** - нужна, когда диск забит.
4. **Очистка осиротевших библиотек** - экономит место.
5. **Фоновые задачи с паузой** - нужно, когда качается много.
6. **Connection Fix** - спасает, когда заблокированы серверы Mojang.

Серверы, соцсети и аккаунт Mitrium не переносим.
