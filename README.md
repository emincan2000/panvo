# Panvo

Create interactive comics from images, captions, and sound. Edit offline, share a single HTML file, or build projects with an AI assistant over MCP.

Görsel, metin ve sesle etkileşimli çizgi romanlar oluştur. Çevrimdışı düzenle, tek bir HTML dosyası paylaş veya MCP üzerinden bir yapay zekâ asistanıyla proje hazırla. [Türkçe kullanım ve kurulum: README.tr.md](README.tr.md)

Panvo runs in the browser. It needs no installation, account, or internet connection. You add images, text, and sound to panels; the panels are laid out on pages and played back one by one with zoom and speech bubbles. The editor interface is in Turkish.

![The Panvo editor with the sample project](docs/panvo.webp)

## Download and use

Download `Panvo-v0.2.1.html` from the [Releases](https://github.com/emincan2000/panvo/releases) page. The file works on its own and needs nothing next to it. Open it with a double click on a computer, or from the file manager in a browser on a phone. Current Chrome, Edge, Firefox, and Safari are supported targets.

The editor opens with a three-panel sample project called Masa Kurulmadan. Its images are embedded in the file and none of its panels has sound. Use Yeni (New) to start an empty project.

- Kare ekle (Add panel) opens a new panel. Each panel takes 1 to 3 columns and 1 to 2 rows of a 3 by 2 grid. When a page is full, the panel moves to a new page.
- Görsel seç (Choose image) adds a PNG, JPEG, WebP, GIF, AVIF, or BMP. You can also drag a file onto a panel on the page.
- Pick a text type (narration, speech, thought, or sound effect) and write the panel text.
- Ses seç (Choose sound) adds your own recording: MP3, WAV, OGG, AAC, M4A, WebM, or FLAC. A panel with sound stays on screen until the sound ends.
- The zoom and animation duration sliders set how the panel opens.
- Önizle (Preview) plays the page as a reader will see it. Tap, Enter, Space, or the right arrow goes to the next panel; Esc stops.
- Projeyi kaydet (Save project) downloads the editable project as a `.cizgiroman.json` file; Aç (Open) loads it again. Images and sounds are embedded in the file.
- Okuyucuya gönder (Send to reader) downloads a standalone HTML reading copy. It can be read and shared without the editor.

No file is sent to a server; everything stays in your browser. The project file format and the `.cizgiroman.json` extension are unchanged from earlier versions, so older projects open as before.

## Build projects with an AI assistant (MCP)

`mcp/server.mjs` in this repository is a local server that lets an MCP client (such as Claude Desktop, Claude Code, or Cursor) create and edit Panvo projects. It is not part of the downloadable HTML file and is installed separately with Node.js. The HTML editor does not depend on it and works without it. The server talks to the client over stdio and makes no network connections. It only reads `.cizgiroman.json` files and the images and sounds inside the work folder you choose. The file it writes is the same file the editor's Save project button writes, so you open it in the editor with Open.

Setup is done once and needs Node.js 22.2 or later. Clone the repository (or download and extract the source archive from the Releases page) and install the dependencies:

```sh
git clone https://github.com/emincan2000/panvo.git
cd panvo
npm ci
```

Then create a work folder for your comics and put your images and sounds in it or in its subfolders, for example:

```
comics/
  media/door.png
  media/creak.wav
```

Add the entry below to your client's MCP configuration file. All paths must be absolute. `command` is Node itself; `which node` on Linux and macOS or `where node` on Windows prints its path. The first argument is `mcp/server.mjs` in the repository, the second is the work folder.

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

On Windows, backslashes are doubled: `"command": "C:\\Program Files\\nodejs\\node.exe"`, `"args": ["C:\\Users\\you\\panvo\\mcp\\server.mjs", "C:\\Users\\you\\comics"]`. With Claude Code, the same entry is added with:

```sh
claude mcp add panvo -- /usr/local/bin/node /home/you/panvo/mcp/server.mjs /home/you/comics
```

After restarting the client, these tools are available:

- `create_project`: creates a new project, optionally with its first panels. It never overwrites an existing file.
- `get_project`: summarizes the title, page layout, and panels. For images and sounds only the name, type, and size are returned, not the file contents.
- `add_panel`: adds a panel at a given position or at the end.
- `update_panel`: changes only the given fields of a panel. An empty string for `image` or `audio` removes that media.
- `remove_panel`: deletes a panel; the last panel cannot be deleted.

Panel fields match the editor: `text`, `kind` (`cap` narration, `say` speech, `think` thought, `fx` effect), `width` 1 to 3, `height` 1 to 2, `zoom` 0 to 100, `duration` 0 to 60000 ms. `image` and `audio` are file paths relative to the work folder. Images may be PNG, JPEG, WebP, GIF, AVIF, or BMP and sounds MP3, WAV, OGG, AAC, M4A, WebM, or FLAC; the content must match the extension and a single file may not exceed 32 MB.

You could ask the client, for example:

> With panvo, create a project named night-door.cizgiroman.json titled "Night Door". The first panel uses media/door.png, is two columns wide, and says "The door creaked." The second panel is speech: "Who's there?", with the sound media/creak.wav. Then read the project back and describe the page layout.

When it is done, open the Panvo editor and choose `night-door.cizgiroman.json` from the work folder with Open. To continue with the server after editing in the editor, put the file downloaded with Save project in place of the one in the work folder.

Safety and file rules:

- All paths are relative to the work folder. Absolute paths, `..`, and symbolic links leading outside the folder are rejected. A project file must end in `.cizgiroman.json` and must not be a symbolic link; the folder of a new project must already exist.
- Every write goes to a temporary file first, is flushed to disk, and is moved into place in one step, so a half-written project file never appears. An invalid request leaves the file unchanged.
- Several MCP clients or server processes may edit the same project at once. Each write, from read to write, happens under a hidden `.<name>.cizgiroman.json.lock` file next to the project, so servers on the same machine do not erase each other's changes. Every call that returns successfully has been written to disk; if the lock is not released within 10 seconds, the call fails with a "try again" error and the file is unchanged. The server removes a lock left by a process that is no longer running; it does not touch a lock held by a running process or another machine. The error message names the lock file that can be deleted by hand.
- The editor and manual file copies do not know about the lock. So right before writing, the server checks whether the file has changed since it was read; if it has, it does not write and returns an error. An outside change made in the short moment between this check and the write can still be overwritten.
- A new project file appears only with its complete content and never replaces an existing file. If the server stops while writing, no empty or partial project is left behind.
- The server offers no tools to delete files, list folders, or read arbitrary files.

Version 1 projects saved earlier can be read and edited directly; untouched panels and media stay exactly as they were.

## Development

Node.js 22.2 or later is required. The editor and the build use no dependencies; run `npm ci` once for the MCP server and its tests.

```sh
npm ci              # MCP SDK and zod at the versions in package-lock.json
npm run build       # writes dist/Panvo-v0.2.1.html
npm test            # project model and MCP server tests
npm run test:e2e    # end-to-end test against the built file
```

The MCP test starts the server as a separate process with the official MCP client and talks to it over stdio. It covers creating and editing projects with media, concurrent calls, two server processes writing the same project at once, stale and live locks, attempts to escape the work folder, invalid requests, and old version 1 files. The end-to-end test also opens a project written by the server in the editor with Open and checks that it is saved back unchanged.

The end-to-end test runs `chromium` from PATH with a separate profile and no network. It first checks that the three embedded sample images decode and that no panel has sound. Set `CHROMIUM=/path/to/chrome` to use another browser. The test generates its own PNG and WAV files, picks them in the editor, saves and reopens the project, reads the reading copy in a separate tab, and looks for overflow at 360 pixels wide. Set `CRM_SHOTS=/folder` to keep screenshots, and `CRM_IMAGE` and `CRM_AUDIO` to try other inputs.

Files:

- `player/`: the player that opens panels one by one inside an HTML element.
- `editor/`: the editor, project model, reader, and reading copy generator. `editor/samples/` holds the sample project images, embedded into the file at build time.
- `mcp/server.mjs`: the local stdio server for MCP clients; it shares the project model in `editor/project.mjs`.
- `tools/build.mjs`: bundles the sources into one offline HTML file.
- `tests/`: unit and end-to-end tests.

While developing, run `python3 -m http.server 8000 --bind 127.0.0.1` in the repository root and open `http://127.0.0.1:8000/editor/`.

### Using the player on another page

Copy `player/player.js` and `player/player.css` together. Give the container a height and `position: relative`.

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

The grid has three columns and two rows. `area` is a standard CSS Grid placement. Panels may take `image`, `pos`, `size`, `overlay`, or `bg` for a layered CSS background. Bubbles use `text`, `kind` (`say`, `think`, `cap`, `fx`), `x` and `y` in percent, and an optional `tail` (`l`, `r`). Text is inserted as plain text.

The page advances on its own. Esc or the given `signal` skips the page. The promise resolves to `completed` or `skipped` when the page closes. The optional third parameter may contain `speak(bubble, signal)`, which returns `true` when speech has finished or `false` when there is no sound, plus `stopVoice()`, `onPanel(panel)`, `onExit(result)`, and `timings` in milliseconds. Default timings are at the top of `player.js`.

### Project file

A project is a JSON object with `version: 1`, `title`, and `panels`. Images and sounds are accepted only as base64 `data:` URLs; external links are rejected. Zoom may be 0 to 100 and duration 0 to 60000 ms. Out-of-range values or unknown fields cause an error when the file is opened, and the open project stays unchanged.

## License

Panvo is licensed under the [zlib/libpng License with Acknowledgement](LICENSE) (SPDX: `zlib-acknowledgement`), Copyright (c) 2026 emincan2000 (Panvo). Anyone may use it for any purpose, including commercial use, and may change and redistribute it, under these conditions:

- If you use Panvo in a product, the product documentation (for example its credits or about page) must include this acknowledgment: `Portions Copyright (c) 2026 emincan2000 (Panvo)`.
- Do not claim that you wrote the original software. Changed versions must be clearly marked as changed.
- Keep the license notice in every source distribution.

This happens on its own. The downloadable editor carries the full license text inside the file and shows the acknowledgment at the bottom of the page. Every reading copy made with Okuyucuya gönder (Send to reader) contains Panvo's player code, so it also carries the full license text and shows the acknowledgment under the comic. Projects built over MCP are the same `.cizgiroman.json` files; their reading copy is made in the editor and gets the same notice. Leave these in place when you share the file.

What the license covers: the Panvo engine in this repository, which is the player, editor, reader, reading copy generator, MCP server, build tool, and tests. The comics you make with Panvo (your images, text, and sounds) belong to you; Panvo claims no rights to them. Third-party dependencies, such as the MCP SDK and zod installed by `npm ci`, keep their own licenses.

The sample project's three images in `editor/samples/` (also shown in `docs/panvo.webp`) come from emincan2000's game Filth. They may be copied, changed, and distributed together with Panvo as its sample project under the license above. This does not license the Filth game itself or any of its other images, sounds, text, or name.
