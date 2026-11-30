use crate::config::{get_projects_root, load_saved_configs, load_settings};
use crate::docker::get_running_containers;
use crate::models::{ProjectConfig, ProjectInfo};
use crate::servers::{get_running_project_servers, is_self_project_path};
use crate::state::SharedState;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::os::unix::fs::PermissionsExt;
use std::path::Path;
use std::thread;

fn parse_env_file(env_path: &Path) -> HashMap<String, String> {
    let mut res = HashMap::new();
    let Ok(content) = fs::read_to_string(env_path) else {
        return res;
    };
    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            let key = k.trim();
            let mut val = v.trim();
            if (val.starts_with('"') && val.ends_with('"'))
                || (val.starts_with('\'') && val.ends_with('\''))
            {
                if val.len() >= 2 {
                    val = &val[1..val.len() - 1];
                }
            }
            if !key.is_empty() {
                res.insert(key.to_string(), val.to_string());
            }
        }
    }
    res
}

fn parse_compose_services(compose_content: &str) -> Vec<String> {
    let mut services = Vec::new();
    let mut in_services = false;
    let mut service_indent: Option<usize> = None;

    for raw_line in compose_content.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let indent = raw_line.len() - raw_line.trim_start().len();
        if indent == 0 {
            if trimmed.starts_with("services:") {
                in_services = true;
                service_indent = None;
            } else {
                in_services = false;
            }
        } else if in_services {
            if service_indent.is_none() && trimmed.ends_with(':') {
                service_indent = Some(indent);
            }
            if service_indent == Some(indent) {
                if let Some((svc, rest)) = trimmed.split_once(':') {
                    let rest_t = rest.trim();
                    if (rest_t.is_empty() || rest_t.starts_with('#'))
                        && !svc.is_empty()
                        && svc
                            .chars()
                            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
                    {
                        services.push(svc.to_string());
                    }
                }
            }
        }
    }
    services
}

fn read_package_json(project_path: &Path) -> Option<Value> {
    let content = fs::read_to_string(project_path.join("package.json")).ok()?;
    serde_json::from_str(&content).ok()
}

fn detect_vite_port(project_path: &Path) -> Option<u16> {
    for fname in ["vite.config.ts", "vite.config.js", "vite.config.mjs"] {
        let Ok(content) = fs::read_to_string(project_path.join(fname)) else {
            continue;
        };
        for line in content.lines() {
            let trimmed = line.trim();
            if let Some(idx) = trimmed.find("port") {
                let after = trimmed[idx + 4..].trim_start();
                if let Some(after_colon) = after.strip_prefix(':') {
                    let digits: String = after_colon
                        .trim_start()
                        .chars()
                        .take_while(|c| c.is_ascii_digit())
                        .collect();
                    if let Ok(port) = digits.parse::<u16>() {
                        if port >= 80 {
                            return Some(port);
                        }
                    }
                }
            }
        }
    }
    None
}

fn detect_git_remote(project_path: &Path) -> Option<String> {
    let content = fs::read_to_string(project_path.join(".git/config")).ok()?;
    for line in content.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("url") {
            let rest = rest.trim_start();
            if let Some(val) = rest.strip_prefix('=') {
                let url = val.trim();
                if !url.is_empty() {
                    return Some(url.to_string());
                }
            }
        }
    }
    None
}

fn parse_etc_hosts_local() -> Vec<String> {
    let Ok(content) = fs::read_to_string("/etc/hosts") else {
        return Vec::new();
    };
    let mut hosts = Vec::new();
    for line in content.lines() {
        let clean = line.split('#').next().unwrap_or("");
        for token in clean.split_whitespace().skip(1) {
            if token.to_lowercase().ends_with(".local") {
                hosts.push(token.to_string());
            }
        }
    }
    hosts
}

