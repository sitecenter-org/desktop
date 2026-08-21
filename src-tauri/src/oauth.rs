use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Write};
use std::net::TcpListener;
use std::sync::{Mutex, OnceLock};
use std::thread;
use tauri::Emitter;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OauthCallbackPayload {
    pub code: Option<String>,
    pub error: Option<String>,
    pub error_description: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OauthStartResponse {
    pub redirect_uri: String,
}

fn result_cell() -> &'static Mutex<Option<OauthCallbackPayload>> {
    static CELL: OnceLock<Mutex<Option<OauthCallbackPayload>>> = OnceLock::new();
    CELL.get_or_init(|| Mutex::new(None))
}

/// Minimal query string parser (application/x-www-form-urlencoded style).
fn parse_query_string(query: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    for pair in query.split('&') {
        if pair.is_empty() {
            continue;
        }
        let mut it = pair.splitn(2, '=');
        let k = it.next().unwrap_or("");
        let v = it.next().unwrap_or("");
        out.insert(
            form_url_decode(k),
            form_url_decode(v),
        );
    }
    out
}

fn form_url_decode(s: &str) -> String {
    let mut out: Vec<u8> = Vec::new();
    let mut it = s.chars().peekable();
    while let Some(c) = it.next() {
        match c {
            '+' => out.push(b' '),
            '%' => {
                let a = it.next();
                let b = it.next();
                if let (Some(x), Some(y)) = (a, b) {
                    let hex: String = [x, y].iter().collect();
                    if let Ok(v) = u8::from_str_radix(&hex, 16) {
                        out.push(v);
                        continue;
                    }
                }
                out.push(b'%');
            }
            _ => {
                let mut buf = [0u8; 4];
                out.extend_from_slice(c.encode_utf8(&mut buf).as_bytes());
            }
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn read_http_request_path(stream: &mut std::net::TcpStream) -> Option<String> {
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    reader.read_line(&mut line).ok()?;
    let parts: Vec<&str> = line.split_whitespace().collect();
    if parts.len() < 2 {
        return None;
    }
    let path = parts[1].to_string();
    loop {
        let mut h = String::new();
        if reader.read_line(&mut h).ok()? == 0 {
            break;
        }
        if h.trim().is_empty() {
            break;
        }
    }
    Some(path)
}

fn send_html_response(mut stream: std::net::TcpStream, html: &str) {
    let response = format!(
        concat!(
            "HTTP/1.1 200 OK\r\n",
            "Content-Type: text/html; charset=utf-8\r\n",
            "Content-Length: {}\r\n",
            "Connection: close\r\n",
            "\r\n",
            "{}"
        ),
        html.len(),
        html
    );
    let _ = stream.write_all(response.as_bytes());
    let _ = stream.flush();
}

/// Binds an ephemeral loopback HTTP server and returns the exact redirect URI for Keycloak.
#[tauri::command]
pub fn oauth_start_listening(app: tauri::AppHandle, expected_state: String) -> Result<OauthStartResponse, String> {
    *result_cell()
        .lock()
        .map_err(|e| format!("oauth lock: {}", e))? = None;

    let listener = TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect_uri = format!("http://127.0.0.1:{}/callback", port);

    let cell: &'static Mutex<Option<OauthCallbackPayload>> = result_cell();
    let state_for_thread = expected_state;
    let app_handle = app.clone();

    thread::spawn(move || {
        let Ok((mut stream, _)) = listener.accept() else {
            return;
        };
        let Some(raw_path) = read_http_request_path(&mut stream) else {
            return;
        };
        let path_only = raw_path.split('?').next().unwrap_or(&raw_path);
        if !path_only.ends_with("/callback") && path_only != "/callback" {
            let html = "<!DOCTYPE html><html><body>Not Found</body></html>";
            send_html_response(stream, html);
            return;
        }

        let query = raw_path.find('?').map(|i| &raw_path[i + 1..]).unwrap_or("");
        let q = parse_query_string(query);

        let code_val = q.get("code").cloned();
        let error_val = q.get("error").cloned();
        let error_description_val = q.get("error_description").cloned();
        let state_val = q.get("state").cloned();

        let mut payload = OauthCallbackPayload {
            code: None,
            error: None,
            error_description: None,
        };

        if error_val.is_some() {
            payload.error = error_val;
            payload.error_description = error_description_val;
        } else if state_val.as_deref() != Some(state_for_thread.as_str()) {
            if state_val.is_none() {
                payload.error = Some("missing_state".into());
                payload.error_description = Some("No state parameter returned".into());
            } else {
                payload.error = Some("invalid_state".into());
                payload.error_description = Some("OAuth state mismatch".into());
            }
        } else {
            payload.code = code_val;
        }

        if let Ok(mut g) = cell.lock() {
            *g = Some(payload);
        }

        let _ = app_handle.emit("oauth-callback-received", json!({}));

        let html = concat!(
            "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Signed in</title></head>",
            "<body><p>Sign-in complete. You can close this tab and return to SiteCenter Desktop.</p></body></html>"
        );
        send_html_response(stream, html);
    });

    Ok(OauthStartResponse { redirect_uri })
}

#[tauri::command]
pub fn oauth_take_callback_result() -> Result<Option<OauthCallbackPayload>, String> {
    let mut g = result_cell().lock().map_err(|e| e.to_string())?;
    Ok(g.take())
}
