# Panvo

Make interactive comics from your images, captions, and sounds, right in the browser. Panvo is a single HTML file: no install, no account, no internet connection. Share the result as one HTML file anyone can open.

Türkçe: Panvo, görsel, metin ve sesle tarayıcıda etkileşimli çizgi roman hazırlamanı sağlayan tek dosyalık, çevrimdışı bir düzenleyicidir. Arayüz İngilizce açılır, sağ üstteki dil menüsünden Türkçeye geçilebilir. [Türkçe belgeler: README.tr.md](README.tr.md)

**[Download Panvo v0.3.0](https://github.com/emincan2000/panvo/releases/download/v0.3.0/Panvo-v0.3.0.html)** (one HTML file, about 520 KB, works offline) · [All releases](https://github.com/emincan2000/panvo/releases)

![Selecting a panel, editing its caption, raising the zoom, and previewing the page in the Panvo editor](docs/panvo-demo.gif)

## What you can do

- Lay out panels on a 3 by 2 grid and give each one an image, a caption, and an optional sound.
- Choose the text type: caption, speech, thought, or sound effect.
- Set how far each panel zooms in and how long its animation takes, then preview the page exactly as a reader will see it.
- Save an editable project file, or export a standalone reader copy to share.
- Let an AI assistant build and edit projects for you through the included MCP server.
- Switch the interface between English and Turkish with the language menu in the top right. The choice is remembered in that browser, and reader copies use the same language.

Everything stays on your device. Panvo sends no files to any server.

## Make your first comic

1. Download `Panvo-v0.3.0.html` and open it. On a computer, double-click it; on a phone, open it from the file manager in a browser. Current Chrome, Edge, Firefox, and Safari are supported.
2. The editor opens with a three-panel sample project. Click a panel to edit it, or use **New** to start from an empty project.
3. **Add panel** adds a panel. Each panel spans 1 to 3 columns and 1 to 2 rows; when a page is full, the next panel starts a new page.
4. **Choose image** adds a PNG, JPEG, WebP, GIF, AVIF, or BMP. You can also drop an image file onto a panel on the page.
5. Pick the text type and write the panel text.
6. **Choose sound** adds your own recording (MP3, WAV, OGG, AAC, M4A, WebM, or FLAC). A panel with sound stays on screen until the sound ends.
7. Use the **Zoom** and **Animation length** sliders, then **Preview**. Tap, Enter, Space, or the right arrow moves to the next panel; Esc stops.
8. **Save project** to keep working later, and **Export for readers** when you want to share.

## Two files: project and reader copy

| | Project file | Reader copy |
|---|---|---|
| Made with | Save project | Export for readers |
| File | `name.cizgiroman.json` | `name.html` |
| Purpose | Keep editing: open it again with **Open** | Share and read: opens in any browser, no editor needed |
| Contains | Panels, text, settings, embedded images and sounds | The comic plus the player, in one page |
| Editable | Yes | No |

Keep the project file as your source. Send the reader copy to readers. The project format and the `.cizgiroman.json` extension are the same as in earlier versions, so older projects open as before.

## Build comics with an AI assistant (MCP)

`mcp/server.mjs` is a local [Model Context Protocol](https://modelcontextprotocol.io) server. It lets an MCP client such as Claude Desktop, Claude Code, or Cursor create and edit Panvo projects from your own images and sounds. The editor does not need it; it is a separate, optional install.

What it does:

| Tool | Action |
|---|---|
| `create_project` | Creates a new project, optionally with its first panels. Never overwrites an existing file. |
| `get_project` | Summarizes the title, page layout, and panels. Media is listed by name, type, and size, not content. |
| `add_panel` | Adds a panel at a position or at the end. |
| `update_panel` | Changes only the given fields. An empty `image` or `audio` removes that media. |
| `remove_panel` | Deletes a panel. The last panel cannot be deleted. |

Panel fields match the editor: `text`, `kind` (`cap` caption, `say` speech, `think` thought, `fx` effect), `width` 1 to 3, `height` 1 to 2, `zoom` 0 to 100, `duration` 0 to 60000 ms, and `image` and `audio` as paths inside the work folder. Version 1 projects saved earlier are edited in place; panels and media you do not touch stay exactly as they were.

### Setup

Requires Node.js 22.2 or later. Clone the repository (or extract the source archive from a release) and install the dependencies once:

```sh
git clone https://github.com/emincan2000/panvo.git
cd panvo
npm ci
```

Create a work folder and put your images and sounds in it, for example `comics/media/door.png` and `comics/media/creak.wav`. Then add the server to your client's MCP configuration. All paths must be absolute; `which node` (Linux, macOS) or `where node` (Windows) prints the Node path.

```json
{
  "mcpServers": {
    "panvo": {
      "command": "/usr/local/bin/node",
      "args": ["/home/you/panvo/mcp/server.mjs", "/home/you/comics"]
    }
  }
}
```

On Windows, double the backslashes: `"C:\\Users\\you\\panvo\\mcp\\server.mjs"`. With Claude Code:

```sh
claude mcp add panvo -- /usr/local/bin/node /home/you/panvo/mcp/server.mjs /home/you/comics
```

Restart the client and ask, for example:

> With panvo, create night-door.cizgiroman.json titled "Night Door". Panel 1 uses media/door.png, is two columns wide, and says "The door creaked." Panel 2 is speech, "Who's there?", with the sound media/creak.wav.

Open the resulting file in the editor with **Open**. To continue with the server after editing in the editor, replace the file in the work folder with the one you saved.

### Limits and safety

- The server only works inside the work folder given as its second argument. Absolute paths, `..`, and symbolic links that lead outside it are rejected.
- Project files must end in `.cizgiroman.json` and must not be symbolic links. The folder of a new project must already exist.
- Images must be PNG, JPEG, WebP, GIF, AVIF, or BMP; sounds MP3, WAV, OGG, AAC, M4A, WebM, or FLAC. The content must match the extension, and each file is limited to 32 MB.
- It talks to the client over stdio and makes no network connections. It has no tools to delete files, list folders, or read arbitrary files.
- Writes are atomic: a temporary file is flushed and moved into place, so a half-written project never appears. An invalid request leaves the file unchanged.
- Concurrent writers on the same machine are serialized with a `.<name>.cizgiroman.json.lock` file next to the project. If the lock is not released within 10 seconds the call fails with a "try again" error. A lock left by a process that is no longer running is cleared; the error message names the lock file if you need to delete it by hand.
- The editor does not use the lock, so right before writing the server checks whether the file changed since it was read and refuses to write if it did. A change made in the brief moment between that check and the write can still be lost.

## Use the player on your own page

`player/player.js` plays one page of panels inside any element. Copy it with `player/player.css` and give the container a height and `position: relative`.

```html
<link rel="stylesheet" href="./player/player.css">
<div id="stage" style="position: relative; height: 70vh"></div>
<script type="module">
  import { playComicPage } from './player/player.js';

  const result = await playComicPage(document.querySelector('#stage'), [
    { area: '1 / 1 / 3 / 4', image: './images/pier.png',
      bubbles: [{ kind: 'cap', text: 'The last ferry left the pier.' }] },
  ]);
</script>
```

- The grid has three columns and two rows; `area` is a CSS Grid placement.
- A panel may take `image`, `pos`, `size`, `overlay`, or `bg` (a layered CSS background).
- A bubble has `text` (inserted as plain text), `kind` (`say`, `think`, `cap`, `fx`), `x` and `y` in percent, and an optional `tail` (`l`, `r`).
- The page advances on its own. Esc or the optional `signal` skips it. The promise resolves to `completed` or `skipped`.
- The optional third argument may contain `speak(bubble, signal)` (resolve `true` when speech has finished, `false` when there is no sound), `stopVoice()`, `onPanel(panel)`, `onExit(result)`, and `timings` in milliseconds. Default timings are at the top of `player.js`.

### Project file format

A project is a JSON object with `version: 1`, `title`, and `panels`. Images and sounds are accepted only as base64 `data:` URLs; external links are rejected. Zoom is 0 to 100 and duration 0 to 60000 ms. Out-of-range values or unknown fields cause an error on open, and the open project stays unchanged.

## Development

Node.js 22.2 or later. The editor and the build have no dependencies; `npm ci` installs the MCP SDK and zod for the server and its tests.

```sh
npm ci
npm run build       # writes dist/Panvo-v0.3.0.html
npm test            # project model and MCP server tests
npm run test:e2e    # drives the built file in headless Chromium
```

The end-to-end test runs `chromium` from PATH with a separate profile and no network (set `CHROMIUM=/path/to/chrome` to use another). It picks a generated image and sound, saves and reopens the project, reads the reader copy in a separate tab, opens a project written by the MCP server, and checks for overflow at 360 px. `CRM_SHOTS=/folder` keeps screenshots; `CRM_IMAGE` and `CRM_AUDIO` try other inputs.

For live editing, run `python3 -m http.server 8000 --bind 127.0.0.1` in the repository root and open `http://127.0.0.1:8000/editor/`.

| Path | Contents |
|---|---|
| `player/` | The player that opens panels one by one |
| `editor/` | Editor, project model, reader, and reader copy generator; `editor/samples/` holds the sample images |
| `mcp/server.mjs` | Local stdio MCP server, sharing the project model in `editor/project.mjs` |
| `tools/build.mjs` | Bundles everything into one offline HTML file |
| `tests/` | Unit and end-to-end tests |

## License

Panvo is licensed under the [zlib/libpng License with Acknowledgement](LICENSE) (SPDX: `zlib-acknowledgement`), Copyright (c) 2026 emincan2000 (Panvo). You may use it for any purpose, including commercial use, and change and redistribute it, under these conditions:

- If you use Panvo in a product, the product documentation (for example its credits or about page) must include: `Portions Copyright (c) 2026 emincan2000 (Panvo)`.
- Do not claim that you wrote the original software. Changed versions must be clearly marked as changed.
- Keep the license notice in every source distribution.

This happens on its own. The downloadable editor carries the full license text and shows the acknowledgment at the bottom of the page. Every reader copy contains Panvo's player code, so it also carries the license text and shows the acknowledgment under the comic. Projects built over MCP get the same notice when their reader copy is made in the editor. Leave these in place when you share the file.

The license covers the Panvo engine in this repository: the player, editor, reader, reader copy generator, MCP server, build tool, and tests. The comics you make with Panvo (your images, text, and sounds) belong to you; Panvo claims no rights to them. Third-party dependencies, such as the MCP SDK and zod installed by `npm ci`, keep their own licenses.

The sample project's three images in `editor/samples/` (also shown in `docs/panvo-demo.gif` and `docs/panvo.webp`) come from emincan2000's game Filth. They may be copied, changed, and distributed together with Panvo as its sample project under the license above. This does not license the Filth game itself or any of its other images, sounds, text, or name.
