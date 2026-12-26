# Apex GP Original Teams desktop playtest

This optional source kit wraps the standalone **Apex GP - Original Teams.html** in a local Electron window. The browser game still runs on its own. There is no prebuilt executable, installer or store integration here.

## Start a development playtest

Use Windows or macOS with Node.js 24 LTS and npm. Open a terminal in this desktop folder. Run these commands once to install the pinned development tools and run the checks.

```sh
npm ci
npm test
```

Keep the standalone in the parent folder, either directly beside this desktop folder or inside a sibling folder named `Apex GP`. Then run the following.

```sh
npm run stage
npm start
```

To choose a different folder, supply the path to the same file explicitly.

```sh
npm run stage -- --file "../Apex GP - Original Teams.html"
npm start
```

If you have only game source, run `npm ci` and `npm run build` in the **game source folder** first. Return to this desktop folder and stage that build. Staging replaces only the local `app/game.html` copy. Run it again after updating the game. Use a trusted build. The edition marker catches mix-ups but cannot authenticate the file.

The first launch and packaging run can download the matching Electron runtime. The game itself runs locally. See the [Electron installation guide](https://www.electronjs.org/docs/latest/tutorial/installation).

## Create a portable folder

After staging and testing, run this on each target computer type.

```sh
npm run portable
```

The script uses the operating system and architecture of the running Node.js process. Targets are macOS and Windows, each with x64 or arm64 Node.js. It creates a fresh `dist/playtest-…` directory and prints the path. Open the resulting `.app` on macOS or the `.exe` inside the Windows folder. Keep the entire folder together, including licenses and resources. Only the runtime manifest, two shell scripts and the staged game enter the app archive. Packaging details are in the [Electron Packager documentation](https://electron.github.io/packager/main/interfaces/Options.html).

There is no publisher signing or notarization configured. Operating system policy may prevent an unsigned package from opening. Use the development playtest for local checks, and plan separate platform signing and distribution tests before release.

## Controls, privacy and saves

- **F** or the in-game fullscreen button toggles game fullscreen. **F11** toggles native fullscreen. macOS also supports **Control + Command + F**. **Esc** remains available to the game.
- Choose **Camera wheel**, select a tracking mode, then use its connect button. The desktop prompt defaults to keeping the camera off. Approve only to use steering. The OS may also ask. **K** turns steering capture off. Camera denial leaves the other controls available.
- Saves use a persistent local profile under `Apex GP Original Teams` in the user's Windows AppData roaming folder or macOS Application Support folder. Moving or replacing a playtest folder does not move the saves. Browser saves stay separate.
- The game runs at `apex://game/` in a sandboxed renderer with Node integration disabled. The shell restricts navigation to that page and its circuit fragments. It denies external windows, downloads, microphone and display capture. See Electron's [security guidance](https://www.electronjs.org/docs/latest/tutorial/security) and [permission handlers](https://www.electronjs.org/docs/latest/api/session#sessetpermissionrequesthandlerhandler).

## Check a native build

The included tests use a disposable sample page. They check edition selection, file inclusion, local URLs, permission filtering and packaging targets without opening your game. On each target system also check title-screen audio after interaction, WebGL rendering, controller input, a circuit change, fullscreen, camera denial and reconnect, a completed campaign event, and a full quit and relaunch to confirm the save resumes.
