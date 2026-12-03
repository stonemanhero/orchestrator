use crate::config::{config_dir, load_settings};
use crate::ide_browser::get_chrome_profiles;
use crate::launchers::{
    open_in_browser, open_in_ide, open_in_terminal, open_ssh_session, stop_all_projects,
    stop_project, switch_project,
};
use crate::models::ProjectInfo;
use crate::scanner::scan_projects;
use crate::state::SharedState;
use std::time::Instant;

/// Handles non-interactive CLI subcommands. Returns `true` if a CLI command was handled
/// (meaning the process should exit instead of launching the TUI).
pub fn try_run_cli(args: &[String]) -> bool {
    if args.len() <= 1 {
        return false;
    }

    let cmd = args[1].as_str();
    match cmd {
        "-h" | "--help" | "help" => {
            print_help();
            true
        }
        "-v" | "--version" | "version" => {
            println!("orchestrator {} (Pure Rust TUI + CLI)", env!("CARGO_PKG_VERSION"));
            true
        }
        "--scan-check" => {
            run_scan_check();
            true
        }
        "ls" | "list" => {
            run_list(&args[2..]);
            true
        }
        "status" => {
            run_status();
            true
        }
        "up" | "activate" | "start" => {
            let Some(name) = args.get(2) else {
                eprintln!("Usage: orchestrator up <project>");
                std::process::exit(1);
            };
            run_activate(name);
            true
        }
        "stop" => {
            run_stop(args.get(2).map(String::as_str));
            true
        }
        "ide" => {
            let Some(name) = args.get(2) else {
                eprintln!("Usage: orchestrator ide <project>");
                std::process::exit(1);
            };
            run_ide(name);
            true
        }
        "browser" | "open" => {
            let Some(name) = args.get(2) else {
                eprintln!("Usage: orchestrator browser <project>");
                std::process::exit(1);
            };
            run_browser(name);
            true
        }
        "term" | "terminal" => {
            let Some(name) = args.get(2) else {
                eprintln!("Usage: orchestrator term <project> [service]");
                std::process::exit(1);
            };
            run_term(name, args.get(3).map(String::as_str));
            true
        }
        "ssh" => {
            let Some(name) = args.get(2) else {
                eprintln!("Usage: orchestrator ssh <project> [label]");
                std::process::exit(1);
            };
            run_ssh(name, args.get(3).map(String::as_str));
            true
        }
        "vpn" | "nordlayer" => {
            run_vpn(args.get(2).map(String::as_str), args.get(3).map(String::as_str));
            true
        }
        other => {
            eprintln!("Unknown command: '{other}'\n");
            print_help();
            std::process::exit(1);
        }
    }
}

pub fn print_help() {
    println!(
        r#"Orchestrator {} — Pure Rust Terminal UI & CLI Project Manager

USAGE:
  orchestrator                           Launch interactive Terminal UI (TUI)
  orchestrator ls [--fav|--running|--docker]  List discovered projects
  orchestrator up <project>              Activate a project (Docker/server/IDE/browser)
  orchestrator stop [project|--all]      Stop a project or all running projects
  orchestrator ide <project>             Open a project in its configured IDE
  orchestrator browser <project>         Open project URLs in its configured browser
  orchestrator term <project> [service]  Open host or Docker container terminal window
  orchestrator ssh <project> [label]     Open a saved SSH session in a new terminal window
  orchestrator vpn [status|start|stop]   Check, connect, or disconnect NordLayer VPN
  orchestrator status                    Show workspace, config paths, VPN, and active projects
  orchestrator --scan-check              Run project scan benchmark
  orchestrator --help                    Show this help message

TUI QUICK KEYS:
  ↑/↓ or j/k    Move selection         Enter         Manage project / Edit field
  /             Search projects        1-4           Filter (Favorites/All/Running/Docker)
  a             Activate / Stop        f             Toggle favorite
  i / b / t     Open IDE / Browser / Terminal        n             Project Notes
  v             NordLayer VPN toggle   l             Toggle Live Log Drawer
  s             Global Settings        r             Refresh scan
  h / ?         Full Help Overlay      q             Quit"#,
        env!("CARGO_PKG_VERSION")
    );
}

fn run_scan_check() {
    let start = Instant::now();
    let state = SharedState::new();
    let settings = load_settings();
    let projects = scan_projects(&state);
    let profiles = get_chrome_profiles();
    let elapsed = start.elapsed();

    println!(
        "Orchestrator TUI (Pure Rust) — Scan completed in {:.1}ms",
        elapsed.as_secs_f64() * 1000.0
    );
    println!("Projects Root: {}", settings.projects_root);
    println!("Projects Found: {}", projects.len());
    println!("Browser Profiles: {}", profiles.len());
    for p in &projects {
        println!(
            "  - {:<24} fav={:<5} running={:<5} docker={:<5} urls={} srv={:?}",
            p.name,
            p.config.favorite.unwrap_or(false),
            p.is_running,
            p.has_docker_compose,
            p.detected_urls.len(),
            p.detected_server_command
        );
    }
}

