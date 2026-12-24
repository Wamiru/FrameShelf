# FrameShelf

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo.svg">
  <img src="assets/logo-light.svg" alt="FrameShelf" width="360">
</picture>

FrameShelf is an independent, local-first video library. The Windows desktop edition is a native WPF application with an integrated video player. It runs in its own window without a browser, local web server, Node.js, or Stremio. Add local files or HTTPS video URLs you have permission to watch.

The repository also contains the earlier web, Linux browser-launcher, and Android WebView editions. Those editions remain available for development and are not native applications.

## Windows desktop

Build on 64-bit Windows with the .NET Framework 4.x compiler and WPF installed.

~~~powershell
powershell -ExecutionPolicy Bypass -File tools/build-native-windows.ps1
~~~

Run `dist/frameshelf-windows-amd64.exe`. The executable includes the original shorts and the FrameShelf icon. It uses Windows media codecs and stores library data under `%LOCALAPPDATA%\FrameShelf\Native`. A second launch focuses the existing desktop window.

Use **Discover** to browse the included titles, select a source or episode, and save titles to your shelf. **Add video** accepts local files and HTTPS URLs. **Settings** connects trusted catalogs and imports or exports library backups. The native library is separate from browser storage. Export a browser backup and import it in Settings to migrate supported titles and progress. Browser-only local files must be added again.

Playback depends on the source and codecs installed in Windows. Video files remain at their selected locations. Keep backups private because they can contain file paths and video URLs.

## Brand assets

The stacked frames and play symbol use mint `#9cf3d0`, blue `#66a9ff`, and charcoal `#10141c`. The logo files include a light-background version. Transparent SVG and PNG logos, a standalone mark, PNG icons, a Windows ICO, and a macOS ICNS are in `assets/`.

The web app uses the logo, favicon, Apple touch icon, and PWA icons. Android uses a legacy vector icon, an adaptive icon on Android 8+, and a TV banner. The native Windows build embeds `assets/frameshelf.ico`. Linux browser-launcher integration is available through `sh tools/install-linux.sh` after building, with `~/.local/bin` on the desktop session PATH. The ICNS is ready for a macOS app bundle.

Edit `tools/make-brand-icons.mjs` and run `npm run brand` to regenerate the artwork. After changing the ICO, run `powershell -ExecutionPolicy Bypass -File tools/build-windows-icon.ps1` to regenerate the Windows resource. This step requires Go and downloads the pinned `rsrc` tool. Normal builds use the checked-in resource.

## Run locally

Install Node.js 22 or newer, then run `npm start` from this folder. Open `http://127.0.0.1:4173`. Running the app needs no package installation. Set `PORT` to change the local port.

## Use

