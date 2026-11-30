use crate::config::get_projects_root;
use crate::models::{ActiveProcessInfo, LogStream, RunningContainer};
use crate::state::SharedState;
use std::collections::HashSet;
use std::io::{BufRead, BufReader};
use std::os::unix::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;

pub fn get_running_containers() -> Vec<RunningContainer> {
    let fmt = "{{.ID}}\t{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}\t{{.Label \"com.docker.compose.project\"}}\t{{.Label \"com.docker.compose.service\"}}\t{{.Label \"com.docker.compose.project.working_dir\"}}";
    let output = match Command::new("docker").args(["ps", "--format", fmt]).output() {
        Ok(o) if o.status.success() => o,
        _ => return Vec::new(),
    };

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut list = Vec::new();
    for line in stdout.lines() {
        if line.trim().is_empty() {
            continue;
        }
        let cols: Vec<&str> = line.split('\t').collect();
        list.push(RunningContainer {
            id: cols.first().copied().unwrap_or("").to_string(),
            name: cols.get(1).copied().unwrap_or("").to_string(),
            image: cols.get(2).copied().unwrap_or("").to_string(),
            status: cols.get(3).copied().unwrap_or("").to_string(),
            ports: cols.get(4).copied().unwrap_or("").to_string(),
            compose_project: cols.get(5).copied().unwrap_or("").to_string(),
            compose_service: cols.get(6).copied().unwrap_or("").to_string(),
            working_dir: cols.get(7).copied().unwrap_or("").to_string(),
        });
    }
    list
}

pub fn stop_other_docker_projects(state: &SharedState, except_project: Option<&str>) -> Vec<String> {
    let running = get_running_containers();
    let mut dirs_to_stop = HashSet::new();
    let mut orphan_ids = Vec::new();

    for c in running {
        if let Some(except) = except_project {
            let base = Path::new(&c.working_dir)
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("");
            if c.compose_project == except || base == except {
                continue;
            }
        }
        if !c.working_dir.is_empty() && Path::new(&c.working_dir).exists() {
            dirs_to_stop.insert(c.working_dir);
        } else if !c.id.is_empty() {
            orphan_ids.push(c.id);
        }
    }

    let mut stopped = Vec::new();
    for dir in dirs_to_stop {
        let proj_name = Path::new(&dir)
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("docker")
            .to_string();
        state.add_log(
            &proj_name,
            LogStream::System,
            &format!("Stopping Docker Compose in {dir}..."),
        );
        match Command::new("docker")
            .args(["compose", "down", "--remove-orphans"])
            .current_dir(&dir)
            .output()
        {
            Ok(out) if out.status.success() => {
                stopped.push(proj_name.clone());
                state.add_log(
                    &proj_name,
                    LogStream::System,
                    &format!("Stopped {proj_name} containers."),
                );
            }
            Ok(out) => {
                let err = String::from_utf8_lossy(&out.stderr);
                state.add_log(
                    &proj_name,
                    LogStream::Stderr,
                    &format!("Failed stopping {proj_name}: {}", err.trim()),
                );
            }
            Err(e) => {
                state.add_log(
                    &proj_name,
                    LogStream::Stderr,
                    &format!("Failed stopping {proj_name}: {e}"),
                );
            }
        }
    }

    if !orphan_ids.is_empty() {
        let mut args = vec!["stop".to_string()];
        args.extend(orphan_ids.iter().cloned());
        match Command::new("docker").args(&args).output() {
            Ok(out) if out.status.success() => {
                state.add_log(
                    "docker",
                    LogStream::System,
                    &format!("Stopped standalone containers: {}", orphan_ids.join(", ")),
                );
            }
            Ok(out) => {
                state.add_log(
                    "docker",
                    LogStream::Stderr,
                    &format!("Failed stopping containers: {}", String::from_utf8_lossy(&out.stderr)),
                );
            }
            Err(e) => {
                state.add_log(
                    "docker",
                    LogStream::Stderr,
                    &format!("Failed stopping containers: {e}"),
                );
            }
        }
    }

    stopped
}

