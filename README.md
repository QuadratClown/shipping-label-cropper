
# Shipping Label Cropper

Some companies distribute shipping labels that are embedded in bigger page sizes like A4 and need to be cropped to be able to print them in a label printer. The Shipping Label Cropper allows you to do just that.

It is based on the [DHL 4x6" Label Cropper](https://github.com/umbertoragone/DHL-4x6-label-cropper) to include custom formats, batch processing and vendors other than DHL. You can choose from predefined formats or define your own cropping format to crop arbitrary shipping labels to size. It allows batch cropping of multiple labels at once and printing directly from the browser.

## Features

- Executes fully local in browser
- Upload and crop transport labels to size
  - choose from predefined formats for DHL A4 4"x6" or 103mm x 199mm labels
  - define custom formats which are stored locally in your browser
- Supports Drag & Drop
- Supports multiple PDF files at once - all cropped labels will be merged into one file
- Supports multiple pages per PDF file
- Easy printing of cropped PDF files, including multiple copies of each label
- Automatic label rotation when printing to a printer with a different orientation
- Native-size labels without cropping in the desktop app
- Native CUPS printing on Linux via `lp` in the desktop app (bypasses browser printing)

## Usage

To use the Shipping Label Cropper, follow these steps:

1. Go to the website [quadratclown.github.io/shipping-label-cropper](https://quadratclown.github.io/shipping-label-cropper).
2. Select your label size or create your own.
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

Click **Manage printers…** next to the Print button and add a printer:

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

### Testing

Use Node.js through `nvm`, then run the Vitest unit suite:

```sh
nvm install --lts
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
