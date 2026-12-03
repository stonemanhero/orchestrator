use crate::config::{get_projects_root, load_saved_configs, load_settings, save_project_config};
use crate::docker::{start_project_docker, stop_other_docker_projects, stop_project_docker};
use crate::ide_browser::{find_executable, resolve_browser_config, resolve_ide_bin};
use crate::models::{LogStream, ProjectInfo, SshSessionConfig};
use crate::scanner::scan_projects;
use crate::servers::{
    is_self_project_path, spawn_project_server, stop_all_project_servers, stop_project_servers,
};
use crate::state::SharedState;
use std::fs;
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::os::unix::fs::PermissionsExt;
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

fn spawn_detached(bin: &str, args: &[String], cwd: Option<&Path>) {
    let mut cmd = Command::new(bin);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }
    unsafe {
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }
    let _ = cmd.spawn();
}

pub fn spawn_terminal_window(cwd: &Path, bash_command: &str) {
    let settings = load_settings();
    let terminal = settings.terminal.as_str();
    let cwd_str = cwd.to_string_lossy().to_string();
    let home = dirs::home_dir().unwrap_or_default();

    if terminal == "custom" && !settings.terminal_custom_command.trim().is_empty() {
        let parts: Vec<String> = settings
            .terminal_custom_command
            .split_whitespace()
            .map(String::from)
            .collect();
        if let Some(bin) = parts.first() {
            let mut args: Vec<String> = parts.iter().skip(1).cloned().collect();
            args.extend(["bash".into(), "-c".into(), bash_command.into()]);
            spawn_detached(bin, &args, Some(cwd));
            return;
        }
    }

    match terminal {
        "ptyxis" => {
            let bin = find_executable(&["/usr/bin/ptyxis".into(), "ptyxis".into()]);
            spawn_detached(
                &bin,
                &[
                    "--new-window".into(),
                    "--working-directory".into(),
                    cwd_str,
                    "--".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "gnome-terminal" => {
            let bin = find_executable(&["/usr/bin/gnome-terminal".into(), "gnome-terminal".into()]);
            spawn_detached(
                &bin,
                &[
                    "--working-directory".into(),
                    cwd_str,
                    "--".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "konsole" => {
            let bin = find_executable(&["/usr/bin/konsole".into(), "konsole".into()]);
            spawn_detached(
                &bin,
                &[
                    "--workdir".into(),
                    cwd_str,
                    "-e".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "kitty" => {
            let bin = find_executable(&[
                "/usr/bin/kitty".into(),
                home.join(".local/bin/kitty").to_string_lossy().to_string(),
                "kitty".into(),
            ]);
            spawn_detached(
                &bin,
                &[
                    "--directory".into(),
                    cwd_str,
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "alacritty" => {
            let bin = find_executable(&[
                "/usr/bin/alacritty".into(),
                "/snap/bin/alacritty".into(),
                "alacritty".into(),
            ]);
            spawn_detached(
                &bin,
                &[
                    "--working-directory".into(),
                    cwd_str,
                    "-e".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "wezterm" => {
            let bin = find_executable(&["/usr/bin/wezterm".into(), "wezterm".into()]);
            spawn_detached(
                &bin,
                &[
                    "start".into(),
                    "--cwd".into(),
                    cwd_str,
                    "--".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "tilix" => {
            let bin = find_executable(&["/usr/bin/tilix".into(), "tilix".into()]);
            let quoted = serde_json::to_string(bash_command).unwrap_or_default();
            spawn_detached(
                &bin,
                &[
                    "--working-directory".into(),
                    cwd_str,
                    "-e".into(),
                    format!("bash -c {quoted}"),
                ],
                Some(cwd),
            );
            return;
        }
        "xfce4-terminal" => {
            let bin = find_executable(&["/usr/bin/xfce4-terminal".into(), "xfce4-terminal".into()]);
            spawn_detached(
                &bin,
                &[
                    "--working-directory".into(),
                    cwd_str,
                    "-x".into(),
                    "bash".into(),
                    "-c".into(),
                    bash_command.into(),
                ],
                Some(cwd),
            );
            return;
        }
        "xterm" => {
            let bin = find_executable(&["/usr/bin/xterm".into(), "xterm".into()]);
            spawn_detached(
                &bin,
                &["-e".into(), "bash".into(), "-c".into(), bash_command.into()],
                Some(cwd),
            );
            return;
        }
        _ => {}
    }

    // Auto-detect installed terminal
    if Path::new("/usr/bin/ptyxis").exists() {
        spawn_detached(
            "/usr/bin/ptyxis",
            &[
                "--new-window".into(),
                "--working-directory".into(),
                cwd_str,
                "--".into(),
                "bash".into(),
                "-c".into(),
                bash_command.into(),
            ],
            Some(cwd),
        );
    } else if Path::new("/usr/bin/gnome-terminal").exists() {
        spawn_detached(
            "/usr/bin/gnome-terminal",
            &[
                "--working-directory".into(),
                cwd_str,
                "--".into(),
                "bash".into(),
                "-c".into(),
                bash_command.into(),
            ],
            Some(cwd),
        );
    } else if Path::new("/usr/bin/konsole").exists() {
        spawn_detached(
            "/usr/bin/konsole",
            &[
                "--workdir".into(),
                cwd_str,
                "-e".into(),
                "bash".into(),
                "-c".into(),
                bash_command.into(),
            ],
            Some(cwd),
        );
    } else if Path::new("/usr/bin/kitty").exists() {
        spawn_detached(
            "/usr/bin/kitty",
            &[
                "--directory".into(),
                cwd_str,
                "bash".into(),
                "-c".into(),
                bash_command.into(),
            ],
            Some(cwd),
        );
    } else if Path::new("/usr/bin/alacritty").exists() {
        spawn_detached(
            "/usr/bin/alacritty",
            &[
                "--working-directory".into(),
                cwd_str,
                "-e".into(),
                "bash".into(),
                "-c".into(),
                bash_command.into(),
            ],
            Some(cwd),
        );
    } else {
        let quoted = serde_json::to_string(bash_command).unwrap_or_default();
        spawn_detached(
            "x-terminal-emulator",
            &["-e".into(), format!("bash -c {quoted}")],
            Some(cwd),
        );
    }
}

pub fn open_in_ide(state: &SharedState, project_name: &str) {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    let saved = load_saved_configs();
    let cfg = saved.get(project_name);
    let resolved = resolve_ide_bin(
        cfg.and_then(|c| c.ide.as_deref()),
        cfg.and_then(|c| c.ide_custom_command.as_deref()),
    );
    state.add_log(
        project_name,
        LogStream::System,
        &format!(
            "Opening {} at {}...",
            resolved.label,
            project_path.display()
        ),
    );
    let mut args = resolved.extra_args;
    args.push(project_path.to_string_lossy().to_string());
    spawn_detached(&resolved.bin, &args, None);
}

pub fn open_in_browser(
    state: &SharedState,
    project_name: &str,
    profile_dir: &str,
    urls: &[String],
) {
    let clean: Vec<String> = urls
        .iter()
        .map(|u| u.trim().to_string())
        .filter(|u| !u.is_empty())
        .collect();
    if clean.is_empty() {
        return;
    }

    let resolved = resolve_browser_config(Some(project_name));
    if resolved.disabled || resolved.bin.is_empty() {
        state.add_log(
            project_name,
            LogStream::System,
            &format!("Browser launch skipped for {project_name} (configured as No Browser)."),
        );
        return;
    }

    let msg = if resolved.supports_profiles {
        format!(
            "Opening {} (profile: {profile_dir}) -> {}",
            resolved.label,
            clean.join(", ")
        )
    } else {
        format!("Opening {} -> {}", resolved.label, clean.join(", "))
    };
    state.add_log(project_name, LogStream::System, &msg);

    if resolved.bin.ends_with("xdg-open") {
        for url in clean {
            spawn_detached(&resolved.bin, &[url], None);
        }
        return;
    }

    let mut args = resolved.extra_args;
    if resolved.supports_profiles {
        let prof = if profile_dir.is_empty() {
            "Default"
        } else {
            profile_dir
        };
        args.push(format!("--profile-directory={prof}"));
        args.push("--new-window".into());
    }
    args.extend(clean);
    spawn_detached(&resolved.bin, &args, None);
}

pub fn open_in_terminal(state: &SharedState, project_name: &str, service: Option<&str>) {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    let quoted_path = serde_json::to_string(&project_path.to_string_lossy().to_string())
        .unwrap_or_else(|_| format!("\"{}\"", project_path.display()));

    let bash_cmd = if let Some(svc) = service {
        format!(
            "cd {quoted_path} && docker compose exec {svc} sh -c \"command -v bash >/dev/null && exec bash || exec sh\"; exec bash"
        )
    } else {
        format!("cd {quoted_path} && exec bash")
    };

    spawn_terminal_window(&project_path, &bash_cmd);
    let msg = match service {
        Some(svc) => format!("Opened terminal shell in container '{svc}'"),
        None => format!("Opened terminal at {}", project_path.display()),
    };
    state.add_log(project_name, LogStream::System, &msg);
}

fn shell_single_quote(s: &str) -> String {
    format!("'{}'", s.replace('\'', "'\\''"))
}

fn insert_ssh_options(ssh_base: &str, opts: &str) -> String {
    let trimmed = ssh_base.trim();
    if let Some(rest) = trimmed
        .strip_prefix("ssh ")
        .or_else(|| trimmed.strip_prefix("SSH "))
    {
        format!("ssh {opts} {rest}")
    } else if trimmed.eq_ignore_ascii_case("ssh") {
        format!("ssh {opts}")
    } else {
        format!("{trimmed} {opts}")
    }
}

fn build_password_ssh_script(ssh_cmd: &str, password: &str, interactive: bool) -> String {
    let pass_sq = shell_single_quote(password);
    let ssh_single = ssh_cmd.replace('\'', "'\\''");
    let expect_body = if interactive {
        format!(
            r#"  expect -c '
    set timeout -1
    spawn {ssh_single}
    expect {{
      "Are you sure you want to continue connecting" {{
        send "yes\r"
        exp_continue
      }}
      -nocase -re "(password|passphrase).*:" {{
        send "$env(ORCH_SSH_PASS)\r"
        interact
      }}
      eof
    }}
  '"#
        )
    } else {
        format!(
            r#"  expect -c '
    set timeout 10
    spawn {ssh_single}
    expect {{
      "Are you sure you want to continue connecting" {{
        send "yes\r"
        exp_continue
      }}
      -nocase -re "(password|passphrase).*:" {{
        send "$env(ORCH_SSH_PASS)\r"
        exp_continue
      }}
      "ORCHESTRATOR_SSH_OK" {{ exit 0 }}
      timeout {{ puts "Connection timed out"; exit 1 }}
      eof {{ catch wait result; exit [lindex $result 3] }}
    }}
  '"#
        )
    };
    let fallback = if interactive {
        format!(
            "  echo -e \"\\033[1;33mNote: OpenSSH 8.4+, sshpass, or expect is required for automatic password entry.\\033[0m\"\n  {ssh_cmd}"
        )
    } else {
        format!("  {}", insert_ssh_options(ssh_cmd, "-o BatchMode=yes"))
    };

    format!(
        r#"export ORCH_SSH_PASS={pass_sq}
export SSHPASS="$ORCH_SSH_PASS"
_ssh_ver="$(ssh -V 2>&1 | sed -n 's/.*OpenSSH_\([0-9]*\)\.\([0-9]*\).*/\1 \2/p')"
_ssh_maj="${{_ssh_ver%% *}}"
_ssh_min="${{_ssh_ver##* }}"
if [ -n "$_ssh_maj" ] && {{ [ "$_ssh_maj" -gt 8 ] || {{ [ "$_ssh_maj" -eq 8 ] && [ "$_ssh_min" -ge 4 ]; }}; }}; then
  ORCH_ASKPASS="$(mktemp /tmp/orchestrator-askpass-XXXXXX)"
  ORCH_ASKPASS_SEEN="${{ORCH_ASKPASS}}.seen"
  export ORCH_ASKPASS_SEEN
  chmod 700 "$ORCH_ASKPASS"
  trap 'rm -f -- "$ORCH_ASKPASS" "$ORCH_ASKPASS_SEEN"' EXIT INT TERM
  cat <<'ORCH_ASKPASS_EOF' > "$ORCH_ASKPASS"
#!/usr/bin/env bash
prompt="${{1:-}}"
case "$prompt" in
  *"continue connecting"*|*"yes/no"*)
    printf '%s\n' "yes"
    ;;
  *"passphrase for key"*)
    if [ -n "${{ORCH_ASKPASS_SEEN:-}}" ] && grep -Fxq -- "$prompt" "$ORCH_ASKPASS_SEEN" 2>/dev/null; then
      printf '\n'
    else
      [ -n "${{ORCH_ASKPASS_SEEN:-}}" ] && printf '%s\n' "$prompt" >> "$ORCH_ASKPASS_SEEN"
      printf '%s\n' "$ORCH_SSH_PASS"
    fi
    ;;
  *)
    printf '%s\n' "$ORCH_SSH_PASS"
    ;;
esac
ORCH_ASKPASS_EOF
  export SSH_ASKPASS="$ORCH_ASKPASS"
  export SSH_ASKPASS_REQUIRE=force
  {ssh_cmd}
  _orch_rc=$?
  rm -f -- "$ORCH_ASKPASS" "$ORCH_ASKPASS_SEEN"
  trap - EXIT INT TERM
elif command -v sshpass >/dev/null 2>&1; then
  sshpass -e {ssh_cmd}
  _orch_rc=$?
elif command -v expect >/dev/null 2>&1; then
{expect_body}
  _orch_rc=$?
else
{fallback}
  _orch_rc=$?
fi
unset ORCH_SSH_PASS SSHPASS SSH_ASKPASS SSH_ASKPASS_REQUIRE ORCH_ASKPASS ORCH_ASKPASS_SEEN
"#
    )
}

pub fn open_ssh_session(state: &SharedState, project_name: &str, ssh: &SshSessionConfig) {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    let raw_cmd = ssh.command.trim();
    if raw_cmd.is_empty() {
        return;
    }

    let ssh_cmd = if raw_cmd.to_lowercase().starts_with("ssh ") || raw_cmd.eq_ignore_ascii_case("ssh")
    {
        raw_cmd.to_string()
    } else {
        format!("ssh {raw_cmd}")
    };
    let password = ssh.password.as_deref().unwrap_or("");
    let title = match ssh.label.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(lbl) => format!("{lbl} ({ssh_cmd})"),
        None => ssh_cmd.clone(),
    };

    let tmp_script = std::env::temp_dir().join(format!(
        "orchestrator-ssh-{}.sh",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));

    let escaped_title = title.replace('"', "\\\"");
    let mut body = format!(
        "#!/usr/bin/env bash\nrm -f -- \"$0\"\necho -e \"\\033[1;32m==> [{project_name}] Connecting via SSH: {escaped_title}\\033[0m\"\n"
    );

    if !password.is_empty() {
        body.push_str(&build_password_ssh_script(&ssh_cmd, password, true));
    } else {
        body.push_str(&format!("{ssh_cmd}\n"));
    }

    body.push_str(
        "echo \"\"\necho -e \"\\033[1;30m[SSH session ended. Press Enter or continue in local shell]\\033[0m\"\nexec bash\n",
    );

    if fs::write(&tmp_script, body).is_ok() {
        let _ = fs::set_permissions(&tmp_script, fs::Permissions::from_mode(0o700));
        let quoted_script = serde_json::to_string(&tmp_script.to_string_lossy().to_string())
            .unwrap_or_default();
        spawn_terminal_window(&project_path, &format!("bash {quoted_script}"));
        state.add_log(
            project_name,
            LogStream::System,
            &format!("Launched SSH terminal: {title}"),
        );
    }
}

pub fn test_ssh_connection(
    state: &SharedState,
    project_name: &str,
    ssh: &SshSessionConfig,
) -> (bool, String) {
    let raw_cmd = ssh.command.trim();
    if raw_cmd.is_empty() {
        return (false, "SSH command is empty.".into());
    }

    let ssh_base = if raw_cmd.to_lowercase().starts_with("ssh ") {
        raw_cmd.to_string()
    } else {
        format!("ssh {raw_cmd}")
    };
    let password = ssh.password.as_deref().unwrap_or("");
    let title = match ssh.label.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(lbl) => format!("{lbl} ({ssh_base})"),
        None => ssh_base.clone(),
    };

    state.add_log(
        project_name,
        LogStream::System,
        &format!("Testing SSH connection: {title}..."),
    );

    let tmp_script = std::env::temp_dir().join(format!(
        "orchestrator-ssh-test-{}.sh",
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));

    let mut body = String::from("#!/usr/bin/env bash\nrm -f -- \"$0\"\n");
    if !password.is_empty() {
        let test_cmd = format!(
            "{} \"echo ORCHESTRATOR_SSH_OK\"",
            insert_ssh_options(&ssh_base, "-o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new")
        );
        body.push_str(&build_password_ssh_script(&test_cmd, password, false));
        body.push_str("exit $_orch_rc\n");
    } else {
        let test_cmd = format!(
            "{} \"echo ORCHESTRATOR_SSH_OK\"",
            insert_ssh_options(
                &ssh_base,
                "-o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=accept-new"
            )
        );
        body.push_str(&format!("{test_cmd}\n"));
    }

    if let Err(e) = fs::write(&tmp_script, body) {
        return (false, format!("Failed to prepare SSH test: {e}"));
    }
    let _ = fs::set_permissions(&tmp_script, fs::Permissions::from_mode(0o700));

    let output = Command::new("timeout")
        .args(["12", "bash", &tmp_script.to_string_lossy()])
        .output();
    let _ = fs::remove_file(&tmp_script);

    match output {
        Ok(out) => {
            let combined = format!(
                "{}\n{}",
                String::from_utf8_lossy(&out.stdout),
                String::from_utf8_lossy(&out.stderr)
            );
            if out.status.success() || combined.contains("ORCHESTRATOR_SSH_OK") {
                state.add_log(
                    project_name,
                    LogStream::System,
                    &format!("SSH test succeeded: {title}"),
                );
                (true, "SSH connection verified.".into())
            } else {
                let err_line = combined
                    .lines()
                    .map(str::trim)
                    .filter(|l| {
                        !l.is_empty()
                            && !l.starts_with("spawn ssh")
                            && !l.to_lowercase().contains("password:")
                            && !l.contains("ORCHESTRATOR_SSH_OK")
                    })
                    .last()
                    .unwrap_or("SSH connection failed.")
                    .to_string();
                state.add_log(
                    project_name,
                    LogStream::Stderr,
                    &format!("SSH test failed ({title}): {err_line}"),
                );
                (false, err_line)
            }
        }
        Err(e) => (false, format!("Failed to run SSH test: {e}")),
    }
}

fn probe_http_ready(url: &str) -> bool {
    let Some(rest) = url.strip_prefix("http://") else {
        return true; // file:// or https:// skip raw HTTP check
    };
    let host_port_part = rest.split('/').next().unwrap_or("");
    if host_port_part.is_empty() {
        return true;
    }
    let (host, port) = match host_port_part.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().unwrap_or(80)),
        None => (host_port_part, 80),
    };

    let Ok(mut addrs) = (host, port).to_socket_addrs() else {
        return false;
    };
    let Some(addr) = addrs.next() else {
        return false;
    };
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(1000)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1200)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(1200)));
    let req = format!("GET / HTTP/1.0\r\nHost: {host}\r\nConnection: close\r\n\r\n");
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = [0u8; 64];
    let Ok(n) = stream.read(&mut buf) else {
        return false;
    };
    if n == 0 {
        return false;
    }
    let header = String::from_utf8_lossy(&buf[..n]);
    let status = header
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .unwrap_or(0);
    status > 0 && !matches!(status, 502 | 503 | 504)
}

fn wait_for_urls_ready(state: &SharedState, project_name: &str, urls: &[String]) {
    let Some(primary) = urls.iter().find(|u| u.starts_with("http://")) else {
        return;
    };
    if probe_http_ready(primary) {
        return;
    }
    state.add_log(
        project_name,
        LogStream::System,
        &format!("Waiting for {primary} to become ready before opening browser..."),
    );
    let started = Instant::now();
    let max_wait = Duration::from_secs(20);
    while started.elapsed() < max_wait {
        thread::sleep(Duration::from_millis(650));
        if probe_http_ready(primary) {
            state.add_log(
                project_name,
                LogStream::System,
                &format!(
                    "Service at {primary} is ready ({:.1}s).",
                    started.elapsed().as_secs_f32()
                ),
            );
            return;
        }
    }
    state.add_log(
        project_name,
        LogStream::System,
        &format!("Timed out waiting for {primary} — opening browser anyway."),
    );
}

pub fn switch_project(state: &SharedState, project_name: &str) -> Result<(), String> {
    let projects = scan_projects(state);
    let project = projects
        .into_iter()
        .find(|p| p.name == project_name)
        .ok_or_else(|| format!("Project {project_name} not found"))?;

    let mut cfg = project.config.clone();
    state.add_log(
        project_name,
        LogStream::System,
        &format!("=== Activating {project_name} ==="),
    );

    if project.has_docker_compose && cfg.stop_others_on_switch.unwrap_or(false) {
        stop_other_docker_projects(state, Some(project_name));
    }

    let mut started_services = false;
    let mut waited = false;

    if project.has_docker_compose
        && cfg.start_docker_on_switch.unwrap_or(false)
        && project.running_containers.is_empty()
    {
        let _ = start_project_docker(state, project_name);
        started_services = true;
    }

    let effective_server_cmd = cfg
        .server_command
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(project.detected_server_command.as_str())
        .trim()
        .to_string();

    if !effective_server_cmd.is_empty() && project.running_servers.is_empty() {
        spawn_project_server(state, project_name, &effective_server_cmd);
        started_services = true;
    }

    if cfg.open_php_storm_on_switch.unwrap_or(true) {
        open_in_ide(state, project_name);
    }

    if cfg.open_chrome_on_switch.unwrap_or(false) && cfg.browser.as_deref() != Some("none") {
        let urls: Vec<String> = match cfg.urls.as_ref() {
            Some(u) if !u.is_empty() => u.clone(),
            _ => project.detected_urls.clone(),
        }
        .into_iter()
        .filter(|u| !u.trim().is_empty())
        .collect();

        if !urls.is_empty() {
            if started_services || project.has_docker_compose {
                wait_for_urls_ready(state, project_name, &urls);
                waited = true;
            }
            let profile = cfg.chrome_profile.as_deref().unwrap_or("Default");
            open_in_browser(state, project_name, profile, &urls);
        }
    }

    if started_services && !waited {
        thread::sleep(Duration::from_millis(300));
    }

    cfg.last_opened_at = Some(chrono::Utc::now().timestamp_millis() as u64);
    let _ = save_project_config(project_name, &cfg);
    Ok(())
}

pub enum StopOutcome {
    Stopped,
    QuitSelfApp,
}

pub fn stop_project(state: &SharedState, project_name: &str) -> StopOutcome {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    if is_self_project_path(&project_path) {
        state.add_log(project_name, LogStream::System, "Closing Orchestrator app...");
        return StopOutcome::QuitSelfApp;
    }

    let projects = scan_projects(state);
    if let Some(proj) = projects.into_iter().find(|p| p.name == project_name) {
        if !proj.running_containers.is_empty() {
            let _ = stop_project_docker(state, project_name);
        }
    }
    stop_project_servers(state, project_name);
    StopOutcome::Stopped
}

pub fn stop_all_projects(state: &SharedState) {
    stop_other_docker_projects(state, None);
    stop_all_project_servers(state, None);
}

pub fn project_has_web(proj: &ProjectInfo) -> bool {
    if proj.config.browser.as_deref() == Some("none") {
        return false;
    }
    let urls = match proj.config.urls.as_ref() {
        Some(u) if !u.is_empty() => u,
        _ => &proj.detected_urls,
    };
    urls.iter().any(|u| !u.trim().is_empty())
}

pub fn project_can_activate(proj: &ProjectInfo) -> bool {
    let can_docker =
        proj.has_docker_compose && proj.config.start_docker_on_switch.unwrap_or(false);
    let has_server = !proj
        .config
        .server_command
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .unwrap_or(proj.detected_server_command.as_str())
        .trim()
        .is_empty();
    can_docker || has_server
}
