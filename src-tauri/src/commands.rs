use std::process::Command;

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    open::that(&url).map_err(|e| format!("Failed to open URL: {}", e))
}

fn ssh_argv(user: &str, host: &str, port: u16) -> Vec<String> {
    let target = if user.is_empty() {
        host.to_string()
    } else {
        format!("{}@{}", user, host)
    };
    let mut args = vec!["ssh".to_string()];
    if port != 22 {
        args.push("-p".to_string());
        args.push(port.to_string());
    }
    args.push(target);
    args
}

#[cfg(target_os = "windows")]
fn windows_putty_argv(user: &str, host: &str, port: u16) -> Vec<String> {
    let mut args = vec!["-ssh".to_string()];
    if !user.is_empty() {
        args.push("-l".to_string());
        args.push(user.to_string());
    }
    if port != 22 {
        args.push("-P".to_string());
        args.push(port.to_string());
    }
    args.push(host.to_string());
    args
}

#[cfg(target_os = "linux")]
fn spawn_linux_ssh_terminal(ssh_args: &[String]) -> Result<(), String> {
    type TerminalSpawner = fn(&[String]) -> Command;

    let spawners: &[(&str, TerminalSpawner)] = &[
        ("konsole", |args| {
            let mut c = Command::new("konsole");
            c.args(["--noclose", "-e"]);
            c.args(args);
            c
        }),
        ("kgx", |args| {
            let mut c = Command::new("kgx");
            c.arg("-e");
            c.args(args);
            c
        }),
        ("x-terminal-emulator", |args| {
            let mut c = Command::new("x-terminal-emulator");
            c.arg("-e");
            c.args(args);
            c
        }),
    ];

    let mut errors: Vec<String> = Vec::new();
    for (name, make_cmd) in spawners {
        let mut cmd = make_cmd(ssh_args);
        match cmd.spawn() {
            Ok(_) => return Ok(()),
            Err(e) => errors.push(format!("{}: {}", name, e)),
        }
    }

    Err(format!(
        "Could not open a terminal. Tried: {}",
        errors.join("; ")
    ))
}

#[tauri::command]
pub fn open_ssh(
    user: String,
    host: String,
    port: Option<u16>,
    _ssh_client: Option<String>,
) -> Result<(), String> {
    let port = port.unwrap_or(22);
    let ssh_args = ssh_argv(&user, &host, port);

    #[cfg(target_os = "linux")]
    {
        spawn_linux_ssh_terminal(&ssh_args)
    }

    #[cfg(target_os = "macos")]
    {
        let ssh_cmd = ssh_args.join(" ");
        let script = format!(
            "tell application \"Terminal\" to do script \"{}\"",
            ssh_cmd.replace('\"', "\\\"")
        );
        Command::new("osascript")
            .args(["-e", &script])
            .spawn()
            .map_err(|e| format!("Failed to open Terminal: {}", e))?;
        Ok(())
    }

    #[cfg(target_os = "windows")]
    {
        match _ssh_client.as_deref().unwrap_or("ssh") {
            "putty_pageant" => {
                let putty_args = windows_putty_argv(&user, &host, port);
                Command::new("putty")
                    .args(&putty_args)
                    .spawn()
                    .map_err(|e| {
                        format!(
                            "Failed to launch PuTTY. Ensure putty.exe is installed and on PATH: {}",
                            e
                        )
                    })?;
                Ok(())
            }
            _ => {
                let ssh_cmd = ssh_args.join(" ");
                Command::new("cmd")
                    .args(["/c", "start", "cmd", "/k", &ssh_cmd])
                    .spawn()
                    .map_err(|e| format!("Failed to open terminal: {}", e))?;
                Ok(())
            }
        }
    }

    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        let _ = (user, host, port, ssh_args, _ssh_client);
        Err("SSH open is not supported on this platform".to_string())
    }
}

#[tauri::command]
pub fn get_platform() -> String {
    std::env::consts::OS.to_string()
}
