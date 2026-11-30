mod config;
mod docker;
mod ide_browser;
mod launchers;
mod models;
mod scanner;
mod servers;
mod state;
mod ui;

use gtk4::gio::ApplicationFlags;
use gtk4::prelude::*;
use libadwaita as adw;
use std::time::Instant;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "--scan-check") {
        let start = Instant::now();
        let state = state::SharedState::new();
        let settings = config::load_settings();
        let projects = scanner::scan_projects(&state);
        let profiles = ide_browser::get_chrome_profiles();
        let elapsed = start.elapsed();

        println!(
            "Orchestrator Pure Rust (GTK4/libadwaita) — Scan completed in {:.1}ms",
            elapsed.as_secs_f64() * 1000.0
        );
        println!("Projects Root: {}", settings.projects_root);
        println!("Projects Found: {}", projects.len());
        println!("Browser Profiles: {}", profiles.len());
        for p in &projects {
            println!(
                "  - {:<24} fav={:<5} running={:<5} docker={:<5} self={:<5} urls={} srv={:?}",
                p.name,
                p.config.favorite.unwrap_or(false),
                p.is_running,
                p.has_docker_compose,
                p.is_self_app,
                p.detected_urls.len(),
                p.detected_server_command
            );
        }
        return;
    }

    let app = adw::Application::builder()
        .application_id("com.stone.orchestrator")
        .flags(ApplicationFlags::FLAGS_NONE)
        .build();

    app.connect_activate(|app| {
        ui::styles::install_css();
        let _controller = ui::AppController::build(app);
    });

    app.run();
}
