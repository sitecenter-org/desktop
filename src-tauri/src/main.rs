// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Before GTK/WebKit init: use traditional scrollbars instead of overlay (hover-to-show),
    // which otherwise flickers in scrollable regions (e.g. workspace tree on KDE/Kubuntu).
    #[cfg(target_os = "linux")]
    std::env::set_var("GTK_OVERLAY_SCROLLING", "0");
    sitecenter_desktop_lib::run()
}