fn find_project<'a>(projects: &'a [ProjectInfo], query: &str) -> &'a ProjectInfo {
    if let Some(exact) = projects.iter().find(|p| p.name.eq_ignore_ascii_case(query)) {
        return exact;
    }
    let q = query.to_lowercase();
    let matches: Vec<&ProjectInfo> = projects
        .iter()
        .filter(|p| p.name.to_lowercase().contains(&q))
        .collect();
    if matches.len() == 1 {
        return matches[0];
    }
    if matches.is_empty() {
        eprintln!("Project '{query}' not found.");
    } else {
        eprintln!(
            "Ambiguous project '{query}'. Matches: {}",
            matches
                .iter()
                .map(|p| p.name.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
    std::process::exit(1);
}

fn run_list(flags: &[String]) {
    let state = SharedState::new();
    let mut projects = scan_projects(&state);

    let only_fav = flags.iter().any(|f| f == "--fav" || f == "-f");
    let only_running = flags.iter().any(|f| f == "--running" || f == "-r");
    let only_docker = flags.iter().any(|f| f == "--docker" || f == "-d");

    projects.retain(|p| {
        if only_fav && !p.config.favorite.unwrap_or(false) {
            return false;
        }
        if only_running && !p.is_running {
            return false;
        }
        if only_docker && !p.has_docker_compose {
            return false;
        }
        true
    });

    projects.sort_by(|a, b| {
        b.is_running
            .cmp(&a.is_running)
            .then_with(|| {
                b.config
                    .favorite
                    .unwrap_or(false)
                    .cmp(&a.config.favorite.unwrap_or(false))
            })
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    println!(
        "{:<2} {:<10} {:<26} {:<8} {}",
        "", "STATUS", "PROJECT", "DOCKER", "PRIMARY URL"
    );
    println!("{}", "-".repeat(78));
    for p in &projects {
        let fav = if p.config.favorite.unwrap_or(false) {
            "★"
        } else {
            " "
        };
        let status = if p.is_running { "● RUNNING" } else { "○ stopped" };
        let docker = if p.has_docker_compose {
            format!("{} svc", p.compose_services.len())
        } else {
            "-".to_string()
        };
        let url = p
            .config
            .urls
            .as_ref()
            .and_then(|u| u.first())
            .or_else(|| p.detected_urls.first())
            .map(String::as_str)
            .unwrap_or("-");
        println!("{fav:<2} {status:<10} {:<26} {docker:<8} {url}", p.name);
    }
    println!("\nTotal: {} projects", projects.len());
}

fn run_status() {
    let state = SharedState::new();
    let settings = load_settings();
    let projects = scan_projects(&state);
    let active: Vec<&ProjectInfo> = projects.iter().filter(|p| p.is_running).collect();

    let vpn = crate::vpn::get_nordlayer_status();
    println!("Orchestrator {} (TUI / CLI)", env!("CARGO_PKG_VERSION"));
    println!("Projects Root:  {}", settings.projects_root);
    println!("Config Dir:     {}", config_dir().display());
    println!("Default IDE:    {}", settings.ide);
    println!("Default Browser:{}", settings.browser);
    println!("Terminal:       {}", settings.terminal);
    let gw_display = if settings.nordlayer_gateway.trim().is_empty() {
        "(not set)"
    } else {
        settings.nordlayer_gateway.trim()
    };
    println!(
        "NordLayer VPN:  {} (gateway: {gw_display})",
        vpn.short_summary(),
    );
    println!("Total Projects: {}", projects.len());
    if active.is_empty() {
        println!("Active:         (none)");
    } else {
        println!(
            "Active ({}):     {}",
            active.len(),
            active
                .iter()
                .map(|p| p.name.as_str())
                .collect::<Vec<_>>()
                .join(", ")
        );
    }
}

fn run_activate(query: &str) {
    let state = SharedState::new();
    let projects = scan_projects(&state);
    let proj = find_project(&projects, query);
    println!("Activating '{}'...", proj.name);
    match switch_project(&state, &proj.name) {
        Ok(()) => {
            let (_, logs) = state.logs_snapshot();
            for l in logs {
                println!("  [{}] {}", l.timestamp, l.line);
            }
            println!("✓ Activated '{}'", proj.name);
        }
        Err(e) => {
            eprintln!("✗ Failed to activate '{}': {e}", proj.name);
            std::process::exit(1);
        }
    }
}

fn run_stop(target: Option<&str>) {
    let state = SharedState::new();
    match target {
        None | Some("--all") | Some("all") => {
            println!("Stopping all running projects...");
            stop_all_projects(&state);
            println!("✓ Stopped all running projects.");
        }
        Some(query) => {
            let projects = scan_projects(&state);
            let proj = find_project(&projects, query);
            println!("Stopping '{}'...", proj.name);
            match stop_project(&state, &proj.name) {
                crate::launchers::StopOutcome::Stopped => println!("✓ Stopped '{}'", proj.name),
                crate::launchers::StopOutcome::QuitSelfApp => {
                    println!("Orchestrator is the current process.")
                }
            }
        }
    }
}

fn run_ide(query: &str) {
    let state = SharedState::new();
    let projects = scan_projects(&state);
    let proj = find_project(&projects, query);
    open_in_ide(&state, &proj.name);
    println!("✓ Opened '{}' in IDE", proj.name);
}

fn run_browser(query: &str) {
    let state = SharedState::new();
    let projects = scan_projects(&state);
    let proj = find_project(&projects, query);
    let profile = proj.config.chrome_profile.as_deref().unwrap_or("Default");
    let urls = match proj.config.urls.as_ref() {
        Some(u) if !u.is_empty() => u.clone(),
        _ => proj.detected_urls.clone(),
    };
    if urls.is_empty() {
        eprintln!("No URLs configured or detected for '{}'.", proj.name);
        std::process::exit(1);
    }
    open_in_browser(&state, &proj.name, profile, &urls);
    println!("✓ Opened '{}' in browser", proj.name);
}

fn run_term(query: &str, service: Option<&str>) {
    let state = SharedState::new();
    let projects = scan_projects(&state);
    let proj = find_project(&projects, query);
    open_in_terminal(&state, &proj.name, service);
    if let Some(svc) = service {
        println!("✓ Opened container terminal for '{}/{}'", proj.name, svc);
    } else {
        println!("✓ Opened host terminal for '{}'", proj.name);
    }
}

fn run_ssh(query: &str, label: Option<&str>) {
    let state = SharedState::new();
    let projects = scan_projects(&state);
    let proj = find_project(&projects, query);
    let sessions = proj.config.ssh_sessions.clone().unwrap_or_default();
    if sessions.is_empty() {
        eprintln!(
            "No SSH sessions configured for '{}'. Add one inside the TUI (Manage -> SSH).",
            proj.name
        );
        std::process::exit(1);
    }
    let chosen = if let Some(lbl) = label {
        let q = lbl.to_lowercase();
        sessions
            .iter()
            .find(|s| {
                s.label
                    .as_deref()
                    .map(|l| l.to_lowercase().contains(&q))
                    .unwrap_or(false)
                    || s.command.to_lowercase().contains(&q)
            })
            .unwrap_or_else(|| {
                eprintln!("No SSH session matching '{lbl}' found for '{}'.", proj.name);
                std::process::exit(1);
            })
    } else {
        &sessions[0]
    };
    open_ssh_session(&state, &proj.name, chosen);
    println!(
        "✓ Launched SSH session '{}' in new terminal",
        chosen.label.as_deref().unwrap_or(&chosen.command)
    );
}

fn run_vpn(action: Option<&str>, gateway_arg: Option<&str>) {
    let state = SharedState::new();
    let settings = load_settings();
    match action.unwrap_or("status") {
        "status" | "st" => {
            let st = crate::vpn::get_nordlayer_status();
            println!("NordLayer VPN: {}", st.short_summary());
            if !st.raw.is_empty() {
                println!("{}", st.raw);
            }
        }
        "start" | "connect" | "up" | "c" => {
            let gw = gateway_arg
                .map(str::trim)
                .filter(|g| !g.is_empty())
                .unwrap_or_else(|| settings.nordlayer_gateway.trim());
            if gw.is_empty() {
                eprintln!("No NordLayer gateway configured.");
                eprintln!("Run 'orchestrator vpn start <gateway>' or set it in Settings (s -> Tools).");
                std::process::exit(1);
            }
            println!("Connecting NordLayer ({gw})...");
            match crate::vpn::connect_nordlayer(&state, gw) {
                Ok(st) => println!("✓ NordLayer: {}", st.short_summary()),
                Err(e) => {
                    eprintln!("✗ NordLayer connect failed: {e}");
                    std::process::exit(1);
                }
            }
        }
        "stop" | "disconnect" | "down" | "d" => {
            println!("Disconnecting NordLayer...");
            match crate::vpn::disconnect_nordlayer(&state) {
                Ok(st) => println!("✓ NordLayer: {}", st.short_summary()),
                Err(e) => {
                    eprintln!("✗ NordLayer disconnect failed: {e}");
                    std::process::exit(1);
                }
            }
        }
        other => {
            eprintln!("Unknown vpn action: '{other}'");
            eprintln!("Usage: orchestrator vpn [status|start [gateway]|stop]");
            std::process::exit(1);
        }
    }
}
