use crate::config::get_projects_root;
use crate::models::{ActiveProcessInfo, LogStream, RunningServer};
use crate::state::SharedState;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{BufRead, BufReader};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::Duration;

const IGNORED_PROC_NAMES: &[&str] = &[
    "phpstorm",
    "webstorm",
    "idea",
    "pycharm",
    "goland",
    "clion",
    "rubymine",
    "rider",
    "rustrover",
    "code",
    "cursor",
    "windsurf",
    "zed",
    "zed-editor",
    "sublime_text",
    "agy_acp_server.",
    "agy_acp_server",
    "cef_server",
    "localharness_ex",
    "localharness",
    "docker-proxy",
    "containerd",
    "systemd",
    "sshd",
    "cupsd",
    "gnome-remote-de",
    "chrome",
    "google-chrome",
    "firefox",
    "brave",
    "chromium",
    "vivaldi",
    "orchestrator",
];

pub fn self_app_root() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?.canonicalize().ok()?;
    // target/release/orchestrator or target/debug/orchestrator -> repo root
    let mut cur = exe.parent()?;
    for _ in 0..4 {
        if cur.join("Cargo.toml").exists() {
            return Some(cur.to_path_buf());
        }
        cur = match cur.parent() {
            Some(p) => p,
            None => break,
        };
    }
    None
}

pub fn is_self_project_path(project_path: &Path) -> bool {
    let Some(self_root) = self_app_root() else {
        return false;
    };
    let resolved = project_path
        .canonicalize()
        .unwrap_or_else(|_| project_path.to_path_buf());
    resolved == self_root
}

fn extract_project_name_from_path(candidate: &Path, resolved_root: &Path) -> Option<String> {
    let resolved = candidate
        .canonicalize()
        .unwrap_or_else(|_| candidate.to_path_buf());
    let rel = resolved.strip_prefix(resolved_root).ok()?;
    let first = rel.components().next()?;
    let s = first.as_os_str().to_str()?;
    if s.is_empty() {
        None
    } else {
        Some(s.to_string())
    }
}

pub fn get_self_project_name(projects_root: &str) -> Option<String> {
    let self_root = self_app_root()?;
    let root_path = PathBuf::from(projects_root)
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(projects_root));
    extract_project_name_from_path(&self_root, &root_path)
}