fn detect_urls_for_project(
    project_name: &str,
    project_path: &Path,
    env: &HashMap<String, String>,
    compose_content: &str,
    pkg_json: Option<&Value>,
    is_desktop_app: bool,
    local_hosts: &[String],
) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut urls = Vec::new();
    fn push_url(seen: &mut HashSet<String>, urls: &mut Vec<String>, u: String) {
        if seen.insert(u.clone()) {
            urls.push(u);
        }
    }

    for key in ["APP_URL", "WP_SITEURL"] {
        if let Some(v) = env.get(key) {
            if v.starts_with("http") {
                push_url(&mut seen, &mut urls, v.clone());
            }
        }
    }
    if let Some(port) = env.get("WP_PORT_HOST") {
        if port == "80" {
            push_url(&mut seen, &mut urls, "http://localhost".into());
        } else if !port.is_empty() {
            push_url(&mut seen, &mut urls, format!("http://localhost:{port}"));
        }
    }
    if let Some(port) = env.get("HTTP_PORT") {
        if !port.is_empty() {
            push_url(&mut seen, &mut urls, format!("http://localhost:{port}"));
        }
    }
    if let Some(port) = env.get("APP_PORT") {
        if !port.is_empty() && port != "80" {
            push_url(&mut seen, &mut urls, format!("http://localhost:{port}"));
        }
    }
    for key in ["PMA_PORT_HOST", "FORWARD_PHPMYADMIN_PORT"] {
        if let Some(port) = env.get(key) {
            if !port.is_empty() {
                push_url(&mut seen, &mut urls, format!("http://localhost:{port}"));
            }
        }
    }

    // Parse "HOSTPORT:80" patterns from docker-compose
    if !compose_content.is_empty() {
        for token in compose_content.split(|c: char| c.is_whitespace() || c == '"' || c == '\'') {
            if let Some(host_port) = token.strip_suffix(":80") {
                let host_port = host_port.rsplit(':').next().unwrap_or(host_port);
                if (2..=5).contains(&host_port.len())
                    && host_port.chars().all(|c| c.is_ascii_digit())
                {
                    if host_port == "80" {
                        push_url(&mut seen, &mut urls, "http://localhost".into());
                    } else {
                        push_url(&mut seen, &mut urls, format!("http://localhost:{host_port}"));
                    }
                }
            }
        }
    }

    // Match /etc/hosts *.local entries
    let clean_name: String = project_name
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
        .collect();
    for h in local_hosts {
        let lower = h.to_lowercase();
        let prefix = lower.strip_suffix(".local").unwrap_or(&lower);
        if prefix == clean_name || (clean_name.len() >= 4 && prefix.contains(&clean_name)) {
            push_url(&mut seen, &mut urls, format!("http://{h}"));
        }
    }

    // Dev-server URLs for Vite/Next projects
    if urls.is_empty() && compose_content.is_empty() && !is_desktop_app {
        if let Some(dev_script) = pkg_json
            .and_then(|p| p.get("scripts"))
            .and_then(|s| s.get("dev"))
            .and_then(|d| d.as_str())
        {
            let lower = dev_script.to_lowercase();
            if lower.contains("vite") {
                let port = detect_vite_port(project_path).unwrap_or(5173);
                push_url(&mut seen, &mut urls, format!("http://localhost:{port}"));
            } else if lower.contains("next") {
                push_url(&mut seen, &mut urls, "http://localhost:3000".into());
            }
        }
    }

    // Vanilla HTML projects (index.html without dev/start script)
    if urls.is_empty() && compose_content.is_empty() && !is_desktop_app {
        let has_dev = pkg_json
            .and_then(|p| p.get("scripts"))
            .map(|s| s.get("dev").is_some() || s.get("start").is_some())
            .unwrap_or(false);
        if !has_dev {
            let root_idx = project_path.join("index.html");
            let pub_idx = project_path.join("public/index.html");
            if root_idx.exists() {
                push_url(&mut seen, &mut urls, format!("file://{}", root_idx.display()));
            } else if pub_idx.exists() {
                push_url(&mut seen, &mut urls, format!("file://{}", pub_idx.display()));
            }
        }
    }

    if urls.is_empty() && !compose_content.is_empty() {
        push_url(&mut seen, &mut urls, "http://localhost".into());
    }

    urls
}

