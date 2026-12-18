# Orca team build: installation guide

This branch is Orca's `main` plus two changes that are not in the official app yet:

1. **Find in Files overlay.** `Cmd+Shift+F` opens a centred search overlay with a live, editable preview of each match, like the Find in Files popup in JetBrains IDEs.
2. **Ruby navigation with syntax plugins.** `Cmd+click` on a class, module, method or constant jumps to its definition even when a syntax plugin such as Rails Syntax is installed. In the official app the plugin switches this off.

It is a development build that you run from source. It is not an official Orca release, and it has only been tried on Apple silicon Macs.

## It runs next to your normal Orca

The team build keeps its data in its own profile folder, `~/Library/Application Support/orca-dev`. Your installed Orca, its settings and its projects are not touched, and both apps can be open at once.

Avoid running agents on the same workspace from both apps at the same time. They would both be working in the same folder on disk.

## What you need

- macOS with the Xcode command line tools: `xcode-select --install`
- [Homebrew](https://brew.sh)
- Git, and access to this repository
- [fnm](https://github.com/Schniz/fnm) to provide Node 24: `brew install fnm`

You do not need to install pnpm. The commands below fetch the right version through `npx`.

## Install

```bash
# 1. Get the code (pick any folder you like).
#    --depth 1 matters: the full history is over 5 GB, this is about 600 MB.
git clone --depth 1 --branch team-build https://github.com/SamFriggs111/orca.git ~/orca-team-build
cd ~/orca-team-build

# 2. Install Node 24
fnm install 24

# 3. Install dependencies (about a minute the first time)
fnm exec --using=24 npx --yes pnpm@12.18.0 install
```

## Run

```bash
cd ~/orca-team-build
fnm exec --using=24 npx --yes pnpm@12.18.0 dev
```

The first start takes about half a minute while it builds. Leave the terminal open while you use the app. To quit, close the window or press `Ctrl+C` in the terminal.

On the first start the profile is empty, so Orca shows its onboarding and you add your projects again. See "Bring your settings across" below if you would rather start from your existing setup.

## Optional: a double-clickable app

```bash
cd ~/orca-team-build
./team-build/install-launcher.sh
```

This creates **Orca Personal** in `/Applications`. Double-click it to start the team build without a terminal. Its output goes to `~/Library/Logs/orca-personal.log`, which is the place to look if nothing appears.

The launcher points at the folder you cloned into. If you move that folder, run the script again.

## Optional: bring your settings across

This copies your settings, projects, workspaces and SSH targets from the installed Orca into the team build. It only reads the installed app's profile. It is a one-off copy, so later changes in one app do not appear in the other.

It only works while the team build has no profile yet. Do it **before the first start**. If you have already started the team build, quit it and rename `~/Library/Application Support/orca-dev` out of the way first.

```bash
cd ~/orca-team-build

fnm exec --using=24 node config/scripts/development/profile-seeding/dev-profile-seed.mjs \
  --from="$HOME/Library/Application Support/orca" \
  --to="$HOME/Library/Application Support/orca-dev"

# Plugins are not part of that copy. This brings them across too.
cp -R "$HOME/Library/Application Support/orca/plugins" \
      "$HOME/Library/Application Support/orca-dev/plugins"
```

Open terminals, tabs and automations are not copied. You may need to sign in to your Orca account again.

## Using the two changes

### Find in Files

- `Cmd+Shift+F` opens the overlay. Selected text in an editor or terminal becomes the query. A folder selected in the file explorer becomes the file mask.
- Type to search. Files whose name fuzzily matches come first, so `seltak` finds `app/models/selling/task.rb`, with the matched letters highlighted. Lines that contain the text follow.
- The buttons in the search field switch match case, whole word and regular expression for the text search. The file mask accepts patterns such as `*.rb` or `app/**`.
- `Up` and `Down` move through the results. `Enter` opens the selected match in an editor tab. `Esc` closes.
- The preview under the results is a real editor. Click into it to edit. Edits are saved automatically, and immediately when you move to another result or close the overlay. Click a result to give the arrow keys back to the list.
- `Cmd+Enter` sends the search to the sidebar search.
- Drag any edge or corner to resize the overlay. Double-click an edge to reset it.
- To go back to the sidebar search on `Cmd+Shift+F`, turn off **Settings > General > Editor > Find in Files overlay**.

The preview will not let you edit a file that has unsaved changes in an open tab, and it refuses to save over a file that changed on disk after the preview loaded it.

### Ruby navigation

`Cmd+click` a class, module, method or constant to jump to its definition. This is Orca's built-in, name-based navigation. It is not Ruby LSP: there is no autocomplete, no diagnostics and no jumping into gems, and a common method name can offer more than one target.

## Updating

```bash
cd ~/orca-team-build
git fetch --depth 1 origin team-build
git reset --hard origin/team-build
fnm exec --using=24 npx --yes pnpm@12.18.0 install
```

Then quit and restart the app. There are no automatic updates.

`git reset --hard` discards any changes you made inside the folder. It is used here because the branch is occasionally rebuilt on top of Orca's latest `main`, which a plain `git pull` cannot follow.

## Removing it

1. Quit the team build.
2. Delete the folder you cloned into.
3. Delete `/Applications/Orca Personal.app` if you created the launcher.
4. Delete `~/Library/Application Support/orca-dev` to remove its profile.

Your installed Orca is unaffected.

## Known limits

- Tested on Apple silicon macOS only. Linux, Windows, SSH workspaces and plain folder workspaces have not been tried with these changes.
- File name matches are hidden while a file mask or regular expression is set, and on SSH workspaces they are limited to what the remote host's own file search returns.
- Find in Files shows at most 1,000 matches, and the results list does not refresh after you edit in the preview until you change the query.
- Edits made in the preview do not apply Orca's on-save options (format on save, final newline, line endings).
- New text in these features is in English only.
- For Ruby navigation, only jump to definition was exercised with a syntax plugin on. Find references, hover previews and the `#` symbol search use the same code but were not checked.

## Troubleshooting

- **`fnm: command not found`**: run `brew install fnm`, then open a new terminal.
- **Install fails while compiling**: make sure the Xcode command line tools are installed, then run the install command again.
- **The launcher does nothing**: read `~/Library/Logs/orca-personal.log`. If the app is already running, a second launch is handed to the running copy.
- **The window is blank or stale after `git pull`**: quit, run the install command again, and restart.