Open **Discover** to browse the bundled original shorts, the official [Sintel trailer](https://durian.blender.org/about/) from the Blender Foundation, and any catalogs you connect. The trailer streams from Blender's server and is credited under CC BY 3.0. Filter films and series, open a title for its sources or episodes, and save it to your shelf. Search covers connected catalogs and your library. Viewing progress stays in the current browser.

### Trusted discovery providers

In **Settings → Add provider**, enter the HTTPS URL of a FrameShelf catalog you trust. The server must allow cross-origin requests (CORS) from the app. FrameShelf fetches the catalog directly without credentials and rejects redirects. Providers and video hosts can see requests from your device. Connect only catalogs and videos you have permission to use. Provider URLs are included in library backups, so keep secrets out of them.

A catalog is a JSON document with this structure. Replace the example URLs with authorized direct video URLs. Series use an `episodes` array, with each episode containing a `title` and `sources` array.

```json
{
  "version": 1,
  "name": "My film catalog",
  "items": [
    {
      "id": "film-1",
      "title": "Example film",
      "type": "movie",
      "year": "2026",
      "description": "An original film.",
      "poster": "https://example.com/poster.png",
      "sources": [{ "url": "https://example.com/film.mp4", "quality": 720 }]
    }
  ]
}
```

Catalogs support up to 250 titles. Title IDs must remain stable within a catalog. Video playback depends on browser codec support and the host's permissions. Saved titles retain a snapshot of their sources. FrameShelf has no built-in subscription access or DRM playback.

- Three included original animated shorts demonstrate playback without an external service.
- Add films using a local video file or direct HTTP or HTTPS video URLs. Multiple film sources can include a quality number before `|`, such as `1080 | https://example.com/video.mp4`. Play chooses the highest listed quality. Details lets you select a source.
- Add series with one `Episode title | URL` per line. Playback position is saved locally per episode or film.
- Search, edit or remove titles, save titles to the shelf, and export or restore JSON backups from Settings. Removal and import ask for confirmation. Local video files are stored in the browser's IndexedDB and are not included in JSON backups. Local file references only work on the original device and browser profile.
- Browser codec support and the remote host determine which videos play. Authentication, torrent streaming, automatic metadata discovery, transcoding, and account sync are outside this version.

## Install and publish

Serve the contents of this folder from any HTTPS static host, including GitHub Pages. The relative paths support a repository subdirectory. On a supported browser, use its Install app or Add to Home Screen command. The service worker caches the app and included short for offline use after the first successful load. Remote videos require a connection and their host must permit playback. Localhost also supports installation during development.

For GitHub Pages, create a repository containing the contents of `FrameShelf` at its root, then enable Pages for the branch and root directory. Review the files before publishing. No credentials, account details, or signing keys belong in the repository. Browser storage is specific to the site origin and browser profile, so export a backup before moving hosts.

The **Build installers** GitHub Actions workflow can be run manually to produce downloadable desktop binaries and a debug Android APK. It uploads only those artifacts. Use a private release signing key for any public Android release. Backups can contain private video URLs, so keep them private.

To make a source ZIP for a new repository, run `powershell -ExecutionPolicy Bypass -File tools/package-source.ps1`. It includes an explicit list of source files and excludes build outputs and signing keys.

### Android APK

The Android wrapper bundles the app and works without a separately installed streaming service. It supports Android 7 and newer with an up-to-date Android System WebView. It uses Internet permission for user-provided HTTPS videos and the system file picker for local videos. Android blocks cleartext HTTP video URLs. No account or broad storage permission is requested.

On Windows, install JDK 17 and Android SDK platform 30 and build-tools. Run `powershell -ExecutionPolicy Bypass -File android/build.ps1 -SdkRoot <sdk-path>` from this folder. The script creates a debug-signed APK under `dist/` and keeps its debug key there. The ignored debug key is for local testing only. For a public release, use your own release signing key and an appropriate release signing process. Keep that key outside the repository. Android TV and phone installation and playback still need device testing.

### Legacy Linux browser launcher

The Linux launcher embeds the web app and original short. It starts a loopback-only server and opens the default browser. Keep its terminal window open while using it. The default address is `http://127.0.0.1:4174/`. Use `-port 4175` to change the port or `-no-open` to skip opening the browser. A different port has a separate browser library.

Launching FrameShelf again opens the existing instance in your browser. If another program owns the selected port, FrameShelf reports the conflict. On Windows the Start menu shortcut can launch the desktop executable directly.

Install Go 1.22 or newer to build the legacy launcher. On Windows run `powershell -ExecutionPolicy Bypass -File tools/build-desktop.ps1` to build the native Windows app and the Linux browser launcher under `dist/`. Run `go test ./...` to verify the embedded server. Linux users may need to mark the binary executable after downloading it.

## Verification

Run `npm test`, `npm run check`, and `go test ./...`. Install development dependencies with `npm install` and run `npm run lint`. The native Windows build runs an embedded self-test. Test installation and playback on each target platform before release. The included Android build is debug-signed.

## Project boundaries

The implementation and artwork in this folder are original. The existing Stremio Lite fork remains a separate project with its own license and attribution. The name FrameShelf is a working project name; check availability before public distribution.
