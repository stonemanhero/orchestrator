use crate::config::{load_settings, save_project_config, save_settings};
use crate::docker::run_docker_service_command;
use crate::ide_browser::get_chrome_profiles;
use crate::launchers::{
    open_in_browser, open_in_ide, open_in_terminal, open_ssh_session, project_can_activate,
    project_has_web, stop_all_projects, stop_project, switch_project, test_ssh_connection,
};
use crate::models::{
    find_browser_option, find_ide_option, AppSettings, ChromeProfile, FilterMode, ProjectConfig,
    ProjectInfo, SshSessionConfig, BROWSER_OPTIONS, IDE_OPTIONS, TERMINAL_OPTIONS,
};
use crate::scanner::scan_projects;
use crate::state::SharedState;
use crate::vpn::{
    connect_nordlayer, disconnect_nordlayer, get_nordlayer_status, VpnState, VpnStatus,
};
use crossterm::event::{KeyCode, KeyEvent, KeyModifiers, MouseEvent, MouseEventKind};
use ratatui::layout::Rect;
use std::collections::HashMap;
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Screen {
    List,
    Manage(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ManageTab {
    Startup,
    Ide,
    Browser,
    Docker,
    Ssh,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SettingsTab {
    Tools,
    Startup,
    Workspace,
}

#[derive(Debug, Clone)]
pub struct SshTestState {
    pub testing: bool,
    pub ok: Option<bool>,
    pub message: Option<String>,
}

#[derive(Debug, Clone)]
pub enum TextInputTarget {
    ProjectServerCmd(String),
    ProjectCustomIde(String),
    ProjectCustomBrowser(String),
    ProjectAddUrl(String),
    DockerWpCli { project: String, service: String },
    GlobalCustomIde,
    GlobalCustomBrowser,
    GlobalCustomTerminal,
    GlobalNordLayerGateway,
    GlobalProjectsRoot,
}

#[derive(Debug, Clone)]
pub struct TextInputModal {
    pub title: String,
    pub label: String,
    pub value: String,
    pub cursor: usize,
    pub target: TextInputTarget,
}

#[derive(Debug, Clone)]
pub enum PickerTarget {
    ProjectIde(String),
    ProjectBrowser(String),
    ProjectChromeProfile(String),
    GlobalIde,
    GlobalBrowser,
    GlobalTerminal,
}

#[derive(Debug, Clone)]
pub struct PickerModal {
    pub title: String,
    pub items: Vec<(String, String)>, // (value, display_label)
    pub selected: usize,
    pub target: PickerTarget,
}

#[derive(Debug, Clone)]
pub struct AddSshModal {
    pub project: String,
    pub editing_id: Option<String>,
    pub label: String,
    pub command: String,
    pub password: String,
    pub active_field: usize, // 0=label, 1=command, 2=password
    pub show_password: bool,
}

#[derive(Debug, Clone)]
pub struct NotesModal {
    pub project: String,
    pub lines: Vec<String>,
    pub row: usize,
    pub col: usize,
}

#[derive(Debug, Clone)]
pub struct SettingsModalState {
    pub tab: SettingsTab,
    pub selected_row: usize,
}

#[derive(Debug, Clone)]
pub enum ConfirmAction {
    StopProject(Option<String>),
    ToggleVpn { disconnect: bool, gateway: String },
    ToggleFavorite { project: String, next: bool },
    Quit,
}

#[derive(Debug, Clone)]
pub enum Overlay {
    None,
    Settings(SettingsModalState),
    TextInput(TextInputModal),
    Picker(PickerModal),
    AddSsh(AddSshModal),
    Notes(NotesModal),
    Confirm(ConfirmAction),
    Help { scroll: u16 },
}

pub enum BgEvent {
    ScanComplete {
        projects: Vec<ProjectInfo>,
        profiles: Vec<ChromeProfile>,
    },
    ActivateFinished {
        project: String,
        result: Result<(), String>,
    },
    StopFinished {
        project: String,
    },
    StopAllFinished,
    DockerCmdFinished {
        project: String,
        service: String,
        ok: bool,
    },
    SshTestFinished {
        id: String,
        ok: bool,
        message: String,
    },
    VpnStatusUpdated(VpnStatus),
    VpnActionFinished {
        connecting: bool,
        result: Result<VpnStatus, String>,
    },
}

/// Request returned from key/mouse handling when the TUI needs the outer terminal loop
/// to temporarily suspend raw mode (e.g. to launch `$EDITOR` for Notes).
pub enum LoopAction {
    None,
    Quit,
    EditNotesExternal { project: String, initial: String },
}

pub struct App {
    pub shared: SharedState,
    pub settings: AppSettings,
    pub projects: Vec<ProjectInfo>,
    pub chrome_profiles: Vec<ChromeProfile>,

    pub screen: Screen,
    pub filter: FilterMode,
    pub search: String,
    pub search_focused: bool,
    pub list_selected: usize,
    pub list_scroll: usize,

    pub manage_tab: ManageTab,
    pub manage_row: usize,

    pub show_logs: bool,

    pub overlay: Overlay,
    /// When an inner modal (TextInput / Picker) was opened from Settings, return to Settings on close.
    pub return_to_settings: Option<SettingsModalState>,

    pub scanning: bool,
    pub busy_project: Option<String>,
    pub stopping_all: bool,
    pub ssh_tests: HashMap<String, SshTestState>,

    pub vpn: VpnStatus,
    pub vpn_busy: Option<&'static str>,

    pub toast: Option<(String, Instant)>,
    pub tick: u64,
    pub last_scan: Instant,

    /// Last rendered project table area (used for mouse clicking / scrolling)
    pub list_table_area: Rect,
    /// Last rendered SSH button hit regions on Manage screen: (rect, Some(session_id) or None for +Add)
    pub manage_ssh_buttons: Vec<(Rect, Option<String>)>,
    /// Last rendered NordLayer VPN badge area in the header (clickable to toggle)
    pub header_vpn_area: Rect,

    tx: Sender<BgEvent>,
    rx: Receiver<BgEvent>,
}

impl App {
    pub fn new() -> Self {
        let (tx, rx) = mpsc::channel();
        let settings = load_settings();
        let shared = SharedState::new();
        let mut app = Self {
            shared,
            settings,
            projects: Vec::new(),
            chrome_profiles: Vec::new(),
            screen: Screen::List,
            filter: FilterMode::Favorites,
            search: String::new(),
            search_focused: false,
            list_selected: 0,
            list_scroll: 0,
            manage_tab: ManageTab::Startup,
            manage_row: 0,
            show_logs: false,
            overlay: Overlay::None,
            return_to_settings: None,
            scanning: false,
            busy_project: None,
            stopping_all: false,
            ssh_tests: HashMap::new(),
            vpn: VpnStatus::default(),
            vpn_busy: None,
            toast: None,
            tick: 0,
            last_scan: Instant::now(),
            list_table_area: Rect::default(),
            manage_ssh_buttons: Vec::new(),
            header_vpn_area: Rect::default(),
            tx,
            rx,
        };
        app.trigger_scan();
        app.trigger_vpn_status();
        app
    }

    pub fn set_toast(&mut self, msg: impl Into<String>) {
        self.toast = Some((msg.into(), Instant::now() + Duration::from_secs(4)));
    }

    pub fn current_toast(&self) -> Option<&str> {
        self.toast
            .as_ref()
            .filter(|(_, exp)| Instant::now() < *exp)
            .map(|(m, _)| m.as_str())
    }

    pub fn spinner_char(&self) -> &'static str {
        const FRAMES: &[&str] = &["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
        FRAMES[(self.tick as usize) % FRAMES.len()]
    }

    pub fn trigger_vpn_status(&self) {
        let tx = self.tx.clone();
        thread::spawn(move || {
            let status = get_nordlayer_status();
            let _ = tx.send(BgEvent::VpnStatusUpdated(status));
        });
    }

    pub fn request_toggle_vpn(&mut self) {
        if self.vpn_busy.is_some() {
            self.set_toast("NordLayer action already in progress");
            return;
        }
        if self.vpn.state == VpnState::Unavailable {
            self.set_toast("nordlayer CLI not found in PATH");
            return;
        }

        let disconnect = matches!(self.vpn.state, VpnState::Connected | VpnState::Connecting);
        if disconnect {
            self.overlay = Overlay::Confirm(ConfirmAction::ToggleVpn {
                disconnect: true,
                gateway: self.vpn.gateway.clone().unwrap_or_default(),
            });
        } else {
            let gw = self.settings.nordlayer_gateway.trim().to_string();
            if gw.is_empty() {
                self.open_text_input(
                    "NordLayer Gateway",
                    "NordLayer gateway",
                    "",
                    TextInputTarget::GlobalNordLayerGateway,
                );
                return;
            }
            self.overlay = Overlay::Confirm(ConfirmAction::ToggleVpn {
                disconnect: false,
                gateway: gw,
            });
        }
    }

    pub fn request_toggle_favorite(&mut self, proj: &ProjectInfo) {
        let next = !proj.config.favorite.unwrap_or(false);
        self.overlay = Overlay::Confirm(ConfirmAction::ToggleFavorite {
            project: proj.name.clone(),
            next,
        });
    }

    pub fn toggle_vpn(&mut self) {
        if self.vpn_busy.is_some() {
            self.set_toast("NordLayer action already in progress");
            return;
        }
        if self.vpn.state == VpnState::Unavailable {
            self.set_toast("nordlayer CLI not found in PATH");
            return;
        }

        let disconnect = matches!(self.vpn.state, VpnState::Connected | VpnState::Connecting);
        let shared = self.shared.clone();
        let tx = self.tx.clone();

        if disconnect {
            self.vpn_busy = Some("Disconnecting");
            self.set_toast("Disconnecting NordLayer (nordlayer d)...");
            thread::spawn(move || {
                let result = disconnect_nordlayer(&shared);
                let _ = tx.send(BgEvent::VpnActionFinished {
                    connecting: false,
                    result,
                });
            });
        } else {
            let gw = self.settings.nordlayer_gateway.trim().to_string();
            if gw.is_empty() {
                self.open_text_input(
                    "NordLayer Gateway",
                    "NordLayer gateway",
                    "",
                    TextInputTarget::GlobalNordLayerGateway,
                );
                return;
            }
            self.vpn_busy = Some("Connecting");
            self.set_toast(format!("Connecting NordLayer ({gw})..."));
            thread::spawn(move || {
                let result = connect_nordlayer(&shared, &gw);
                let _ = tx.send(BgEvent::VpnActionFinished {
                    connecting: true,
                    result,
                });
            });
        }
    }

    pub fn trigger_scan(&mut self) {
        if self.scanning {
            return;
        }
        self.scanning = true;
        self.last_scan = Instant::now();
        let shared = self.shared.clone();
        let tx = self.tx.clone();
        thread::spawn(move || {
            let projects = scan_projects(&shared);
            let profiles = get_chrome_profiles();
            let _ = tx.send(BgEvent::ScanComplete { projects, profiles });
        });
        if self.vpn_busy.is_none() {
            self.trigger_vpn_status();
        }
    }

    pub fn on_tick(&mut self) {
        self.tick = self.tick.wrapping_add(1);
        if let Some((_, exp)) = &self.toast {
            if Instant::now() >= *exp {
                self.toast = None;
            }
        }

        while let Ok(ev) = self.rx.try_recv() {
            match ev {
                BgEvent::ScanComplete { projects, profiles } => {
                    self.scanning = false;
                    self.projects = projects;
                    self.chrome_profiles = profiles;
                    // Auto-switch from Favorites to All if user has no favorites yet
                    if self.filter == FilterMode::Favorites
                        && !self
                            .projects
                            .iter()
                            .any(|p| p.config.favorite.unwrap_or(false))
                        && !self.projects.is_empty()
                    {
                        self.filter = FilterMode::All;
                    }
                    self.clamp_list_selection();
                }
                BgEvent::ActivateFinished { project, result } => {
                    self.busy_project = None;
                    match result {
                        Ok(()) => self.set_toast(format!("Activated {project}")),
                        Err(e) => self.set_toast(format!("Activate failed: {e}")),
                    }
                    self.trigger_scan();
                }
                BgEvent::StopFinished { project } => {
                    self.busy_project = None;
                    self.set_toast(format!("Stopped {project}"));
                    self.trigger_scan();
                }
                BgEvent::StopAllFinished => {
                    self.stopping_all = false;
                    self.set_toast("Stopped all running projects");
                    self.trigger_scan();
                }
                BgEvent::DockerCmdFinished {
                    project,
                    service,
                    ok,
                } => {
                    self.busy_project = None;
                    if ok {
                        self.set_toast(format!("Command finished ({project}/{service})"));
                    } else {
                        self.set_toast(format!("Command failed ({project}/{service}) — see Logs"));
                    }
                }
                BgEvent::SshTestFinished { id, ok, message } => {
                    self.ssh_tests.insert(
                        id,
                        SshTestState {
                            testing: false,
                            ok: Some(ok),
                            message: Some(message),
                        },
                    );
                }
                BgEvent::VpnStatusUpdated(status) => {
                    self.vpn = status;
                }
                BgEvent::VpnActionFinished { connecting, result } => {
                    self.vpn_busy = None;
                    match result {
                        Ok(status) => {
                            let summary = status.short_summary();
                            self.vpn = status;
                            self.set_toast(format!("NordLayer: {summary}"));
                        }
                        Err(e) => {
                            let verb = if connecting { "connect" } else { "disconnect" };
                            self.set_toast(format!("NordLayer {verb} failed: {e}"));
                            self.trigger_vpn_status();
                        }
                    }
                }
            }
        }

        // Periodic background refresh every 15s when idle
        if !self.scanning
            && self.busy_project.is_none()
            && !self.stopping_all
            && self.last_scan.elapsed() >= Duration::from_secs(15)
        {
            self.trigger_scan();
        }
    }

    pub fn filtered_projects(&self) -> Vec<&ProjectInfo> {
        let q = self.search.trim().to_lowercase();
        let mut list: Vec<&ProjectInfo> = self
            .projects
            .iter()
            .filter(|p| {
                if !q.is_empty() {
                    let name_hit = p.name.to_lowercase().contains(&q);
                    let git_hit = p
                        .git_remote
                        .as_deref()
                        .map(|g| g.to_lowercase().contains(&q))
                        .unwrap_or(false);
                    let url_hit = p
                        .detected_urls
                        .iter()
                        .chain(p.config.urls.iter().flatten())
                        .any(|u| u.to_lowercase().contains(&q));
                    if !name_hit && !git_hit && !url_hit {
                        return false;
                    }
                }
                match self.filter {
                    FilterMode::Favorites => p.config.favorite.unwrap_or(false),
                    FilterMode::All => true,
                    FilterMode::Running => p.is_running,
                    FilterMode::Docker => p.has_docker_compose,
                }
            })
            .collect();

        list.sort_by(|a, b| {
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
        list
    }

    pub fn clamp_list_selection(&mut self) {
        let len = self.filtered_projects().len();
        if len == 0 {
            self.list_selected = 0;
            self.list_scroll = 0;
        } else if self.list_selected >= len {
            self.list_selected = len - 1;
        }
    }

    pub fn selected_list_project(&self) -> Option<ProjectInfo> {
        let list = self.filtered_projects();
        list.get(self.list_selected).map(|p| (*p).clone())
    }

    pub fn available_manage_tabs(&self, proj: &ProjectInfo) -> Vec<ManageTab> {
        let mut tabs = Vec::with_capacity(5);
        if proj.has_docker_compose {
            tabs.push(ManageTab::Docker);
        }
        tabs.push(ManageTab::Startup);
        tabs.push(ManageTab::Ide);
        tabs.push(ManageTab::Browser);
        tabs.push(ManageTab::Ssh);
        tabs
    }

    pub fn get_switch_summary(&self, proj: &ProjectInfo) -> String {
        let ide_val = proj
            .config
            .ide
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.settings.ide);
        let br_val = proj
            .config
            .browser
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.settings.browser);
        let ide = find_ide_option(ide_val);
        let browser = find_browser_option(br_val);

        let mut steps = Vec::new();
        if proj.has_docker_compose && proj.config.stop_others_on_switch.unwrap_or(false) {
            steps.push("Stop others".to_string());
        }
        if proj.has_docker_compose && proj.config.start_docker_on_switch.unwrap_or(false) {
            steps.push("Start Docker".to_string());
        }
        let srv = proj
            .config
            .server_command
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .unwrap_or(proj.detected_server_command.as_str())
            .trim();
        if !srv.is_empty() {
            steps.push(format!("Run `{srv}`"));
        }
        if proj.config.open_php_storm_on_switch.unwrap_or(true) {
            steps.push(format!("Open {}", ide.short_label));
        }
        if proj.config.open_chrome_on_switch.unwrap_or(false)
            && proj.config.browser.as_deref() != Some("none")
        {
            steps.push(format!("Open {}", browser.short_label));
        }
        if steps.is_empty() {
            "No startup actions configured".to_string()
        } else {
            steps.join(" → ")
        }
    }

    pub fn update_project_config(
        &mut self,
        project_name: &str,
        mutate: impl FnOnce(&mut ProjectConfig),
        toast: Option<&str>,
    ) {
        let updated = if let Some(p) = self.projects.iter_mut().find(|p| p.name == project_name) {
            mutate(&mut p.config);
            Some(p.config.clone())
        } else {
            None
        };
        if let Some(cfg) = updated {
            match save_project_config(project_name, &cfg) {
                Ok(()) => {
                    if let Some(msg) = toast {
                        self.set_toast(msg);
                    }
                }
                Err(e) => self.set_toast(format!("Save failed: {e}")),
            }
        }
    }

    pub fn save_global_settings(
        &mut self,
        mutate: impl FnOnce(&mut AppSettings),
        toast: Option<&str>,
        rescan: bool,
    ) {
        let mut next = self.settings.clone();
        mutate(&mut next);
        match save_settings(&next) {
            Ok(saved) => {
                self.settings = saved;
                if let Some(msg) = toast {
                    self.set_toast(msg);
                }
                if rescan {
                    self.trigger_scan();
                }
            }
            Err(e) => self.set_toast(format!("Settings error: {e}")),
        }
    }

    // =========================================================================
    // BACKGROUND ACTIONS
    // =========================================================================

    pub fn activate_project(&mut self, project_name: &str) {
        if self.busy_project.is_some() || self.stopping_all {
            self.set_toast("Another action is already in progress");
            return;
        }
        self.busy_project = Some(project_name.to_string());
        self.show_logs = true;
        self.set_toast(format!("Activating {project_name}..."));

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        thread::spawn(move || {
            let result = switch_project(&shared, &pname);
            let _ = tx.send(BgEvent::ActivateFinished {
                project: pname,
                result,
            });
        });
    }

    pub fn confirm_stop_project(&mut self, project_name: String) {
        if self.busy_project.is_some() || self.stopping_all {
            self.set_toast("Another action is already in progress");
            return;
        }
        self.busy_project = Some(project_name.clone());
        self.show_logs = true;
        self.set_toast(format!("Stopping {project_name}..."));

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        thread::spawn(move || {
            let _ = stop_project(&shared, &project_name);
            let _ = tx.send(BgEvent::StopFinished {
                project: project_name,
            });
        });
    }

    pub fn confirm_stop_all(&mut self) {
        if self.busy_project.is_some() || self.stopping_all {
            self.set_toast("Another action is already in progress");
            return;
        }
        self.stopping_all = true;
        self.show_logs = true;
        self.set_toast("Stopping all running projects...");

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        thread::spawn(move || {
            stop_all_projects(&shared);
            let _ = tx.send(BgEvent::StopAllFinished);
        });
    }

    pub fn launch_ide(&mut self, project_name: &str) {
        let shared = self.shared.clone();
        let pname = project_name.to_string();
        self.set_toast(format!("Opening {pname} in IDE..."));
        thread::spawn(move || {
            open_in_ide(&shared, &pname);
        });
    }

    pub fn launch_browser(&mut self, project_name: &str, url: Option<String>) {
        let Some(proj) = self.projects.iter().find(|p| p.name == project_name) else {
            return;
        };
        let profile = proj
            .config
            .chrome_profile
            .clone()
            .unwrap_or_else(|| "Default".to_string());
        let urls = if let Some(single) = url {
            vec![single]
        } else {
            match proj.config.urls.as_ref() {
                Some(u) if !u.is_empty() => u.clone(),
                _ => proj.detected_urls.clone(),
            }
        };
        if urls.is_empty() {
            self.set_toast("No URL configured for this project");
            return;
        }
        let shared = self.shared.clone();
        let pname = project_name.to_string();
        self.set_toast(format!("Opening {pname} in browser..."));
        thread::spawn(move || {
            open_in_browser(&shared, &pname, &profile, &urls);
        });
    }

    pub fn launch_terminal(&mut self, project_name: &str, service: Option<String>) {
        let shared = self.shared.clone();
        let pname = project_name.to_string();
        if let Some(ref s) = service {
            self.set_toast(format!("Opening container shell ({pname}/{s})..."));
        } else {
            self.set_toast(format!("Opening terminal for {pname}..."));
        }
        thread::spawn(move || {
            open_in_terminal(&shared, &pname, service.as_deref());
        });
    }

    pub fn launch_ssh(&mut self, project_name: &str, ssh: &SshSessionConfig) {
        let shared = self.shared.clone();
        let pname = project_name.to_string();
        let sess = ssh.clone();
        self.set_toast(format!(
            "Opening SSH ({}) in new terminal...",
            sess.label.as_deref().unwrap_or(&sess.command)
        ));
        thread::spawn(move || {
            open_ssh_session(&shared, &pname, &sess);
        });
    }

    pub fn start_ssh_test(&mut self, project_name: &str, ssh: &SshSessionConfig) {
        self.ssh_tests.insert(
            ssh.id.clone(),
            SshTestState {
                testing: true,
                ok: None,
                message: None,
            },
        );
        self.set_toast("Testing SSH connection...");
        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let sess = ssh.clone();
        thread::spawn(move || {
            let (ok, message) = test_ssh_connection(&shared, &pname, &sess);
            let _ = tx.send(BgEvent::SshTestFinished {
                id: sess.id,
                ok,
                message,
            });
        });
    }

    pub fn run_docker_cmd(&mut self, project_name: &str, service: &str, cmd_args: &str) {
        self.busy_project = Some(project_name.to_string());
        self.show_logs = true;
        self.set_toast(format!("Running command in {project_name}/{service}..."));
        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let svc = service.to_string();
        let args = cmd_args.to_string();
        thread::spawn(move || {
            let _ = run_docker_service_command(&shared, &pname, &svc, &args);
            let _ = tx.send(BgEvent::DockerCmdFinished {
                project: pname,
                service: svc,
                ok: true,
            });
        });
    }

    // =========================================================================
    // MODAL OPENERS
    // =========================================================================

    pub fn open_notes(&mut self, proj: &ProjectInfo) {
        let raw = proj.config.notes.clone().unwrap_or_default();
        let lines: Vec<String> = if raw.is_empty() {
            vec![String::new()]
        } else {
            raw.lines().map(String::from).collect()
        };
        let row = lines.len().saturating_sub(1);
        let col = lines.last().map(|l| l.chars().count()).unwrap_or(0);
        self.overlay = Overlay::Notes(NotesModal {
            project: proj.name.clone(),
            lines,
            row,
            col,
        });
    }

    pub fn open_text_input(
        &mut self,
        title: impl Into<String>,
        label: impl Into<String>,
        initial: impl Into<String>,
        target: TextInputTarget,
    ) {
        let value = initial.into();
        let cursor = value.chars().count();
        self.overlay = Overlay::TextInput(TextInputModal {
            title: title.into(),
            label: label.into(),
            value,
            cursor,
            target,
        });
    }

    pub fn open_picker(
        &mut self,
        title: impl Into<String>,
        items: Vec<(String, String)>,
        current_value: &str,
        target: PickerTarget,
    ) {
        let selected = items
            .iter()
            .position(|(v, _)| v == current_value)
            .unwrap_or(0);
        self.overlay = Overlay::Picker(PickerModal {
            title: title.into(),
            items,
            selected,
            target,
        });
    }

    fn close_sub_overlay(&mut self) {
        if let Some(st) = self.return_to_settings.take() {
            self.overlay = Overlay::Settings(st);
        } else {
            self.overlay = Overlay::None;
        }
    }

    // =========================================================================
    // KEY & MOUSE DISPATCH
    // =========================================================================

    pub fn handle_key(&mut self, key: KeyEvent) -> LoopAction {
        if key.modifiers.contains(KeyModifiers::CONTROL) && key.code == KeyCode::Char('c') {
            return LoopAction::Quit;
        }

        // Dispatch to active overlay first
        match self.overlay.clone() {
            Overlay::None => {}
            Overlay::Help { scroll } => return self.handle_help_key(key, scroll),
            Overlay::Confirm(action) => return self.handle_confirm_key(key, action),
            Overlay::TextInput(modal) => return self.handle_text_input_key(key, modal),
            Overlay::Picker(modal) => return self.handle_picker_key(key, modal),
            Overlay::AddSsh(modal) => return self.handle_add_ssh_key(key, modal),
            Overlay::Notes(modal) => return self.handle_notes_key(key, modal),
            Overlay::Settings(st) => return self.handle_settings_key(key, st),
        }

        match self.screen.clone() {
            Screen::List => self.handle_list_key(key),
            Screen::Manage(pname) => self.handle_manage_key(key, &pname),
        }
    }

    pub fn handle_mouse(&mut self, mouse: MouseEvent) {
        if !matches!(self.overlay, Overlay::None) {
            return;
        }
        if matches!(mouse.kind, MouseEventKind::Down(_)) {
            let r = self.header_vpn_area;
            if r.width > 0
                && mouse.column >= r.x
                && mouse.column < r.x + r.width
                && mouse.row >= r.y
                && mouse.row < r.y + r.height
            {
                self.request_toggle_vpn();
                return;
            }
        }
        if let Screen::List = self.screen {
            match mouse.kind {
                MouseEventKind::ScrollDown => {
                    let len = self.filtered_projects().len();
                    if self.list_selected + 1 < len {
                        self.list_selected += 1;
                    }
                }
                MouseEventKind::ScrollUp => {
                    self.list_selected = self.list_selected.saturating_sub(1);
                }
                MouseEventKind::Down(_) => {
                    let area = self.list_table_area;
                    // Inside table rows (skip top border + header row = +2)
                    if mouse.column >= area.x
                        && mouse.column < area.x + area.width
                        && mouse.row >= area.y + 2
                        && mouse.row < area.y + area.height.saturating_sub(1)
                    {
                        let clicked_idx = self.list_scroll + (mouse.row - (area.y + 2)) as usize;
                        let len = self.filtered_projects().len();
                        if clicked_idx < len {
                            if self.list_selected == clicked_idx {
                                // Second click on same row opens Manage view
                                if let Some(proj) = self.selected_list_project() {
                                    self.enter_manage(&proj);
                                }
                            } else {
                                self.list_selected = clicked_idx;
                            }
                        }
                    }
                }
                _ => {}
            }
        } else if let Screen::Manage(pname) = self.screen.clone() {
            if matches!(mouse.kind, MouseEventKind::Down(_)) {
                let hit = self
                    .manage_ssh_buttons
                    .iter()
                    .find(|(rect, _)| {
                        mouse.column >= rect.x
                            && mouse.column < rect.x + rect.width
                            && mouse.row >= rect.y
                            && mouse.row < rect.y + rect.height
                    })
                    .map(|(_, target)| target.clone());

                if let Some(target) = hit {
                    match target {
                        Some(sid) => {
                            if let Some(sess) = self
                                .projects
                                .iter()
                                .find(|p| p.name == pname)
                                .and_then(|p| p.config.ssh_sessions.as_ref())
                                .and_then(|list| list.iter().find(|s| s.id == sid))
                                .cloned()
                            {
                                self.launch_ssh(&pname, &sess);
                            }
                        }
                        None => {
                            self.overlay = Overlay::AddSsh(AddSshModal {
                                project: pname,
                                editing_id: None,
                                label: String::new(),
                                command: String::new(),
                                password: String::new(),
                                active_field: 0,
                                show_password: false,
                            });
                        }
                    }
                }
            }
        }
    }

    fn enter_manage(&mut self, proj: &ProjectInfo) {
        self.screen = Screen::Manage(proj.name.clone());
        self.manage_tab = if proj.has_docker_compose {
            ManageTab::Docker
        } else {
            ManageTab::Startup
        };
        self.manage_row = 0;
        self.search_focused = false;
    }

    // =========================================================================
    // LIST SCREEN KEYS
    // =========================================================================

    fn handle_list_key(&mut self, key: KeyEvent) -> LoopAction {
        if self.search_focused {
            match key.code {
                KeyCode::Esc => {
                    self.search.clear();
                    self.search_focused = false;
                    self.clamp_list_selection();
                }
                KeyCode::Enter => {
                    self.search_focused = false;
                }
                KeyCode::Backspace => {
                    self.search.pop();
                    self.clamp_list_selection();
                }
                KeyCode::Char(c) => {
                    self.search.push(c);
                    self.clamp_list_selection();
                }
                _ => {}
            }
            return LoopAction::None;
        }

        match key.code {
            KeyCode::Char('q') => {
                self.overlay = Overlay::Confirm(ConfirmAction::Quit);
            }
            KeyCode::Char('h') | KeyCode::Char('?') => {
                self.overlay = Overlay::Help { scroll: 0 };
            }
            KeyCode::Char('/') => {
                self.search_focused = true;
            }
            KeyCode::Esc => {
                if !self.search.is_empty() {
                    self.search.clear();
                    self.clamp_list_selection();
                } else if self.show_logs {
                    self.show_logs = false;
                }
            }
            KeyCode::Char('1') => {
                self.filter = FilterMode::Favorites;
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::Char('2') => {
                self.filter = FilterMode::All;
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::Char('3') => {
                self.filter = FilterMode::Running;
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::Char('4') => {
                self.filter = FilterMode::Docker;
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::Tab => {
                self.filter = match self.filter {
                    FilterMode::Favorites => FilterMode::All,
                    FilterMode::All => FilterMode::Running,
                    FilterMode::Running => FilterMode::Docker,
                    FilterMode::Docker => FilterMode::Favorites,
                };
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::Down | KeyCode::Char('j') => {
                let len = self.filtered_projects().len();
                if self.list_selected + 1 < len {
                    self.list_selected += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.list_selected = self.list_selected.saturating_sub(1);
            }
            KeyCode::PageDown => {
                let len = self.filtered_projects().len();
                if len > 0 {
                    self.list_selected = (self.list_selected + 10).min(len - 1);
                }
            }
            KeyCode::PageUp => {
                self.list_selected = self.list_selected.saturating_sub(10);
            }
            KeyCode::Home | KeyCode::Char('g') => {
                self.list_selected = 0;
                self.list_scroll = 0;
            }
            KeyCode::End | KeyCode::Char('G') => {
                let len = self.filtered_projects().len();
                if len > 0 {
                    self.list_selected = len - 1;
                }
            }
            KeyCode::Enter => {
                if let Some(proj) = self.selected_list_project() {
                    self.enter_manage(&proj);
                }
            }
            KeyCode::Char('a') => {
                if let Some(proj) = self.selected_list_project() {
                    if proj.is_running {
                        self.overlay = Overlay::Confirm(ConfirmAction::StopProject(Some(proj.name)));
                    } else if project_can_activate(&proj) {
                        self.activate_project(&proj.name);
                    } else {
                        self.set_toast("No startup action configured for this project");
                    }
                }
            }
            KeyCode::Char('X') => {
                self.overlay = Overlay::Confirm(ConfirmAction::StopProject(None));
            }
            KeyCode::Char('f') => {
                if let Some(proj) = self.selected_list_project() {
                    self.request_toggle_favorite(&proj);
                }
            }
            KeyCode::Char('i') => {
                if let Some(proj) = self.selected_list_project() {
                    self.launch_ide(&proj.name);
                }
            }
            KeyCode::Char('b') => {
                if let Some(proj) = self.selected_list_project() {
                    if project_has_web(&proj) {
                        self.launch_browser(&proj.name, None);
                    } else {
                        self.set_toast("No URL configured for this project");
                    }
                }
            }
            KeyCode::Char('t') => {
                if let Some(proj) = self.selected_list_project() {
                    self.launch_terminal(&proj.name, None);
                }
            }
            KeyCode::Char('n') => {
                if let Some(proj) = self.selected_list_project() {
                    self.open_notes(&proj);
                }
            }
            KeyCode::Char('s') => {
                self.overlay = Overlay::Settings(SettingsModalState {
                    tab: SettingsTab::Tools,
                    selected_row: 0,
                });
            }
            KeyCode::Char('v') => {
                self.request_toggle_vpn();
            }
            KeyCode::Char('l') => {
                self.show_logs = !self.show_logs;
            }
            KeyCode::Char('c') if self.show_logs => {
                self.shared.clear_logs();
                self.set_toast("Logs cleared");
            }
            KeyCode::Char('r') => {
                self.trigger_scan();
                self.set_toast("Refreshing projects...");
            }
            _ => {}
        }
        LoopAction::None
    }

    // =========================================================================
    // MANAGE SCREEN KEYS
    // =========================================================================

    fn handle_manage_key(&mut self, key: KeyEvent, pname: &str) -> LoopAction {
        let Some(proj) = self.projects.iter().find(|p| p.name == pname).cloned() else {
            self.screen = Screen::List;
            return LoopAction::None;
        };
        let tabs = self.available_manage_tabs(&proj);
        if !tabs.contains(&self.manage_tab) {
            self.manage_tab = tabs[0];
            self.manage_row = 0;
        }

        match key.code {
            KeyCode::Esc | KeyCode::Backspace | KeyCode::Char('q') => {
                self.screen = Screen::List;
                return LoopAction::None;
            }
            KeyCode::Char('h') | KeyCode::Char('?') => {
                self.overlay = Overlay::Help { scroll: 0 };
                return LoopAction::None;
            }
            KeyCode::Char('v') => {
                self.request_toggle_vpn();
                return LoopAction::None;
            }
            KeyCode::Char('l') => {
                self.show_logs = !self.show_logs;
                return LoopAction::None;
            }
            KeyCode::Char('c') if self.show_logs && self.manage_tab != ManageTab::Ssh && self.manage_tab != ManageTab::Docker => {
                self.shared.clear_logs();
                self.set_toast("Logs cleared");
                return LoopAction::None;
            }
            KeyCode::Char('s') => {
                self.overlay = Overlay::Settings(SettingsModalState {
                    tab: SettingsTab::Tools,
                    selected_row: 0,
                });
                return LoopAction::None;
            }
            KeyCode::Char('r') => {
                self.trigger_scan();
                self.set_toast("Refreshing...");
                return LoopAction::None;
            }
            KeyCode::Char('f') => {
                self.request_toggle_favorite(&proj);
                return LoopAction::None;
            }
            KeyCode::Char('a') => {
                if proj.is_running {
                    self.overlay = Overlay::Confirm(ConfirmAction::StopProject(Some(proj.name)));
                } else if project_can_activate(&proj) {
                    self.activate_project(&proj.name);
                } else {
                    self.set_toast("No startup action configured");
                }
                return LoopAction::None;
            }
            KeyCode::Char('i') => {
                self.launch_ide(&proj.name);
                return LoopAction::None;
            }
            KeyCode::Char('b') => {
                if project_has_web(&proj) {
                    self.launch_browser(&proj.name, None);
                } else {
                    self.set_toast("No URL configured");
                }
                return LoopAction::None;
            }
            KeyCode::Char('t') => {
                self.launch_terminal(&proj.name, None);
                return LoopAction::None;
            }
            KeyCode::Char('n') => {
                self.open_notes(&proj);
                return LoopAction::None;
            }
            KeyCode::Tab => {
                let idx = tabs
                    .iter()
                    .position(|t| *t == self.manage_tab)
                    .unwrap_or(0);
                self.manage_tab = tabs[(idx + 1) % tabs.len()];
                self.manage_row = 0;
                return LoopAction::None;
            }
            KeyCode::BackTab => {
                let idx = tabs
                    .iter()
                    .position(|t| *t == self.manage_tab)
                    .unwrap_or(0);
                self.manage_tab = tabs[(idx + tabs.len() - 1) % tabs.len()];
                self.manage_row = 0;
                return LoopAction::None;
            }
            KeyCode::Char(d @ '1'..='5') => {
                let idx = (d as u8 - b'1') as usize;
                if let Some(&tab) = tabs.get(idx) {
                    self.manage_tab = tab;
                    self.manage_row = 0;
                }
                return LoopAction::None;
            }
            KeyCode::Char(d @ ('6'..='9' | '0')) => {
                let idx = if d == '0' { 4 } else { (d as u8 - b'6') as usize };
                if let Some(sess) = proj.config.ssh_sessions.as_ref().and_then(|v| v.get(idx)) {
                    self.launch_ssh(&proj.name, sess);
                }
                return LoopAction::None;
            }
            KeyCode::Char('S') => {
                self.overlay = Overlay::AddSsh(AddSshModal {
                    project: proj.name.clone(),
                    editing_id: None,
                    label: String::new(),
                    command: String::new(),
                    password: String::new(),
                    active_field: 0,
                    show_password: false,
                });
                return LoopAction::None;
            }
            _ => {}
        }

        // Per-tab row navigation & actions
        match self.manage_tab {
            ManageTab::Startup => self.handle_manage_startup_key(key, &proj),
            ManageTab::Ide => self.handle_manage_ide_key(key, &proj),
            ManageTab::Browser => self.handle_manage_browser_key(key, &proj),
            ManageTab::Docker => self.handle_manage_docker_key(key, &proj),
            ManageTab::Ssh => self.handle_manage_ssh_key(key, &proj),
        }

        LoopAction::None
    }

    fn handle_manage_startup_key(&mut self, key: KeyEvent, proj: &ProjectInfo) {
        let total_rows = if proj.has_docker_compose { 5 } else { 3 };
        if self.manage_row >= total_rows {
            self.manage_row = total_rows.saturating_sub(1);
        }
        match key.code {
            KeyCode::Down | KeyCode::Char('j') => {
                if self.manage_row + 1 < total_rows {
                    self.manage_row += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.manage_row = self.manage_row.saturating_sub(1);
            }
            KeyCode::Enter | KeyCode::Char(' ') => {
                let row_kind = if proj.has_docker_compose {
                    self.manage_row
                } else {
                    self.manage_row + 2
                };
                match row_kind {
                    0 => {
                        let next = !proj.config.stop_others_on_switch.unwrap_or(false);
                        self.update_project_config(
                            &proj.name,
                            |c| c.stop_others_on_switch = Some(next),
                            Some("Saved startup setting"),
                        );
                    }
                    1 => {
                        let next = !proj.config.start_docker_on_switch.unwrap_or(false);
                        self.update_project_config(
                            &proj.name,
                            |c| c.start_docker_on_switch = Some(next),
                            Some("Saved startup setting"),
                        );
                    }
                    2 => {
                        let next = !proj.config.open_php_storm_on_switch.unwrap_or(true);
                        self.update_project_config(
                            &proj.name,
                            |c| c.open_php_storm_on_switch = Some(next),
                            Some("Saved startup setting"),
                        );
                    }
                    3 => {
                        let next = !proj.config.open_chrome_on_switch.unwrap_or(false);
                        self.update_project_config(
                            &proj.name,
                            |c| c.open_chrome_on_switch = Some(next),
                            Some("Saved startup setting"),
                        );
                    }
                    4 => {
                        self.open_text_input(
                            "Server / App Command",
                            "Server command",
                            proj.config.server_command.as_deref().unwrap_or(""),
                            TextInputTarget::ProjectServerCmd(proj.name.clone()),
                        );
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }

    fn handle_manage_ide_key(&mut self, key: KeyEvent, proj: &ProjectInfo) {
        let total_rows = 2;
        if self.manage_row >= total_rows {
            self.manage_row = 0;
        }
        let global_opt = find_ide_option(&self.settings.ide);
        let mut items = vec![(
            String::new(),
            format!("Use Global Default ({})", global_opt.label),
        )];
        for opt in IDE_OPTIONS {
            items.push((opt.value.to_string(), opt.label.to_string()));
        }

        match key.code {
            KeyCode::Down | KeyCode::Char('j') => {
                if self.manage_row + 1 < total_rows {
                    self.manage_row += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.manage_row = self.manage_row.saturating_sub(1);
            }
            KeyCode::Left | KeyCode::Right if self.manage_row == 0 => {
                let cur = proj.config.ide.as_deref().unwrap_or("");
                let idx = items.iter().position(|(v, _)| v == cur).unwrap_or(0);
                let next_idx = if key.code == KeyCode::Right {
                    (idx + 1) % items.len()
                } else {
                    (idx + items.len() - 1) % items.len()
                };
                let next_val = items[next_idx].0.clone();
                self.update_project_config(
                    &proj.name,
                    |c| c.ide = if next_val.is_empty() { None } else { Some(next_val) },
                    Some("Saved Project IDE"),
                );
            }
            KeyCode::Enter => {
                if self.manage_row == 0 {
                    let cur = proj.config.ide.as_deref().unwrap_or("");
                    self.open_picker(
                        "Project IDE",
                        items,
                        cur,
                        PickerTarget::ProjectIde(proj.name.clone()),
                    );
                } else {
                    self.open_text_input(
                        "Custom IDE Command",
                        "Custom IDE command",
                        proj.config.ide_custom_command.as_deref().unwrap_or(""),
                        TextInputTarget::ProjectCustomIde(proj.name.clone()),
                    );
                }
            }
            _ => {}
        }
    }

    fn handle_manage_browser_key(&mut self, key: KeyEvent, proj: &ProjectInfo) {
        let urls = proj.config.urls.clone().unwrap_or_default();
        let total_rows = 3 + urls.len();
        if self.manage_row >= total_rows {
            self.manage_row = total_rows.saturating_sub(1);
        }

        let global_opt = find_browser_option(&self.settings.browser);
        let mut browser_items = vec![
            (
                String::new(),
                format!("Use Global Default ({})", global_opt.label),
            ),
            ("none".to_string(), "No Browser".to_string()),
        ];
        for opt in BROWSER_OPTIONS {
            browser_items.push((opt.value.to_string(), opt.label.to_string()));
        }

        let mut profile_items: Vec<(String, String)> = Vec::new();
        if self.chrome_profiles.is_empty() {
            profile_items.push(("Default".to_string(), "Default".to_string()));
        } else {
            for p in &self.chrome_profiles {
                let lbl = if p.user_name.is_empty() {
                    format!("{} ({})", p.name, p.directory)
                } else {
                    format!("{} — {} ({})", p.name, p.user_name, p.directory)
                };
                profile_items.push((p.directory.clone(), lbl));
            }
        }

        match key.code {
            KeyCode::Down | KeyCode::Char('j') => {
                if self.manage_row + 1 < total_rows {
                    self.manage_row += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.manage_row = self.manage_row.saturating_sub(1);
            }
            KeyCode::Char('+') | KeyCode::Char('u') => {
                self.open_text_input(
                    "Add Project URL",
                    "URL",
                    "",
                    TextInputTarget::ProjectAddUrl(proj.name.clone()),
                );
            }
            KeyCode::Char('d') if self.manage_row >= 3 => {
                let uidx = self.manage_row - 3;
                if uidx < urls.len() {
                    self.update_project_config(
                        &proj.name,
                        |c| {
                            if let Some(list) = c.urls.as_mut() {
                                if uidx < list.len() {
                                    list.remove(uidx);
                                }
                            }
                        },
                        Some("Removed URL"),
                    );
                }
            }
            KeyCode::Char('o') if self.manage_row >= 3 => {
                let uidx = self.manage_row - 3;
                if let Some(url) = urls.get(uidx) {
                    self.launch_browser(&proj.name, Some(url.clone()));
                }
            }
            KeyCode::Left | KeyCode::Right if self.manage_row == 0 => {
                let cur = proj.config.browser.as_deref().unwrap_or("");
                let idx = browser_items
                    .iter()
                    .position(|(v, _)| v == cur)
                    .unwrap_or(0);
                let next_idx = if key.code == KeyCode::Right {
                    (idx + 1) % browser_items.len()
                } else {
                    (idx + browser_items.len() - 1) % browser_items.len()
                };
                let next_val = browser_items[next_idx].0.clone();
                self.update_project_config(
                    &proj.name,
                    |c| {
                        c.browser = if next_val.is_empty() {
                            None
                        } else {
                            Some(next_val)
                        };
                    },
                    Some("Saved Project Browser"),
                );
            }
            KeyCode::Left | KeyCode::Right if self.manage_row == 1 => {
                let cur = proj.config.chrome_profile.as_deref().unwrap_or("Default");
                let idx = profile_items
                    .iter()
                    .position(|(v, _)| v == cur)
                    .unwrap_or(0);
                let next_idx = if key.code == KeyCode::Right {
                    (idx + 1) % profile_items.len()
                } else {
                    (idx + profile_items.len() - 1) % profile_items.len()
                };
                let next_val = profile_items[next_idx].0.clone();
                self.update_project_config(
                    &proj.name,
                    |c| c.chrome_profile = Some(next_val),
                    Some("Saved Browser Profile"),
                );
            }
            KeyCode::Enter => match self.manage_row {
                0 => {
                    let cur = proj.config.browser.as_deref().unwrap_or("");
                    self.open_picker(
                        "Project Browser",
                        browser_items,
                        cur,
                        PickerTarget::ProjectBrowser(proj.name.clone()),
                    );
                }
                1 => {
                    let cur = proj.config.chrome_profile.as_deref().unwrap_or("Default");
                    self.open_picker(
                        "Browser Profile",
                        profile_items,
                        cur,
                        PickerTarget::ProjectChromeProfile(proj.name.clone()),
                    );
                }
                2 => {
                    self.open_text_input(
                        "Custom Browser Command",
                        "Custom browser command",
                        proj.config.browser_custom_command.as_deref().unwrap_or(""),
                        TextInputTarget::ProjectCustomBrowser(proj.name.clone()),
                    );
                }
                r => {
                    let uidx = r - 3;
                    if let Some(url) = urls.get(uidx) {
                        self.launch_browser(&proj.name, Some(url.clone()));
                    }
                }
            },
            _ => {}
        }
    }

    fn handle_manage_docker_key(&mut self, key: KeyEvent, proj: &ProjectInfo) {
        let total = proj.compose_services.len();
        if total == 0 {
            return;
        }
        if self.manage_row >= total {
            self.manage_row = total - 1;
        }
        let svc = proj.compose_services[self.manage_row].clone();

        match key.code {
            KeyCode::Down | KeyCode::Char('j') => {
                if self.manage_row + 1 < total {
                    self.manage_row += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.manage_row = self.manage_row.saturating_sub(1);
            }
            KeyCode::Enter | KeyCode::Char('c') => {
                self.launch_terminal(&proj.name, Some(svc));
            }
            KeyCode::Char('w') => {
                self.open_text_input(
                    format!("Run Command in {svc}"),
                    "Command",
                    if svc.to_lowercase().contains("wp") {
                        "plugin list"
                    } else {
                        ""
                    },
                    TextInputTarget::DockerWpCli {
                        project: proj.name.clone(),
                        service: svc,
                    },
                );
            }
            _ => {}
        }
    }

    fn handle_manage_ssh_key(&mut self, key: KeyEvent, proj: &ProjectInfo) {
        let sessions = proj.config.ssh_sessions.clone().unwrap_or_default();
        if !sessions.is_empty() && self.manage_row >= sessions.len() {
            self.manage_row = sessions.len() - 1;
        }

        match key.code {
            KeyCode::Down | KeyCode::Char('j') => {
                if self.manage_row + 1 < sessions.len() {
                    self.manage_row += 1;
                }
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.manage_row = self.manage_row.saturating_sub(1);
            }
            KeyCode::Char('+') | KeyCode::Char('N') => {
                self.overlay = Overlay::AddSsh(AddSshModal {
                    project: proj.name.clone(),
                    editing_id: None,
                    label: String::new(),
                    command: String::new(),
                    password: String::new(),
                    active_field: 0,
                    show_password: false,
                });
            }
            KeyCode::Enter | KeyCode::Char('e') => {
                if let Some(sess) = sessions.get(self.manage_row) {
                    self.overlay = Overlay::AddSsh(AddSshModal {
                        project: proj.name.clone(),
                        editing_id: Some(sess.id.clone()),
                        label: sess.label.clone().unwrap_or_default(),
                        command: sess.command.clone(),
                        password: sess.password.clone().unwrap_or_default(),
                        active_field: 0,
                        show_password: false,
                    });
                } else {
                    self.overlay = Overlay::AddSsh(AddSshModal {
                        project: proj.name.clone(),
                        editing_id: None,
                        label: String::new(),
                        command: String::new(),
                        password: String::new(),
                        active_field: 0,
                        show_password: false,
                    });
                }
            }
            KeyCode::Char('c') => {
                if let Some(sess) = sessions.get(self.manage_row) {
                    self.launch_ssh(&proj.name, sess);
                }
            }
            KeyCode::Char('T') => {
                if let Some(sess) = sessions.get(self.manage_row) {
                    self.start_ssh_test(&proj.name, sess);
                }
            }
            KeyCode::Char('d') | KeyCode::Delete => {
                if let Some(sess) = sessions.get(self.manage_row) {
                    let sid = sess.id.clone();
                    self.ssh_tests.remove(&sid);
                    self.update_project_config(
                        &proj.name,
                        |c| {
                            if let Some(list) = c.ssh_sessions.as_mut() {
                                list.retain(|s| s.id != sid);
                            }
                        },
                        Some("Removed SSH session"),
                    );
                    let remaining = sessions.len().saturating_sub(1);
                    if remaining == 0 {
                        self.manage_row = 0;
                    } else if self.manage_row >= remaining {
                        self.manage_row = remaining - 1;
                    }
                }
            }
            _ => {}
        }
    }

    // =========================================================================
    // OVERLAY KEY HANDLERS
    // =========================================================================

    fn handle_help_key(&mut self, key: KeyEvent, scroll: u16) -> LoopAction {
        match key.code {
            KeyCode::Esc | KeyCode::Char('h') | KeyCode::Char('?') | KeyCode::Char('q') => {
                self.overlay = Overlay::None;
            }
            KeyCode::Down | KeyCode::Char('j') => {
                self.overlay = Overlay::Help {
                    scroll: scroll.saturating_add(1),
                };
            }
            KeyCode::Up | KeyCode::Char('k') => {
                self.overlay = Overlay::Help {
                    scroll: scroll.saturating_sub(1),
                };
            }
            KeyCode::PageDown => {
                self.overlay = Overlay::Help {
                    scroll: scroll.saturating_add(10),
                };
            }
            KeyCode::PageUp => {
                self.overlay = Overlay::Help {
                    scroll: scroll.saturating_sub(10),
                };
            }
            _ => {}
        }
        LoopAction::None
    }

    fn handle_confirm_key(&mut self, key: KeyEvent, action: ConfirmAction) -> LoopAction {
        match key.code {
            KeyCode::Char('y') | KeyCode::Char('Y') | KeyCode::Enter => {
                self.overlay = Overlay::None;
                match action {
                    ConfirmAction::StopProject(Some(pname)) => self.confirm_stop_project(pname),
                    ConfirmAction::StopProject(None) => self.confirm_stop_all(),
                    ConfirmAction::ToggleVpn { .. } => self.toggle_vpn(),
                    ConfirmAction::ToggleFavorite { project, next } => {
                        let msg = if next {
                            format!("Added {project} to Favorites")
                        } else {
                            format!("Removed {project} from Favorites")
                        };
                        self.update_project_config(
                            &project,
                            |cfg| cfg.favorite = Some(next),
                            Some(&msg),
                        );
                        self.clamp_list_selection();
                    }
                    ConfirmAction::Quit => return LoopAction::Quit,
                }
            }
            KeyCode::Char('n') | KeyCode::Char('N') | KeyCode::Esc => {
                self.overlay = Overlay::None;
            }
            _ => {}
        }
        LoopAction::None
    }

    fn handle_text_input_key(&mut self, key: KeyEvent, mut modal: TextInputModal) -> LoopAction {
        match key.code {
            KeyCode::Esc => {
                self.close_sub_overlay();
            }
            KeyCode::Enter => {
                let val = modal.value.trim().to_string();
                match modal.target {
                    TextInputTarget::ProjectServerCmd(pname) => {
                        self.update_project_config(
                            &pname,
                            |c| c.server_command = if val.is_empty() { None } else { Some(val) },
                            Some("Saved server command"),
                        );
                    }
                    TextInputTarget::ProjectCustomIde(pname) => {
                        self.update_project_config(
                            &pname,
                            |c| {
                                c.ide_custom_command = if val.is_empty() { None } else { Some(val) }
                            },
                            Some("Saved custom IDE command"),
                        );
                    }
                    TextInputTarget::ProjectCustomBrowser(pname) => {
                        self.update_project_config(
                            &pname,
                            |c| {
                                c.browser_custom_command =
                                    if val.is_empty() { None } else { Some(val) }
                            },
                            Some("Saved custom browser command"),
                        );
                    }
                    TextInputTarget::ProjectAddUrl(pname) => {
                        if !val.is_empty() {
                            self.update_project_config(
                                &pname,
                                |c| {
                                    c.urls.get_or_insert_with(Vec::new).push(val);
                                },
                                Some("Added URL"),
                            );
                        }
                    }
                    TextInputTarget::DockerWpCli { project, service } => {
                        if !val.is_empty() {
                            self.run_docker_cmd(&project, &service, &val);
                        }
                    }
                    TextInputTarget::GlobalCustomIde => {
                        self.save_global_settings(
                            |s| s.ide_custom_command = val,
                            Some("Saved custom IDE command"),
                            false,
                        );
                    }
                    TextInputTarget::GlobalCustomBrowser => {
                        self.save_global_settings(
                            |s| s.browser_custom_command = val,
                            Some("Saved custom browser command"),
                            false,
                        );
                    }
                    TextInputTarget::GlobalCustomTerminal => {
                        self.save_global_settings(
                            |s| s.terminal_custom_command = val,
                            Some("Saved custom terminal command"),
                            false,
                        );
                    }
                    TextInputTarget::GlobalNordLayerGateway => {
                        self.save_global_settings(
                            |s| s.nordlayer_gateway = val,
                            Some("Saved NordLayer gateway"),
                            false,
                        );
                    }
                    TextInputTarget::GlobalProjectsRoot => {
                        if !val.is_empty() {
                            self.save_global_settings(
                                |s| s.projects_root = val,
                                Some("Updated projects directory"),
                                true,
                            );
                        }
                    }
                }
                self.close_sub_overlay();
            }
            KeyCode::Left => {
                modal.cursor = modal.cursor.saturating_sub(1);
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::Right => {
                let len = modal.value.chars().count();
                if modal.cursor < len {
                    modal.cursor += 1;
                }
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::Home => {
                modal.cursor = 0;
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::End => {
                modal.cursor = modal.value.chars().count();
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::Backspace => {
                if modal.cursor > 0 {
                    let byte_idx = char_to_byte_idx(&modal.value, modal.cursor - 1);
                    modal.value.remove(byte_idx);
                    modal.cursor -= 1;
                }
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::Delete => {
                let len = modal.value.chars().count();
                if modal.cursor < len {
                    let byte_idx = char_to_byte_idx(&modal.value, modal.cursor);
                    modal.value.remove(byte_idx);
                }
                self.overlay = Overlay::TextInput(modal);
            }
            KeyCode::Char(c) => {
                let byte_idx = char_to_byte_idx(&modal.value, modal.cursor);
                modal.value.insert(byte_idx, c);
                modal.cursor += 1;
                self.overlay = Overlay::TextInput(modal);
            }
            _ => {
                self.overlay = Overlay::TextInput(modal);
            }
        }
        LoopAction::None
    }

    fn handle_picker_key(&mut self, key: KeyEvent, mut modal: PickerModal) -> LoopAction {
        match key.code {
            KeyCode::Esc => {
                self.close_sub_overlay();
            }
            KeyCode::Down | KeyCode::Char('j') => {
                if modal.selected + 1 < modal.items.len() {
                    modal.selected += 1;
                }
                self.overlay = Overlay::Picker(modal);
            }
            KeyCode::Up | KeyCode::Char('k') => {
                modal.selected = modal.selected.saturating_sub(1);
                self.overlay = Overlay::Picker(modal);
            }
            KeyCode::Enter => {
                if let Some((val, _)) = modal.items.get(modal.selected).cloned() {
                    match modal.target {
                        PickerTarget::ProjectIde(pname) => {
                            self.update_project_config(
                                &pname,
                                |c| c.ide = if val.is_empty() { None } else { Some(val) },
                                Some("Saved Project IDE"),
                            );
                        }
                        PickerTarget::ProjectBrowser(pname) => {
                            self.update_project_config(
                                &pname,
                                |c| c.browser = if val.is_empty() { None } else { Some(val) },
                                Some("Saved Project Browser"),
                            );
                        }
                        PickerTarget::ProjectChromeProfile(pname) => {
                            self.update_project_config(
                                &pname,
                                |c| c.chrome_profile = Some(val),
                                Some("Saved Browser Profile"),
                            );
                        }
                        PickerTarget::GlobalIde => {
                            self.save_global_settings(
                                |s| s.ide = val,
                                Some("Saved Default IDE"),
                                false,
                            );
                        }
                        PickerTarget::GlobalBrowser => {
                            self.save_global_settings(
                                |s| s.browser = val,
                                Some("Saved Default Browser"),
                                false,
                            );
                        }
                        PickerTarget::GlobalTerminal => {
                            self.save_global_settings(
                                |s| s.terminal = val,
                                Some("Saved Terminal Emulator"),
                                false,
                            );
                        }
                    }
                }
                self.close_sub_overlay();
            }
            _ => {
                self.overlay = Overlay::Picker(modal);
            }
        }
        LoopAction::None
    }

    fn handle_add_ssh_key(&mut self, key: KeyEvent, mut modal: AddSshModal) -> LoopAction {
        if key.modifiers.contains(KeyModifiers::CONTROL) {
            match key.code {
                KeyCode::Char('r') => {
                    modal.show_password = !modal.show_password;
                    self.overlay = Overlay::AddSsh(modal);
                    return LoopAction::None;
                }
                KeyCode::Char('u') => {
                    match modal.active_field {
                        0 => modal.label.clear(),
                        1 => modal.command.clear(),
                        _ => modal.password.clear(),
                    }
                    self.overlay = Overlay::AddSsh(modal);
                    return LoopAction::None;
                }
                KeyCode::Char('s') => {
                    return self.submit_add_ssh(modal);
                }
                _ => {}
            }
        }

        match key.code {
            KeyCode::Esc => {
                self.overlay = Overlay::None;
            }
            KeyCode::Tab | KeyCode::Down => {
                modal.active_field = (modal.active_field + 1) % 3;
                self.overlay = Overlay::AddSsh(modal);
            }
            KeyCode::BackTab | KeyCode::Up => {
                modal.active_field = (modal.active_field + 2) % 3;
                self.overlay = Overlay::AddSsh(modal);
            }
            KeyCode::Enter => {
                if modal.active_field < 2 {
                    modal.active_field += 1;
                    self.overlay = Overlay::AddSsh(modal);
                } else {
                    return self.submit_add_ssh(modal);
                }
            }
            KeyCode::Backspace => {
                match modal.active_field {
                    0 => {
                        modal.label.pop();
                    }
                    1 => {
                        modal.command.pop();
                    }
                    _ => {
                        modal.password.pop();
                    }
                }
                self.overlay = Overlay::AddSsh(modal);
            }
            KeyCode::Char(c) => {
                match modal.active_field {
                    0 => modal.label.push(c),
                    1 => modal.command.push(c),
                    _ => modal.password.push(c),
                }
                self.overlay = Overlay::AddSsh(modal);
            }
            _ => {
                self.overlay = Overlay::AddSsh(modal);
            }
        }
        LoopAction::None
    }

    fn submit_add_ssh(&mut self, modal: AddSshModal) -> LoopAction {
        let cmd = modal.command.trim().to_string();
        if cmd.is_empty() {
            self.set_toast("Please enter an SSH command");
            let mut m = modal;
            m.active_field = 1;
            self.overlay = Overlay::AddSsh(m);
            return LoopAction::None;
        }
        let lbl = modal.label.trim().to_string();
        let pwd = modal.password;
        let label = if lbl.is_empty() { None } else { Some(lbl) };
        let password = if pwd.is_empty() { None } else { Some(pwd) };

        if let Some(edit_id) = modal.editing_id {
            self.ssh_tests.remove(&edit_id);
            self.update_project_config(
                &modal.project,
                |c| {
                    if let Some(list) = c.ssh_sessions.as_mut() {
                        if let Some(existing) = list.iter_mut().find(|s| s.id == edit_id) {
                            existing.label = label;
                            existing.command = cmd;
                            existing.password = password;
                        }
                    }
                },
                Some("Updated SSH session"),
            );
        } else {
            let new_sess = SshSessionConfig {
                id: format!("ssh-{}", chrono::Utc::now().timestamp_millis()),
                label,
                command: cmd,
                password,
            };
            self.update_project_config(
                &modal.project,
                |c| {
                    c.ssh_sessions.get_or_insert_with(Vec::new).push(new_sess);
                },
                Some("Added SSH session"),
            );
        }
        self.overlay = Overlay::None;
        LoopAction::None
    }

    fn handle_notes_key(&mut self, key: KeyEvent, mut modal: NotesModal) -> LoopAction {
        if key.modifiers.contains(KeyModifiers::CONTROL) {
            match key.code {
                KeyCode::Char('s') => {
                    let text = modal.lines.join("\n").trim_end().to_string();
                    self.update_project_config(
                        &modal.project,
                        |c| c.notes = if text.is_empty() { None } else { Some(text) },
                        Some("Saved project notes"),
                    );
                    self.overlay = Overlay::None;
                    return LoopAction::None;
                }
                KeyCode::Char('e') => {
                    let initial = modal.lines.join("\n");
                    let project = modal.project.clone();
                    self.overlay = Overlay::None;
                    return LoopAction::EditNotesExternal { project, initial };
                }
                _ => {}
            }
        }

        match key.code {
            KeyCode::Esc => {
                self.overlay = Overlay::None;
            }
            KeyCode::Up => {
                if modal.row > 0 {
                    modal.row -= 1;
                    modal.col = modal.col.min(modal.lines[modal.row].chars().count());
                }
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Down => {
                if modal.row + 1 < modal.lines.len() {
                    modal.row += 1;
                    modal.col = modal.col.min(modal.lines[modal.row].chars().count());
                }
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Left => {
                if modal.col > 0 {
                    modal.col -= 1;
                } else if modal.row > 0 {
                    modal.row -= 1;
                    modal.col = modal.lines[modal.row].chars().count();
                }
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Right => {
                let len = modal.lines[modal.row].chars().count();
                if modal.col < len {
                    modal.col += 1;
                } else if modal.row + 1 < modal.lines.len() {
                    modal.row += 1;
                    modal.col = 0;
                }
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Enter => {
                let byte_idx = char_to_byte_idx(&modal.lines[modal.row], modal.col);
                let tail = modal.lines[modal.row].split_off(byte_idx);
                modal.row += 1;
                modal.col = 0;
                modal.lines.insert(modal.row, tail);
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Backspace => {
                if modal.col > 0 {
                    let byte_idx = char_to_byte_idx(&modal.lines[modal.row], modal.col - 1);
                    modal.lines[modal.row].remove(byte_idx);
                    modal.col -= 1;
                } else if modal.row > 0 {
                    let current = modal.lines.remove(modal.row);
                    modal.row -= 1;
                    modal.col = modal.lines[modal.row].chars().count();
                    modal.lines[modal.row].push_str(&current);
                }
                self.overlay = Overlay::Notes(modal);
            }
            KeyCode::Char(c) => {
                let byte_idx = char_to_byte_idx(&modal.lines[modal.row], modal.col);
                modal.lines[modal.row].insert(byte_idx, c);
                modal.col += 1;
                self.overlay = Overlay::Notes(modal);
            }
            _ => {
                self.overlay = Overlay::Notes(modal);
            }
        }
        LoopAction::None
    }

    fn handle_settings_key(&mut self, key: KeyEvent, mut st: SettingsModalState) -> LoopAction {
        let row_count = match st.tab {
            SettingsTab::Tools => 7,
            SettingsTab::Startup => 4,
            SettingsTab::Workspace => 1,
        };
        if st.selected_row >= row_count {
            st.selected_row = row_count - 1;
        }

        match key.code {
            KeyCode::Esc | KeyCode::Char('q') => {
                self.overlay = Overlay::None;
                return LoopAction::None;
            }
            KeyCode::Char('1') => {
                st.tab = SettingsTab::Tools;
                st.selected_row = 0;
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            KeyCode::Char('2') => {
                st.tab = SettingsTab::Startup;
                st.selected_row = 0;
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            KeyCode::Char('3') => {
                st.tab = SettingsTab::Workspace;
                st.selected_row = 0;
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            KeyCode::Tab => {
                st.tab = match st.tab {
                    SettingsTab::Tools => SettingsTab::Startup,
                    SettingsTab::Startup => SettingsTab::Workspace,
                    SettingsTab::Workspace => SettingsTab::Tools,
                };
                st.selected_row = 0;
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            KeyCode::Down | KeyCode::Char('j') => {
                if st.selected_row + 1 < row_count {
                    st.selected_row += 1;
                }
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            KeyCode::Up | KeyCode::Char('k') => {
                st.selected_row = st.selected_row.saturating_sub(1);
                self.overlay = Overlay::Settings(st);
                return LoopAction::None;
            }
            _ => {}
        }

        match st.tab {
            SettingsTab::Tools => match (st.selected_row, key.code) {
                (0, KeyCode::Left | KeyCode::Right) => {
                    let idx = IDE_OPTIONS
                        .iter()
                        .position(|o| o.value == self.settings.ide)
                        .unwrap_or(0);
                    let next = if key.code == KeyCode::Right {
                        (idx + 1) % IDE_OPTIONS.len()
                    } else {
                        (idx + IDE_OPTIONS.len() - 1) % IDE_OPTIONS.len()
                    };
                    let v = IDE_OPTIONS[next].value.to_string();
                    self.save_global_settings(|s| s.ide = v, Some("Saved Default IDE"), false);
                    self.overlay = Overlay::Settings(st);
                }
                (0, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let items = IDE_OPTIONS
                        .iter()
                        .map(|o| (o.value.to_string(), o.label.to_string()))
                        .collect();
                    let cur = self.settings.ide.clone();
                    self.open_picker("Default IDE", items, &cur, PickerTarget::GlobalIde);
                }
                (1, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let cur = self.settings.ide_custom_command.clone();
                    self.open_text_input(
                        "Custom IDE Command",
                        "Custom IDE command",
                        cur,
                        TextInputTarget::GlobalCustomIde,
                    );
                }
                (2, KeyCode::Left | KeyCode::Right) => {
                    let idx = BROWSER_OPTIONS
                        .iter()
                        .position(|o| o.value == self.settings.browser)
                        .unwrap_or(0);
                    let next = if key.code == KeyCode::Right {
                        (idx + 1) % BROWSER_OPTIONS.len()
                    } else {
                        (idx + BROWSER_OPTIONS.len() - 1) % BROWSER_OPTIONS.len()
                    };
                    let v = BROWSER_OPTIONS[next].value.to_string();
                    self.save_global_settings(
                        |s| s.browser = v,
                        Some("Saved Default Browser"),
                        false,
                    );
                    self.overlay = Overlay::Settings(st);
                }
                (2, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let items = BROWSER_OPTIONS
                        .iter()
                        .map(|o| (o.value.to_string(), o.label.to_string()))
                        .collect();
                    let cur = self.settings.browser.clone();
                    self.open_picker("Default Browser", items, &cur, PickerTarget::GlobalBrowser);
                }
                (3, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let cur = self.settings.browser_custom_command.clone();
                    self.open_text_input(
                        "Custom Browser Command",
                        "Custom browser command",
                        cur,
                        TextInputTarget::GlobalCustomBrowser,
                    );
                }
                (4, KeyCode::Left | KeyCode::Right) => {
                    let idx = TERMINAL_OPTIONS
                        .iter()
                        .position(|o| o.value == self.settings.terminal)
                        .unwrap_or(0);
                    let next = if key.code == KeyCode::Right {
                        (idx + 1) % TERMINAL_OPTIONS.len()
                    } else {
                        (idx + TERMINAL_OPTIONS.len() - 1) % TERMINAL_OPTIONS.len()
                    };
                    let v = TERMINAL_OPTIONS[next].value.to_string();
                    self.save_global_settings(
                        |s| s.terminal = v,
                        Some("Saved Terminal Emulator"),
                        false,
                    );
                    self.overlay = Overlay::Settings(st);
                }
                (4, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let items = TERMINAL_OPTIONS
                        .iter()
                        .map(|o| (o.value.to_string(), o.label.to_string()))
                        .collect();
                    let cur = self.settings.terminal.clone();
                    self.open_picker(
                        "Terminal Emulator",
                        items,
                        &cur,
                        PickerTarget::GlobalTerminal,
                    );
                }
                (5, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let cur = self.settings.terminal_custom_command.clone();
                    self.open_text_input(
                        "Custom Terminal Command",
                        "Custom terminal command",
                        cur,
                        TextInputTarget::GlobalCustomTerminal,
                    );
                }
                (6, KeyCode::Enter) => {
                    self.return_to_settings = Some(st);
                    let cur = self.settings.nordlayer_gateway.clone();
                    self.open_text_input(
                        "NordLayer Gateway",
                        "NordLayer gateway",
                        cur,
                        TextInputTarget::GlobalNordLayerGateway,
                    );
                }
                _ => {
                    self.overlay = Overlay::Settings(st);
                }
            },
            SettingsTab::Startup => {
                if matches!(key.code, KeyCode::Enter | KeyCode::Char(' ')) {
                    let row = st.selected_row;
                    self.save_global_settings(
                        |s| match row {
                            0 => {
                                s.default_startup.stop_others_on_switch =
                                    !s.default_startup.stop_others_on_switch
                            }
                            1 => {
                                s.default_startup.start_docker_on_switch =
                                    !s.default_startup.start_docker_on_switch
                            }
                            2 => {
                                s.default_startup.open_ide_on_switch =
                                    !s.default_startup.open_ide_on_switch
                            }
                            _ => {
                                s.default_startup.open_browser_on_switch =
                                    !s.default_startup.open_browser_on_switch
                            }
                        },
                        Some("Saved default startup setting"),
                        false,
                    );
                }
                self.overlay = Overlay::Settings(st);
            }
            SettingsTab::Workspace => {
                if key.code == KeyCode::Enter {
                    self.return_to_settings = Some(st);
                    let cur = self.settings.projects_root.clone();
                    self.open_text_input(
                        "Root Projects Directory",
                        "Projects directory",
                        cur,
                        TextInputTarget::GlobalProjectsRoot,
                    );
                } else {
                    self.overlay = Overlay::Settings(st);
                }
            }
        }
        LoopAction::None
    }
}

fn char_to_byte_idx(s: &str, char_idx: usize) -> usize {
    s.char_indices()
        .nth(char_idx)
        .map(|(b, _)| b)
        .unwrap_or(s.len())
}
