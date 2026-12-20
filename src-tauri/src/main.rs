// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Workaround for a WebKitGTK issue (documented at
    // https://v2.tauri.app/develop/debug/linux-graphics/) where the DMABUF
    // renderer can produce a completely black webview on some GPU drivers.
    std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    shipping_label_cropper_lib::run()
}