fn detect_server_command(
    project_name: &str,
    project_path: &Path,
    has_docker_compose: bool,
    pkg_json: Option<&Value>,
    is_desktop_app: bool,
) -> String {
    if has_docker_compose {
        return String::new();
    }

    let launcher_path = project_path.join(project_name);
    let has_exec_launcher = fs::metadata(&launcher_path)
        .map(|m| m.is_file() && (m.permissions().mode() & 0o111 != 0))
        .unwrap_or(false);

    if is_self_project_path(project_path) && has_exec_launcher {
        return format!("./{project_name}");
    }

    let pkg_runner = if project_path.join("pnpm-lock.yaml").exists() {
        "pnpm"
    } else if project_path.join("yarn.lock").exists() {
        "yarn"
    } else {
        "npm run"
    };

    let scripts = pkg_json.and_then(|p| p.get("scripts"));

    if is_desktop_app {
        if has_exec_launcher {
            return format!("./{project_name}");
        }
        if scripts.and_then(|s| s.get("tauri")).is_some() {
            return format!("{pkg_runner} tauri dev");
        }
        if scripts.and_then(|s| s.get("dev")).is_some() {
            return format!("{pkg_runner} dev");
        }
        return String::new();
    }

    if scripts.and_then(|s| s.get("dev")).is_some() {
        return format!("{pkg_runner} dev");
    }
    if scripts.and_then(|s| s.get("start")).is_some() {
        return if pkg_runner == "npm run" {
            "npm start".into()
        } else {
            format!("{pkg_runner} start")
        };
    }

    String::new()
}

fn build_default_config(
    has_docker_compose: bool,
    detected_urls: &[String],
    detected_server_cmd: &str,
    existing: Option<&ProjectConfig>,
) -> ProjectConfig {
    let settings = load_settings();
    let def = &settings.default_startup;

    let resolved_urls = match existing.and_then(|e| e.urls.as_ref()) {
        Some(u) if !u.is_empty() => u.clone(),
        _ if existing.and_then(|e| e.browser.as_deref()) == Some("none") => Vec::new(),
        _ => detected_urls.to_vec(),
    };

    let resolved_server_cmd = match existing.and_then(|e| e.server_command.as_deref()) {
        Some(s) if !s.trim().is_empty() => s.to_string(),
        _ => detected_server_cmd.to_string(),
    };

    ProjectConfig {
        favorite: Some(existing.and_then(|e| e.favorite).unwrap_or(false)),
        notes: Some(existing.and_then(|e| e.notes.clone()).unwrap_or_default()),
        ide: existing.and_then(|e| e.ide.clone()),
        ide_custom_command: Some(
            existing
                .and_then(|e| e.ide_custom_command.clone())
                .unwrap_or_default(),
        ),
        browser: existing.and_then(|e| e.browser.clone()),
        browser_custom_command: Some(
            existing
                .and_then(|e| e.browser_custom_command.clone())
                .unwrap_or_default(),
        ),
        server_command: Some(resolved_server_cmd),
        stop_others_on_switch: Some(
            existing
                .and_then(|e| e.stop_others_on_switch)
                .unwrap_or(has_docker_compose && def.stop_others_on_switch),
        ),
        start_docker_on_switch: Some(
            existing
                .and_then(|e| e.start_docker_on_switch)
                .unwrap_or(def.start_docker_on_switch && has_docker_compose),
        ),
        open_php_storm_on_switch: Some(
            existing
                .and_then(|e| e.open_php_storm_on_switch)
                .unwrap_or(def.open_ide_on_switch),
        ),
        open_chrome_on_switch: Some(
            existing
                .and_then(|e| e.open_chrome_on_switch)
                .unwrap_or(def.open_browser_on_switch && !resolved_urls.is_empty()),
        ),
        chrome_profile: Some(
            existing
                .and_then(|e| e.chrome_profile.clone())
                .unwrap_or_else(|| "Default".to_string()),
        ),
        urls: Some(resolved_urls),
        ssh_sessions: Some(
            existing
                .and_then(|e| e.ssh_sessions.clone())
                .unwrap_or_default(),
        ),
        last_opened_at: existing.and_then(|e| e.last_opened_at),
        extra: existing.map(|e| e.extra.clone()).unwrap_or_default(),
    }
}