pub fn get_running_project_servers(
    state: &SharedState,
    projects_root: &str,
) -> HashMap<String, Vec<RunningServer>> {
    let mut result: HashMap<String, Vec<RunningServer>> = HashMap::new();
    let mut seen_pids: HashSet<u32> = HashSet::new();
    let resolved_root = PathBuf::from(projects_root)
        .canonicalize()
        .unwrap_or_else(|_| PathBuf::from(projects_root));
    let my_pid = std::process::id();

    // 0. Include Orchestrator itself if its repo sits in projects_root
    if let Some(self_name) = get_self_project_name(projects_root) {
        seen_pids.insert(my_pid);
        result.entry(self_name).or_default().push(RunningServer {
            pid: my_pid,
            name: "orchestrator-app".to_string(),
            port: None,
            command: "./orchestrator".to_string(),
            managed: false,
            process_id: None,
        });
    }

    // 1. Include managed server processes started by Orchestrator
    for p in state.running_processes() {
        if let Some(pid) = p.pid {
            seen_pids.insert(pid);
            result.entry(p.project.clone()).or_default().push(RunningServer {
                pid,
                name: if p.label.is_empty() {
                    "Server".to_string()
                } else {
                    p.label.clone()
                },
                port: None,
                command: p.command.clone(),
                managed: true,
                process_id: Some(p.id.clone()),
            });
        }
    }

    // 2. Scan listening TCP servers via `ss -tlnp`
    if let Ok(output) = Command::new("ss").arg("-tlnp").output() {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                if !line.contains("users:(") {
                    continue;
                }
                let cols: Vec<&str> = line.split_whitespace().collect();
                let port: Option<u16> = cols
                    .get(3)
                    .and_then(|addr| addr.rsplit(':').next())
                    .and_then(|p| p.parse::<u16>().ok());

                // Parse ("procname",pid=123,fd=4) entries without regex crate
                let mut rest = line;
                while let Some(idx) = rest.find("(\"") {
                    rest = &rest[idx + 2..];
                    let Some(end_q) = rest.find('"') else {
                        break;
                    };
                    let proc_name = &rest[..end_q];
                    rest = &rest[end_q + 1..];
                    let Some(pid_pos) = rest.find("pid=") else {
                        continue;
                    };
                    let after_pid = &rest[pid_pos + 4..];
                    let pid_str: String = after_pid
                        .chars()
                        .take_while(|c| c.is_ascii_digit())
                        .collect();
                    let Ok(pid) = pid_str.parse::<u32>() else {
                        continue;
                    };

                    if pid == 0 || pid == my_pid || seen_pids.contains(&pid) {
                        continue;
                    }
                    let lower_proc = proc_name.to_lowercase();
                    if IGNORED_PROC_NAMES.contains(&lower_proc.as_str()) {
                        continue;
                    }

                    let cwd = fs::read_link(format!("/proc/{pid}/cwd")).ok();
                    let cmdline = fs::read(format!("/proc/{pid}/cmdline"))
                        .ok()
                        .map(|bytes| {
                            bytes
                                .split(|b| *b == 0)
                                .filter(|s| !s.is_empty())
                                .map(|s| String::from_utf8_lossy(s).to_string())
                                .collect::<Vec<_>>()
                                .join(" ")
                        })
                        .unwrap_or_default();

                    let lower_cmd = cmdline.to_lowercase();
                    if lower_cmd.contains("prod-server")
                        || lower_cmd.contains("target/release/orchestrator")
                        || lower_cmd.contains("target/debug/orchestrator")
                        || lower_cmd.contains("jetbrains")
                        || lower_cmd.contains("vscode-server")
                        || lower_cmd.contains("tsserver")
                        || lower_cmd.contains("eslint")
                    {
                        continue;
                    }

                    let mut matched_proj = cwd
                        .as_deref()
                        .and_then(|c| extract_project_name_from_path(c, &resolved_root));

                    if matched_proj.is_none() && !cmdline.is_empty() {
                        let root_prefix = format!("{}/", resolved_root.display());
                        for arg in cmdline.split_whitespace() {
                            if arg.starts_with(&root_prefix) {
                                matched_proj = extract_project_name_from_path(
                                    Path::new(arg),
                                    &resolved_root,
                                );
                                if matched_proj.is_some() {
                                    break;
                                }
                            }
                        }
                    }

                    if let Some(proj_name) = matched_proj {
                        seen_pids.insert(pid);
                        result.entry(proj_name).or_default().push(RunningServer {
                            pid,
                            name: proc_name.to_string(),
                            port,
                            command: if cmdline.is_empty() {
                                proc_name.to_string()
                            } else {
                                cmdline
                            },
                            managed: false,
                            process_id: None,
                        });
                    }
                }
            }
        }
    }

    result
}

