use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconEvent},
    AppHandle, Manager, WindowEvent,
};
use tauri_plugin_window_state::{AppHandleExt, StateFlags};

mod commands;
mod oauth;

/// Persisted on exit / hide; excludes `VISIBLE` so tray startup stays `visible: false`.
const WINDOW_STATE_PERSIST_FLAGS: StateFlags = StateFlags::SIZE
    .union(StateFlags::POSITION)
    .union(StateFlags::MAXIMIZED)
    .union(StateFlags::DECORATIONS)
    .union(StateFlags::FULLSCREEN);

/// Defer show until after the AppIndicator menu closes (next GTK main-loop tick).
#[cfg(target_os = "linux")]
fn schedule_show_main_window(app: &AppHandle) {
    let app = app.clone();
    glib::idle_add_local_once(move || show_main_window(&app));
}

/// Defer X11 activation so the Gdk window is mapped before _NET_ACTIVE_WINDOW is sent.
#[cfg(target_os = "linux")]
fn schedule_x11_activate(window: &tauri::WebviewWindow) {
    let window = window.clone();
    glib::idle_add_local_once(move || {
        let _ = window.with_webview(|webview| {
            use gtk::prelude::*;
            if let Some(toplevel) = webview.inner().toplevel() {
                if let Some(gdk_win) = toplevel.window() {
                    x11_activate::net_active_window(&gdk_win);
                }
            }
        });
    });
}

fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_minimized().unwrap_or(false) {
            let _ = window.unminimize();
        }
        let _ = window.show();

        #[cfg(target_os = "linux")]
        {
            let _ = window.with_webview(|webview| {
                use gtk::prelude::*;
                if let Some(toplevel) = webview.inner().toplevel() {
                    if let Ok(gtk_window) = toplevel.downcast::<gtk::Window>() {
                        gtk_window.present();
                    }
                }
            });
            schedule_x11_activate(&window);
        }

        #[cfg(not(target_os = "linux"))]
        {
            // Best-effort bring-to-front on macOS / Windows:
            let _ = window.set_focus();
            let _ = window.set_always_on_top(true);
            let _ = window.set_focus();
            let _ = window.set_always_on_top(false);
            let _ = window.set_focus();
        }
    }
}

/// Direct X11 _NET_ACTIVE_WINDOW with source=2 (pager) so KWin raises the
/// window regardless of focus-stealing-prevention settings.
/// Falls back silently on Wayland (xdisplay will be null).
#[cfg(target_os = "linux")]
mod x11_activate {
    use std::os::raw::{c_int, c_long, c_ulong, c_void};

    const CLIENT_MESSAGE: c_int = 33;
    const SUBSTRUCTURE_REDIRECT_MASK: c_long = 1 << 20;
    const SUBSTRUCTURE_NOTIFY_MASK: c_long = 1 << 19;

    #[repr(C)]
    struct XClientMessageEvent {
        type_: c_int,
        serial: c_ulong,
        send_event: c_int,
        display: *mut c_void,
        window: c_ulong,
        message_type: c_ulong,
        format: c_int,
        data: [c_long; 5],
    }

    // XEvent is a union; 24 longs = 192 bytes on 64-bit.
    #[repr(C)]
    union XEvent {
        type_: c_int,
        xclient: std::mem::ManuallyDrop<XClientMessageEvent>,
        _pad: [c_long; 24],
    }

    #[link(name = "X11")]
    extern "C" {
        fn XDefaultRootWindow(display: *mut c_void) -> c_ulong;
        fn XInternAtom(
            display: *mut c_void,
            name: *const i8,
            only_if_exists: c_int,
        ) -> c_ulong;
        fn XSendEvent(
            display: *mut c_void,
            window: c_ulong,
            propagate: c_int,
            event_mask: c_long,
            event: *mut XEvent,
        ) -> c_int;
        fn XFlush(display: *mut c_void) -> c_int;
    }

    extern "C" {
        fn gdk_x11_display_get_xdisplay(display: *mut c_void) -> *mut c_void;
        fn gdk_x11_window_get_xid(window: *mut c_void) -> c_ulong;
    }

    pub fn net_active_window(gdk_window: &gdk::Window) {
        use glib::ObjectType;

        unsafe {
            let gdk_display = match gdk::Display::default() {
                Some(d) => d,
                None => return,
            };

            let x_display =
                gdk_x11_display_get_xdisplay(gdk_display.as_ptr() as *mut c_void);
            if x_display.is_null() {
                return; // Wayland — no X11 display
            }

            let xid = gdk_x11_window_get_xid(gdk_window.as_ptr() as *mut c_void);
            if xid == 0 {
                return;
            }

            let root = XDefaultRootWindow(x_display);
            let atom = XInternAtom(
                x_display,
                b"_NET_ACTIVE_WINDOW\0".as_ptr() as *const i8,
                0,
            );

            let mut event: XEvent = std::mem::zeroed();
            event.xclient = std::mem::ManuallyDrop::new(XClientMessageEvent {
                type_: CLIENT_MESSAGE,
                serial: 0,
                send_event: 1,
                display: x_display,
                window: xid,
                message_type: atom,
                format: 32,
                data: [2, 0, 0, 0, 0], // source=2 (pager), timestamp=0, requestor=0
            });

            XSendEvent(
                x_display,
                root,
                0,
                SUBSTRUCTURE_REDIRECT_MASK | SUBSTRUCTURE_NOTIFY_MASK,
                &mut event,
            );
            XFlush(x_display);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(WINDOW_STATE_PERSIST_FLAGS)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            commands::open_url,
            commands::open_ssh,
            commands::get_platform,
            oauth::oauth_start_listening,
            oauth::oauth_take_callback_result,
        ])
        .setup(|app| {
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let show = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
            let hide = MenuItem::with_id(app, "hide", "Hide", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &hide, &quit])?;

            let _tray = app
                .tray_by_id("main")
                .expect("tray 'main' not found");
            _tray.set_menu(Some(menu))?;
            _tray.on_menu_event(move |app, event| match event.id.as_ref() {
                "quit" => {
                    app.exit(0);
                }
                "show" => {
                    #[cfg(target_os = "linux")]
                    schedule_show_main_window(app);
                    #[cfg(not(target_os = "linux"))]
                    show_main_window(app);
                }
                "hide" => {
                    let _ = app.save_window_state(WINDOW_STATE_PERSIST_FLAGS);
                    if let Some(window) = app.get_webview_window("main") {
                        let _ = window.hide();
                    }
                }
                _ => {}
            });
            #[cfg(target_os = "linux")]
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.with_webview(|webview| {
                    use webkit2gtk::{SettingsExt, WebViewExt};
                    if let Some(settings) = webview.inner().settings() {
                        settings.set_enable_smooth_scrolling(false);
                    }
                });
            }

            let _ = _tray.set_show_menu_on_left_click(false);
            _tray.on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    let app_handle = tray.app_handle();
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let is_visible = window.is_visible().unwrap_or(false);
                        let is_minimized = window.is_minimized().unwrap_or(false);

                        // Minimized is considered a hidden state for tray toggle behavior.
                        if is_visible && !is_minimized {
                            let _ = app_handle.save_window_state(WINDOW_STATE_PERSIST_FLAGS);
                            let _ = window.hide();
                        } else {
                            show_main_window(&app_handle);
                        }
                    }
                }
            });

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window
                    .app_handle()
                    .save_window_state(WINDOW_STATE_PERSIST_FLAGS);
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running SiteCenter Desktop");
}