pub fn scan_projects(state: &SharedState) -> Vec<ProjectInfo> {
    let projects_root = get_projects_root();
    let saved_configs = load_saved_configs();

    // Run docker ps and ss -tlnp in parallel threads!
    let st_clone = state.clone();
    let root_clone = projects_root.clone();
    let servers_handle = thread::spawn(move || get_running_project_servers(&st_clone, &root_clone));
    let running_containers = get_running_containers();
    let running_servers_map = servers_handle.join().unwrap_or_default();

    let local_hosts = parse_etc_hosts_local();
    let compose_candidates = [
        "docker-compose.yml",
        "docker-compose.yaml",
        "compose.yml",
        "compose.yaml",
    ];

    let Ok(entries) = fs::read_dir(&projects_root) else {
        return Vec::new();
    };

    let mut projects = Vec::new();
    for entry in entries.flatten() {
        let Ok(ft) = entry.file_type() else {
            continue;
        };
        if !ft.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let project_path = entry.path();
        let path_str = project_path.to_string_lossy().to_string();

        let mut compose_file: Option<String> = None;
        let mut compose_content = String::new();
        let mut compose_services = Vec::new();
        for cand in compose_candidates {
            let full = project_path.join(cand);
            if full.exists() {
                compose_file = Some(cand.to_string());
                if let Ok(c) = fs::read_to_string(&full) {
                    compose_services = parse_compose_services(&c);
                    compose_content = c;
                }
                break;
            }
        }

        let has_docker_compose = compose_file.is_some();
        let env = parse_env_file(&project_path.join(".env"));
        let pkg_json = read_package_json(&project_path);
        let is_self_app = is_self_project_path(&project_path);
        let has_electron = pkg_json
            .as_ref()
            .map(|p| {
                p.get("dependencies")
                    .and_then(|d| d.get("electron"))
                    .is_some()
                    || p.get("devDependencies")
                        .and_then(|d| d.get("electron"))
                        .is_some()
            })
            .unwrap_or(false);
        let is_desktop_app = is_self_app || project_path.join("src-tauri").exists() || has_electron;

        let detected_urls = detect_urls_for_project(
            &name,
            &project_path,
            &env,
            &compose_content,
            pkg_json.as_ref(),
            is_desktop_app,
            &local_hosts,
        );
        let detected_server_command = detect_server_command(
            &name,
            &project_path,
            has_docker_compose,
            pkg_json.as_ref(),
            is_desktop_app,
        );
        let git_remote = detect_git_remote(&project_path);

        let name_lower = name.to_lowercase();
        let project_containers: Vec<_> = running_containers
            .iter()
            .filter(|c| {
                c.working_dir == path_str
                    || c.compose_project.to_lowercase() == name_lower
                    || c.name.to_lowercase().starts_with(&format!("{name_lower}_"))
                    || c.name.to_lowercase().starts_with(&format!("{name_lower}-"))
            })
            .cloned()
            .collect();

        let project_servers = running_servers_map
            .get(&name)
            .cloned()
            .unwrap_or_default();

        let config = build_default_config(
            has_docker_compose,
            &detected_urls,
            &detected_server_command,
            saved_configs.get(&name),
        );

        let is_running = !project_containers.is_empty() || !project_servers.is_empty();

        projects.push(ProjectInfo {
            name,
            path: path_str,
            git_remote,
            has_docker_compose,
            compose_file,
            compose_services,
            detected_urls,
            detected_server_command,
            is_self_app,
            running_containers: project_containers,
            running_servers: project_servers,
            is_running,
            config,
        });
    }

    projects.sort_by(|a, b| {
        let a_fav = a.config.favorite.unwrap_or(false);
        let b_fav = b.config.favorite.unwrap_or(false);
        b_fav
            .cmp(&a_fav)
            .then_with(|| {
                let a_act = a.is_running && !a.is_self_app;
                let b_act = b.is_running && !b.is_self_app;
                b_act.cmp(&a_act)
            })
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    projects
}