pub fn spawn_project_server(state: &SharedState, project_name: &str, command: &str) -> String {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    let proc_id = format!(
        "server:{project_name}:{}",
        chrono::Utc::now().timestamp_millis()
    );

    state.add_log(
        project_name,
        LogStream::System,
        &format!(
            "Starting server in {}: {command}",
            project_path.display()
        ),
    );

    let mut cmd = Command::new("bash");
    cmd.args(["-c", command])
        .current_dir(&project_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    unsafe {
        cmd.pre_exec(|| {
            libc::setsid();
            Ok(())
        });
    }

    match cmd.spawn() {
        Ok(mut child) => {
            let pid = child.id();
            state.register_process(ActiveProcessInfo {
                id: proc_id.clone(),
                project: project_name.to_string(),
                label: "Server".to_string(),
                command: command.to_string(),
                pid: Some(pid),
                running: true,
            });

            let stdout = child.stdout.take();
            let stderr = child.stderr.take();

            let s1 = state.clone();
            let p1 = project_name.to_string();
            thread::spawn(move || {
                if let Some(out) = stdout {
                    for line in BufReader::new(out).lines().map_while(Result::ok) {
                        s1.add_log(&p1, LogStream::Stdout, &line);
                    }
                }
            });

            let s2 = state.clone();
            let p2 = project_name.to_string();
            thread::spawn(move || {
                if let Some(err) = stderr {
                    for line in BufReader::new(err).lines().map_while(Result::ok) {
                        s2.add_log(&p2, LogStream::Stderr, &line);
                    }
                }
            });

            let s3 = state.clone();
            let p3 = project_name.to_string();
            let key = proc_id.clone();
            thread::spawn(move || {
                let code = child
                    .wait()
                    .ok()
                    .and_then(|st| st.code())
                    .map(|c| c.to_string())
                    .unwrap_or_else(|| "?".to_string());
                s3.mark_process_exited(&key);
                s3.add_log(&p3, LogStream::System, &format!("Server exited (code {code})"));
            });
        }
        Err(e) => {
            state.add_log(
                project_name,
                LogStream::Stderr,
                &format!("Failed to start server '{command}': {e}"),
            );
        }
    }

    proc_id
}

pub fn kill_pid_safely(pid: u32) {
    let my_pid = std::process::id();
    if pid == 0 || pid == my_pid {
        return;
    }
    let ipid = pid as libc::pid_t;
    unsafe {
        if libc::kill(-ipid, libc::SIGTERM) != 0 {
            let _ = libc::kill(ipid, libc::SIGTERM);
        }
    }
}

pub fn stop_project_servers(state: &SharedState, project_name: &str) -> bool {
    let mut stopped_any = false;

    for p in state.running_processes() {
        if p.project == project_name {
            if state.kill_process_by_id(&p.id) {
                stopped_any = true;
            }
        }
    }

    let running_map = get_running_project_servers(state, &get_projects_root());
    if let Some(servers) = running_map.get(project_name) {
        let my_pid = std::process::id();
        for srv in servers {
            if srv.pid > 0 && srv.pid != my_pid {
                kill_pid_safely(srv.pid);
                stopped_any = true;
                let port_note = srv
                    .port
                    .map(|pt| format!(", port {pt}"))
                    .unwrap_or_default();
                state.add_log(
                    project_name,
                    LogStream::System,
                    &format!(
                        "Stopped server process {} (PID {}{})",
                        srv.name, srv.pid, port_note
                    ),
                );
            }
        }
    }

    if stopped_any {
        thread::sleep(Duration::from_millis(300));
    }
    stopped_any
}

pub fn stop_all_project_servers(state: &SharedState, except_project: Option<&str>) {
    let mut stopped_any = false;
    let self_name = get_self_project_name(&get_projects_root());

    for p in state.running_processes() {
        if except_project.is_some_and(|e| e == p.project) {
            continue;
        }
        if self_name.as_deref() == Some(p.project.as_str()) {
            continue;
        }
        if state.kill_process_by_id(&p.id) {
            stopped_any = true;
        }
    }

    let running_map = get_running_project_servers(state, &get_projects_root());
    let my_pid = std::process::id();
    for (proj_name, servers) in running_map {
        if except_project.is_some_and(|e| e == proj_name) {
            continue;
        }
        if self_name.as_deref() == Some(proj_name.as_str()) {
            continue;
        }
        for srv in servers {
            if srv.pid > 0 && srv.pid != my_pid {
                kill_pid_safely(srv.pid);
                stopped_any = true;
                let port_note = srv
                    .port
                    .map(|pt| format!(", port {pt}"))
                    .unwrap_or_default();
                state.add_log(
                    &proj_name,
                    LogStream::System,
                    &format!(
                        "Stopped server process {} (PID {}{})",
                        srv.name, srv.pid, port_note
                    ),
                );
            }
        }
    }

    if stopped_any {
        thread::sleep(Duration::from_millis(300));
    }
}