fn stream_child_output(
    mut child: std::process::Child,
    state: SharedState,
    project: String,
    prefix: Option<String>,
) -> Result<(), String> {
    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let s1 = state.clone();
    let p1 = project.clone();
    let pref1 = prefix.clone();
    let t1 = thread::spawn(move || {
        if let Some(out) = stdout {
            for line in BufReader::new(out).lines().map_while(Result::ok) {
                let msg = match &pref1 {
                    Some(pr) => format!("[{pr}] {line}"),
                    None => line,
                };
                s1.add_log(&p1, LogStream::Stdout, &msg);
            }
        }
    });

    let s2 = state.clone();
    let p2 = project.clone();
    let pref2 = prefix;
    let t2 = thread::spawn(move || {
        if let Some(err) = stderr {
            for line in BufReader::new(err).lines().map_while(Result::ok) {
                let msg = match &pref2 {
                    Some(pr) => format!("[{pr}] {line}"),
                    None => line,
                };
                s2.add_log(&p2, LogStream::Stderr, &msg);
            }
        }
    });

    let status = child.wait().map_err(|e| e.to_string())?;
    let _ = t1.join();
    let _ = t2.join();

    if status.success() {
        Ok(())
    } else {
        Err(format!("Exited with status {status}"))
    }
}

pub fn start_project_docker(state: &SharedState, project_name: &str) -> Result<(), String> {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    state.add_log(
        project_name,
        LogStream::System,
        &format!("Running 'docker compose up -d' in {}...", project_path.display()),
    );

    let child = Command::new("docker")
        .args(["compose", "up", "-d"])
        .current_dir(&project_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    let res = stream_child_output(child, state.clone(), project_name.to_string(), None);
    match &res {
        Ok(()) => state.add_log(
            project_name,
            LogStream::System,
            &format!("Docker containers started for {project_name}."),
        ),
        Err(e) => state.add_log(
            project_name,
            LogStream::Stderr,
            &format!("docker compose up failed: {e}"),
        ),
    }
    res
}

pub fn stop_project_docker(state: &SharedState, project_name: &str) -> Result<(), String> {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    state.add_log(
        project_name,
        LogStream::System,
        &format!("Running 'docker compose down' in {}...", project_path.display()),
    );

    let child = Command::new("docker")
        .args(["compose", "down", "--remove-orphans"])
        .current_dir(&project_path)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;

    let res = stream_child_output(child, state.clone(), project_name.to_string(), None);
    if res.is_ok() {
        state.add_log(
            project_name,
            LogStream::System,
            &format!("Docker containers stopped for {project_name}."),
        );
    }
    res
}

pub fn run_docker_service_command(
    state: &SharedState,
    project_name: &str,
    service: &str,
    command: &str,
) -> String {
    let project_path = Path::new(&get_projects_root()).join(project_name);
    let clean_cmd = command.trim().to_string();
    let proc_id = format!(
        "{project_name}:docker-{service}:{}",
        chrono::Utc::now().timestamp_millis()
    );
    let svc_lower = service.to_lowercase();
    let is_wpcli = svc_lower.contains("wpcli") || svc_lower == "wp";

    let label = if is_wpcli {
        format!("wp {clean_cmd}")
    } else {
        format!("{service}: {clean_cmd}")
    };

    let spawn_args: Vec<String> = if is_wpcli {
        let stripped = clean_cmd
            .strip_prefix("wp ")
            .or_else(|| clean_cmd.strip_prefix("WP "))
            .unwrap_or(&clean_cmd);
        vec![
            "compose".into(),
            "run".into(),
            "--rm".into(),
            "-T".into(),
            service.into(),
            "sh".into(),
            "-c".into(),
            format!("wp {stripped}"),
        ]
    } else {
        vec![
            "compose".into(),
            "exec".into(),
            "-T".into(),
            service.into(),
            "sh".into(),
            "-c".into(),
            format!("{clean_cmd} || exit $?"),
        ]
    };

    state.add_log(project_name, LogStream::System, &format!("Running [{label}]..."));

    let mut cmd = Command::new("docker");
    cmd.args(&spawn_args)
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
        Ok(child) => {
            let pid = child.id();
            state.register_process(ActiveProcessInfo {
                id: proc_id.clone(),
                project: project_name.to_string(),
                label: label.clone(),
                command: clean_cmd,
                pid: Some(pid),
                running: true,
            });

            let st = state.clone();
            let pid_key = proc_id.clone();
            let proj = project_name.to_string();
            let lbl = label.clone();
            thread::spawn(move || {
                let res = stream_child_output(child, st.clone(), proj.clone(), Some(lbl.clone()));
                st.mark_process_exited(&pid_key);
                match res {
                    Ok(()) => st.add_log(&proj, LogStream::System, &format!("[{lbl}] finished (exit 0)")),
                    Err(e) => st.add_log(&proj, LogStream::Stderr, &format!("[{lbl}] finished ({e})")),
                }
            });
        }
        Err(e) => {
            state.add_log(
                project_name,
                LogStream::Stderr,
                &format!("Failed to start [{label}]: {e}"),
            );
        }
    }

    proc_id
}
