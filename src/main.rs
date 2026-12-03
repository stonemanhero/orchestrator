mod cli;
mod config;
mod docker;
mod ide_browser;
mod launchers;
mod models;
mod scanner;
mod servers;
mod state;
mod tui;
mod vpn;

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if cli::try_run_cli(&args) {
        return;
    }

    if let Err(e) = tui::run_tui() {
        eprintln!("Orchestrator TUI error: {e}");
        std::process::exit(1);
    }
}
