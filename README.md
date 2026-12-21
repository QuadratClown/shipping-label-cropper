
# Shipping Label Cropper

Some companies distribute shipping labels that are embedded in bigger page sizes like A4 and need to be cropped to be able to print them in a label printer. The Shipping Label Cropper allows you to do just that.

It is based on the [DHL 4x6" Label Cropper](https://github.com/umbertoragone/DHL-4x6-label-cropper) to include custom formats, batch processing and vendors other than DHL. You can choose from predefined formats or define your own cropping format to crop arbitrary shipping labels to size. It allows batch cropping of multiple labels at once and printing directly from the browser.

There is also an desktop app for Linux, which adds additional printing features via CUPS. It handles printers, media formats and automatic rotation. It can also be used for dynamic media sizes such as paper rolls for an receipt printer.

## Features

- Executes fully local
- Upload and crop transport labels to size
- Custom cropping formats
- Supports Drag & Drop
- Supports multiple PDF files at once - all cropped labels will be merged into one file
- Supports multiple pages per PDF file
- Easy printing of cropped PDF files

For Linux desktop app:

- Native CUPS printing on Linux via `lp`
- Automatic label rotation when printing to a printer with a different media orientation
- Native-size labels without cropping in the desktop app

## Usage

To use the Shipping Label Cropper, follow these steps:

1. Go to the website [quadratclown.github.io/shipping-label-cropper](https://quadratclown.github.io/shipping-label-cropper).
2. Select your label size, or use **Manage formats…** to add, edit or delete your own custom formats.
3. Open your labels (it works locally in the browser, no data is actually uploaded anywhere)
4. Download or print the cropped labels

## Desktop app (Linux)

Browsers often mangle label printing. The desktop app therefore prints directly
through CUPS with a raw shell command per printer, bypassing the browser print
dialog entirely.

### Installing

Either grab a bundle from `src-tauri/target/release/bundle/` after building
(see below) — `.deb`, `.rpm`, `.AppImage` and pacman packages are produced —
or run `npm run tauri:build` yourself.

### Configuring printers

Click **Manage printers…** next to the printer selector to open the printer
manager, then **Add Printer** to create one (the pencil icon edits an existing
printer, and the pencil next to the printer selector edits the currently
selected one). Each printer is configured with:

- **Printer Name** – shown in the printer dropdown
- **Print Command** – a raw shell command (run via `sh -c`) in which `$FILE`
  is replaced with the path of the cropped PDF to print, e.g.:

  ```sh
  lp -d BP730_ZPL "$FILE"
  ```

  Use **Detect Printers** to list the CUPS printers known to `lpstat` and
  insert a name into the command.
- **Label Orientation** – portrait or landscape. The app physically rotates the
  page content and dimensions when needed, so no CUPS `orientation-requested`
  option is required.
- **Custom Media Size** – optional width and length in millimetres. **PageSize**
  is the default; enable **Compatibility → Use media instead of PageSize** for
  printers that require `media`. Both options use CUPS points (1 point = 1/72
  inch), with no DPI scaling. The dialog calculates and displays the corresponding
  points. Use fixed values for both dimensions, or choose **Dynamic** length for a
  continuous roll. Dynamic length preserves the printed PDF's aspect ratio relative
  to the fixed media width. The app adds `-o PageSize=Custom.WIDTHxLENGTH` or
  `-o media=Custom.WIDTHxLENGTH` in points, according to the compatibility setting.

Set **Copies of each label** before printing to include multiple copies in the
print job. In the desktop app, choose **Native size (no cropping)** to use each
source PDF page's original size instead of a crop preset.

Printer profiles are stored in a plain JSON file shared between the dev and
release builds: `~/.local/share/de.quadratclown.shippinglabelcropper/printers.json`.

### Presets (desktop app only)

Use **Manage presets…** to combine a label format and printer in a reusable
preset. Presets can be applied manually from the preset selector. An optional
file name pattern auto-applies a preset when a matching PDF is opened:

**Save as preset** opens a dialog prefilled with the current format and printer,
the default name `<Label Format> -> <Printer>`, and the first opened file name as
the matcher when files are present.

- Patterns are case-insensitive globs matched against the complete file name,
  including `.pdf`.
- `*` matches any number of characters and `?` matches one character. For
  example, `DHL-*.pdf` matches `DHL-123.pdf`.
- Leave the pattern blank for a manual-only preset.
- If several different presets match a batch, no preset is auto-applied and the
  app asks you to choose instead of guessing.

Presets are stored in `presets.json` in the desktop app's configuration
directory. The web app does not show preset controls or auto-apply them.

### Testing

```sh
npm install
npm test
```

### Building from source

Prerequisites: Node.js, the Rust toolchain and the usual Tauri Linux
dependencies (`libwebkit2gtk-4.1`, `gtk3`).

```sh
npm install
npm run tauri:dev     # development with hot reload
npm run tauri:build   # release bundles in src-tauri/target/release/bundle/
```
