pub mod dialogs;
pub mod project_list;
pub mod project_manage;
pub mod styles;

use crate::config::{load_settings, save_project_config, save_settings};
use crate::docker::run_docker_service_command;
use crate::ide_browser::get_chrome_profiles;
use crate::launchers::{
    open_in_browser, open_in_ide, open_in_terminal, open_ssh_session, stop_all_projects,
    stop_project, switch_project, test_ssh_connection, StopOutcome,
};
use crate::models::{
    find_browser_option, find_ide_option, AppSettings, BrowserOptionInfo, ChromeProfile,
    FilterMode, IdeOptionInfo, LogStream, ProjectConfig, ProjectInfo, SshSessionConfig,
};
use crate::scanner::scan_projects;
use crate::state::SharedState;
use gtk4::gdk;
use gtk4::glib;
use gtk4::pango;
use gtk4::prelude::*;
use libadwaita as adw;
use libadwaita::prelude::*;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

fn clear_box(bx: &gtk4::Box) {
    while let Some(child) = bx.first_child() {
        bx.remove(&child);
    }
}

pub enum UiEvent {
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
        quit_app: bool,
    },
    StopAllFinished,
    ActionDone {
        key: String,
    },
    SshTestFinished {
        id: String,
        ok: bool,
        message: String,
    },
}

#[derive(Clone)]
struct SshTestState {
    testing: bool,
    ok: Option<bool>,
    message: Option<String>,
}

struct UiState {
    settings: AppSettings,
    projects: Vec<ProjectInfo>,
    chrome_profiles: Vec<ChromeProfile>,
    filter_mode: FilterMode,
    search: String,
    selected_project: Option<String>,
    active_manage_tab: String,
    scanning: bool,
    busy_project: Option<String>,
    stopping_all: bool,
    pending_actions: HashSet<String>,
    ssh_tests: HashMap<String, SshTestState>,
    show_logs: bool,
    last_logs_version: u64,
}

struct UiWidgets {
    window_title: adw::WindowTitle,
    toast_overlay: adw::ToastOverlay,
    back_btn: gtk4::Button,
    folder_btn: gtk4::Button,
    folder_lbl: gtk4::Label,
    active_box: gtk4::Box,
    active_lbl: gtk4::Label,
    stop_all_btn: gtk4::Button,
    log_toggle_btn: gtk4::ToggleButton,
    log_toggle_lbl: gtk4::Label,
    refresh_btn: gtk4::Button,
    refresh_icon_box: gtk4::Box,
    toolbar_box: gtk4::Box,
    filter_fav_btn: gtk4::Button,
    filter_all_btn: gtk4::Button,
    filter_run_btn: gtk4::Button,
    filter_dock_btn: gtk4::Button,
    content_box: gtk4::Box,
    log_revealer: gtk4::Revealer,
    log_procs_box: gtk4::Box,
    log_text_view: gtk4::TextView,
    log_scroll: gtk4::ScrolledWindow,
}

pub struct AppController {
    window: adw::ApplicationWindow,
    shared: SharedState,
    tx: mpsc::Sender<UiEvent>,
    state: RefCell<UiState>,
    widgets: RefCell<Option<UiWidgets>>,
}

impl AppController {
    pub fn build(app: &adw::Application) -> Rc<Self> {
        let window = adw::ApplicationWindow::builder()
            .application(app)
            .title("Orchestrator")
            .default_width(1220)
            .default_height(790)
            .build();

        let settings = load_settings();
        let (tx, rx) = mpsc::channel::<UiEvent>();
        let shared = SharedState::new();

        let ctrl = Rc::new(Self {
            window: window.clone(),
            shared,
            tx,
            state: RefCell::new(UiState {
                settings,
                projects: Vec::new(),
                chrome_profiles: Vec::new(),
                filter_mode: FilterMode::Favorites,
                search: String::new(),
                selected_project: None,
                active_manage_tab: "startup".to_string(),
                scanning: true,
                busy_project: None,
                stopping_all: false,
                pending_actions: HashSet::new(),
                ssh_tests: HashMap::new(),
                show_logs: false,
                last_logs_version: 0,
            }),
            widgets: RefCell::new(None),
        });

        ctrl.init_ui();
        ctrl.start_event_loop(rx);
        ctrl.trigger_scan();
        ctrl.sync_visibility_and_render();

        window.present();
        ctrl
    }

    fn init_ui(self: &Rc<Self>) {
        let toolbar_view = adw::ToolbarView::new();

        // =====================================================================
        // NATIVE UBUNTU 26.04 ADW HEADER BAR
        // =====================================================================
        let header_bar = adw::HeaderBar::new();
        let window_title = adw::WindowTitle::new("Orchestrator", "Scanning...");
        header_bar.set_title_widget(Some(&window_title));

        // Left: Back button (Manage view) + Workspace Folder button (List view)
        let back_btn = gtk4::Button::new();
        let back_inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 5);
        back_inner.append(&gtk4::Image::from_icon_name("go-previous-symbolic"));
        back_inner.append(&gtk4::Label::new(Some("Projects")));
        back_btn.set_child(Some(&back_inner));
        {
            let c = self.clone();
            back_btn.connect_clicked(move |_| c.select_project(None));
        }
        header_bar.pack_start(&back_btn);

        let folder_btn = gtk4::Button::new();
        folder_btn.set_tooltip_text(Some("Change Projects Directory"));
        let folder_inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
        folder_inner.append(&gtk4::Image::from_icon_name("folder-open-symbolic"));
        let folder_lbl = gtk4::Label::new(Some(&self.state.borrow().settings.projects_root));
        folder_lbl.set_ellipsize(pango::EllipsizeMode::Start);
        folder_lbl.set_max_width_chars(24);
        folder_lbl.add_css_class("monospace");
        folder_inner.append(&folder_lbl);
        folder_btn.set_child(Some(&folder_inner));
        {
            let c = self.clone();
            folder_btn.connect_clicked(move |_| c.open_settings_dialog());
        }
        header_bar.pack_start(&folder_btn);

        // Right controls (packed from right to left)
        let about_btn = gtk4::Button::from_icon_name("help-about-symbolic");
        about_btn.set_tooltip_text(Some("About Orchestrator"));
        {
            let c = self.clone();
            about_btn.connect_clicked(move |_| {
                let st = c.state.borrow();
                dialogs::show_about_dialog(&c.window, &st.settings.projects_root, st.projects.len());
            });
        }
        header_bar.pack_end(&about_btn);

        let settings_btn = gtk4::Button::from_icon_name("emblem-system-symbolic");
        settings_btn.set_tooltip_text(Some("Settings"));
        {
            let c = self.clone();
            settings_btn.connect_clicked(move |_| c.open_settings_dialog());
        }
        header_bar.pack_end(&settings_btn);

        let refresh_btn = gtk4::Button::new();
        refresh_btn.set_tooltip_text(Some("Refresh projects and running status"));
        let refresh_icon_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
        refresh_icon_box.append(&gtk4::Image::from_icon_name("view-refresh-symbolic"));
        refresh_btn.set_child(Some(&refresh_icon_box));
        {
            let c = self.clone();
            refresh_btn.connect_clicked(move |_| c.trigger_scan());
        }
        header_bar.pack_end(&refresh_btn);

        let log_toggle_btn = gtk4::ToggleButton::new();
        log_toggle_btn.set_tooltip_text(Some("Toggle Live Log Drawer"));
        let log_inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 5);
        log_inner.append(&gtk4::Image::from_icon_name("utilities-terminal-symbolic"));
        let log_toggle_lbl = gtk4::Label::new(Some("Log"));
        log_inner.append(&log_toggle_lbl);
        log_toggle_btn.set_child(Some(&log_inner));
        {
            let c = self.clone();
            log_toggle_btn.connect_toggled(move |tb| {
                c.set_show_logs(tb.is_active());
            });
        }
        header_bar.pack_end(&log_toggle_btn);

        // Active banner: "Active: <project_name>" + "Stop All"
        let active_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
        active_box.set_valign(gtk4::Align::Center);
        active_box.add_css_class("active-banner");
        let active_dot = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
        active_dot.set_size_request(8, 8);
        active_dot.set_halign(gtk4::Align::Center);
        active_dot.set_valign(gtk4::Align::Center);
        active_dot.add_css_class("status-dot");
        active_dot.add_css_class("status-dot-running");
        let active_lbl = gtk4::Label::new(Some("Active:"));
        active_lbl.set_valign(gtk4::Align::Center);
        active_lbl.set_ellipsize(pango::EllipsizeMode::End);
        active_lbl.set_max_width_chars(28);
        let stop_all_btn = gtk4::Button::with_label("Stop All");
        stop_all_btn.set_valign(gtk4::Align::Center);
        stop_all_btn.add_css_class("destructive-action");
        stop_all_btn.add_css_class("compact-btn");
        {
            let c = self.clone();
            stop_all_btn.connect_clicked(move |_| c.request_stop_all());
        }
        active_box.append(&active_dot);
        active_box.append(&active_lbl);
        active_box.append(&stop_all_btn);
        header_bar.pack_end(&active_box);

        toolbar_view.add_top_bar(&header_bar);

        // =====================================================================
        // MAIN VERTICAL LAYOUT INSIDE ADW TOAST OVERLAY
        // =====================================================================
        let toast_overlay = adw::ToastOverlay::new();
        let root_vbox = gtk4::Box::new(gtk4::Orientation::Vertical, 0);

        // Search + Filter Toolbar (List view)
        let toolbar_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 14);
        toolbar_box.add_css_class("toolbar-bar");

        let search_entry = gtk4::SearchEntry::new();
        search_entry.set_placeholder_text(Some("Search projects by name, URL, or git remote..."));
        search_entry.set_hexpand(true);
        search_entry.set_valign(gtk4::Align::Center);
        {
            let c = self.clone();
            search_entry.connect_search_changed(move |se| {
                c.state.borrow_mut().search = se.text().to_string();
                c.render_content();
            });
        }
        toolbar_box.append(&search_entry);

        let filter_group = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
        filter_group.set_valign(gtk4::Align::Center);
        filter_group.add_css_class("linked");

        let filter_fav_btn = gtk4::Button::with_label("Favorites");
        let filter_all_btn = gtk4::Button::with_label("All");
        let filter_run_btn = gtk4::Button::with_label("Running (0)");
        let filter_dock_btn = gtk4::Button::with_label("Docker");

        for (btn, mode) in [
            (&filter_fav_btn, FilterMode::Favorites),
            (&filter_all_btn, FilterMode::All),
            (&filter_run_btn, FilterMode::Running),
            (&filter_dock_btn, FilterMode::Docker),
        ] {
            let c = self.clone();
            btn.connect_clicked(move |_| c.set_filter_mode(mode));
            filter_group.append(btn);
        }
        toolbar_box.append(&filter_group);
        root_vbox.append(&toolbar_box);

        // Content area (Project List OR Project Manage)
        let content_box = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
        content_box.set_vexpand(true);
        root_vbox.append(&content_box);

        // =====================================================================
        // COLLAPSIBLE BOTTOM LOG DRAWER (0px height when hidden)
        // =====================================================================
        let log_revealer = gtk4::Revealer::builder()
            .transition_type(gtk4::RevealerTransitionType::SlideUp)
            .transition_duration(180)
            .reveal_child(false)
            .vexpand(false)
            .visible(false)
            .build();

        let log_drawer = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
        log_drawer.add_css_class("log-drawer");
        log_drawer.set_vexpand(false);
        log_drawer.set_size_request(-1, 240);

        let log_hdr = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
        log_hdr.add_css_class("log-drawer-header");

        let log_title = gtk4::Label::new(Some("LOG"));
        log_title.set_valign(gtk4::Align::Center);
        log_title.add_css_class("section-title");
        log_hdr.append(&log_title);

        let log_procs_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
        log_procs_box.set_hexpand(true);
        log_procs_box.set_valign(gtk4::Align::Center);
        log_hdr.append(&log_procs_box);

        let clear_btn = gtk4::Button::with_label("Clear");
        clear_btn.add_css_class("compact-btn");
        {
            let c = self.clone();
            clear_btn.connect_clicked(move |_| {
                c.shared.clear_logs();
                c.refresh_log_drawer();
            });
        }
        let hide_btn = gtk4::Button::with_label("Hide");
        hide_btn.add_css_class("compact-btn");
        {
            let c = self.clone();
            hide_btn.connect_clicked(move |_| c.set_show_logs(false));
        }
        log_hdr.append(&clear_btn);
        log_hdr.append(&hide_btn);
        log_drawer.append(&log_hdr);

        let log_scroll = gtk4::ScrolledWindow::new();
        log_scroll.set_vexpand(true);
        log_scroll.set_policy(gtk4::PolicyType::Automatic, gtk4::PolicyType::Automatic);

        let log_text_view = gtk4::TextView::new();
        log_text_view.set_editable(false);
        log_text_view.set_cursor_visible(false);
        log_text_view.set_wrap_mode(gtk4::WrapMode::WordChar);
        log_text_view.set_left_margin(14);
        log_text_view.set_right_margin(14);
        log_text_view.set_top_margin(8);
        log_text_view.set_bottom_margin(10);
        log_text_view.add_css_class("log-view");
        log_scroll.set_child(Some(&log_text_view));
        log_drawer.append(&log_scroll);

        log_revealer.set_child(Some(&log_drawer));
        root_vbox.append(&log_revealer);

        toast_overlay.set_child(Some(&root_vbox));
        toolbar_view.set_content(Some(&toast_overlay));
        self.window.set_content(Some(&toolbar_view));

        // Escape key handler (back from manage / clear search)
        let key_ctrl = gtk4::EventControllerKey::new();
        {
            let c = self.clone();
            let se = search_entry.clone();
            key_ctrl.connect_key_pressed(move |_, key, _, _| {
                if key == gdk::Key::Escape {
                    let has_sel = c.state.borrow().selected_project.is_some();
                    if has_sel {
                        c.select_project(None);
                        return glib::Propagation::Stop;
                    }
                    if !se.text().is_empty() {
                        se.set_text("");
                        return glib::Propagation::Stop;
                    }
                }
                glib::Propagation::Proceed
            });
        }
        self.window.add_controller(key_ctrl);

        *self.widgets.borrow_mut() = Some(UiWidgets {
            window_title,
            toast_overlay,
            back_btn,
            folder_btn,
            folder_lbl,
            active_box,
            active_lbl,
            stop_all_btn,
            log_toggle_btn,
            log_toggle_lbl,
            refresh_btn,
            refresh_icon_box,
            toolbar_box,
            filter_fav_btn,
            filter_all_btn,
            filter_run_btn,
            filter_dock_btn,
            content_box,
            log_revealer,
            log_procs_box,
            log_text_view,
            log_scroll,
        });
    }

    fn start_event_loop(self: &Rc<Self>, rx: mpsc::Receiver<UiEvent>) {
        // Poll worker events & live logs smoothly every 50ms on GTK4 main loop
        {
            let c = self.clone();
            glib::timeout_add_local(Duration::from_millis(50), move || {
                let mut need_render = false;
                while let Ok(ev) = rx.try_recv() {
                    match ev {
                        UiEvent::ScanComplete { projects, profiles } => {
                            let mut st = c.state.borrow_mut();
                            st.projects = projects;
                            st.chrome_profiles = profiles;
                            st.scanning = false;
                            need_render = true;
                        }
                        UiEvent::ActivateFinished { project, result } => {
                            {
                                let mut st = c.state.borrow_mut();
                                st.busy_project = None;
                                st.pending_actions.remove(&format!("activate:{project}"));
                            }
                            if let Err(e) = result {
                                c.show_toast(&format!("Activate failed: {e}"));
                            }
                            c.trigger_scan();
                            need_render = true;
                        }
                        UiEvent::StopFinished { project, quit_app } => {
                            if quit_app {
                                c.window.close();
                                return glib::ControlFlow::Break;
                            }
                            {
                                let mut st = c.state.borrow_mut();
                                st.busy_project = None;
                                st.pending_actions.remove(&format!("stop:{project}"));
                            }
                            c.trigger_scan();
                            need_render = true;
                        }
                        UiEvent::StopAllFinished => {
                            c.state.borrow_mut().stopping_all = false;
                            c.trigger_scan();
                            need_render = true;
                        }
                        UiEvent::ActionDone { key } => {
                            c.state.borrow_mut().pending_actions.remove(&key);
                            need_render = true;
                        }
                        UiEvent::SshTestFinished { id, ok, message } => {
                            c.state.borrow_mut().ssh_tests.insert(
                                id,
                                SshTestState {
                                    testing: false,
                                    ok: Some(ok),
                                    message: Some(message),
                                },
                            );
                            need_render = true;
                        }
                    }
                }

                if need_render {
                    c.sync_visibility_and_render();
                }

                let cur_ver = c.shared.logs_version();
                if cur_ver != c.state.borrow().last_logs_version {
                    c.state.borrow_mut().last_logs_version = cur_ver;
                    c.refresh_log_drawer();
                    c.update_log_toggle_badge();
                }

                glib::ControlFlow::Continue
            });
        }

        // Background auto-refresh every 15 seconds when idle
        {
            let c = self.clone();
            glib::timeout_add_local(Duration::from_secs(15), move || {
                let st = c.state.borrow();
                let idle = !st.scanning && st.busy_project.is_none() && !st.stopping_all;
                drop(st);
                if idle {
                    c.trigger_scan();
                }
                glib::ControlFlow::Continue
            });
        }
    }

    // =========================================================================
    // STATE ACCESSORS
    // =========================================================================

    pub fn settings(&self) -> AppSettings {
        self.state.borrow().settings.clone()
    }

    pub fn chrome_profiles(&self) -> Vec<ChromeProfile> {
        self.state.borrow().chrome_profiles.clone()
    }

    pub fn filter_mode(&self) -> FilterMode {
        self.state.borrow().filter_mode
    }

    pub fn search_text(&self) -> String {
        self.state.borrow().search.clone()
    }

    pub fn is_any_busy(&self) -> bool {
        let st = self.state.borrow();
        st.busy_project.is_some() || st.stopping_all
    }

    pub fn busy_project(&self) -> Option<String> {
        self.state.borrow().busy_project.clone()
    }

    pub fn is_action_pending(&self, key: &str) -> bool {
        self.state.borrow().pending_actions.contains(key)
    }

    pub fn active_manage_tab(&self) -> String {
        self.state.borrow().active_manage_tab.clone()
    }

    pub fn ssh_test_status(&self, id: &str) -> Option<(bool, Option<bool>, Option<String>)> {
        self.state
            .borrow()
            .ssh_tests
            .get(id)
            .map(|s| (s.testing, s.ok, s.message.clone()))
    }

    pub fn clear_ssh_test_status(&self, id: &str) {
        self.state.borrow_mut().ssh_tests.remove(id);
    }

    pub fn get_project_ide_info(&self, proj: &ProjectInfo) -> IdeOptionInfo {
        let st = self.state.borrow();
        let val = proj
            .config
            .ide
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or(&st.settings.ide);
        find_ide_option(val)
    }

    pub fn get_project_browser_info(&self, proj: &ProjectInfo) -> BrowserOptionInfo {
        let st = self.state.borrow();
        let val = proj
            .config
            .browser
            .as_deref()
            .filter(|s| !s.is_empty())
            .unwrap_or(&st.settings.browser);
        find_browser_option(val)
    }

    pub fn get_switch_summary(&self, proj: &ProjectInfo) -> String {
        let ide = self.get_project_ide_info(proj);
        let browser = self.get_project_browser_info(proj);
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

    pub fn filtered_projects(&self) -> Vec<ProjectInfo> {
        let st = self.state.borrow();
        let q = st.search.trim().to_lowercase();
        let mut list: Vec<ProjectInfo> = st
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
                match st.filter_mode {
                    FilterMode::Favorites => p.config.favorite.unwrap_or(false),
                    FilterMode::All => true,
                    FilterMode::Running => p.is_running,
                    FilterMode::Docker => p.has_docker_compose,
                }
            })
            .cloned()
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

    // =========================================================================
    // USER ACTIONS & MUTATIONS
    // =========================================================================

    pub fn show_toast(&self, msg: &str) {
        if let Some(w) = self.widgets.borrow().as_ref() {
            let toast = adw::Toast::builder().title(msg).timeout(3).build();
            w.toast_overlay.add_toast(toast);
        }
    }

    pub fn set_filter_mode(self: &Rc<Self>, mode: FilterMode) {
        self.state.borrow_mut().filter_mode = mode;
        self.sync_visibility_and_render();
    }

    pub fn select_project(self: &Rc<Self>, name: Option<String>) {
        {
            let mut st = self.state.borrow_mut();
            if st.selected_project != name {
                st.active_manage_tab = "startup".to_string();
            }
            st.selected_project = name;
        }
        self.sync_visibility_and_render();
    }

    pub fn set_active_manage_tab(self: &Rc<Self>, tab: &str) {
        self.state.borrow_mut().active_manage_tab = tab.to_string();
        self.render_content();
    }

    pub fn set_show_logs(self: &Rc<Self>, show: bool) {
        self.state.borrow_mut().show_logs = show;
        if let Some(w) = self.widgets.borrow().as_ref() {
            if w.log_toggle_btn.is_active() != show {
                w.log_toggle_btn.set_active(show);
            }
            w.log_revealer.set_visible(show);
            w.log_revealer.set_reveal_child(show);
        }
        if show {
            self.refresh_log_drawer();
        }
    }

    pub fn trigger_scan(self: &Rc<Self>) {
        self.state.borrow_mut().scanning = true;
        self.update_header();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        thread::spawn(move || {
            let projects = scan_projects(&shared);
            let profiles = get_chrome_profiles();
            let _ = tx.send(UiEvent::ScanComplete { projects, profiles });
        });
    }

    pub fn toggle_favorite(self: &Rc<Self>, proj: &ProjectInfo) {
        let next = !proj.config.favorite.unwrap_or(false);
        self.update_project_config(&proj.name, |cfg| cfg.favorite = Some(next), None);
    }

    pub fn update_project_config(
        self: &Rc<Self>,
        project_name: &str,
        mutate: impl FnOnce(&mut ProjectConfig),
        toast: Option<&str>,
    ) {
        let updated_cfg = {
            let mut st = self.state.borrow_mut();
            if let Some(p) = st.projects.iter_mut().find(|p| p.name == project_name) {
                mutate(&mut p.config);
                Some(p.config.clone())
            } else {
                None
            }
        };

        if let Some(cfg) = updated_cfg {
            if let Err(e) = save_project_config(project_name, &cfg) {
                self.show_toast(&format!("Failed to save config: {e}"));
            } else if let Some(msg) = toast {
                self.show_toast(msg);
            }
        }
        self.sync_visibility_and_render();
    }

    pub fn activate_project(self: &Rc<Self>, project_name: &str) {
        {
            let mut st = self.state.borrow_mut();
            st.busy_project = Some(project_name.to_string());
            st.pending_actions.insert(format!("activate:{project_name}"));
        }
        self.set_show_logs(true);
        self.sync_visibility_and_render();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        thread::spawn(move || {
            let result = switch_project(&shared, &pname);
            let _ = tx.send(UiEvent::ActivateFinished {
                project: pname,
                result,
            });
        });
    }

    pub fn request_stop_project(self: &Rc<Self>, proj: &ProjectInfo) {
        let c = self.clone();
        let pname = proj.name.clone();
        dialogs::show_confirm_stop_one(&self.window, proj, move || {
            {
                let mut st = c.state.borrow_mut();
                st.busy_project = Some(pname.clone());
                st.pending_actions.insert(format!("stop:{pname}"));
            }
            c.set_show_logs(true);
            c.sync_visibility_and_render();

            let shared = c.shared.clone();
            let tx = c.tx.clone();
            let name_c = pname.clone();
            thread::spawn(move || {
                let outcome = stop_project(&shared, &name_c);
                let _ = tx.send(UiEvent::StopFinished {
                    project: name_c,
                    quit_app: matches!(outcome, StopOutcome::QuitSelfApp),
                });
            });
        });
    }

    pub fn request_stop_all(self: &Rc<Self>) {
        let names: Vec<String> = self
            .state
            .borrow()
            .projects
            .iter()
            .filter(|p| p.is_running && !p.is_self_app)
            .map(|p| p.name.clone())
            .collect();
        if names.is_empty() {
            return;
        }
        let c = self.clone();
        dialogs::show_confirm_stop_all(&self.window, &names, move || {
            c.state.borrow_mut().stopping_all = true;
            c.set_show_logs(true);
            c.sync_visibility_and_render();

            let shared = c.shared.clone();
            let tx = c.tx.clone();
            thread::spawn(move || {
                stop_all_projects(&shared);
                let _ = tx.send(UiEvent::StopAllFinished);
            });
        });
    }

    pub fn open_ide(self: &Rc<Self>, project_name: &str) {
        let key = format!("ide:{project_name}");
        self.state.borrow_mut().pending_actions.insert(key.clone());
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        thread::spawn(move || {
            open_in_ide(&shared, &pname);
            thread::sleep(Duration::from_millis(250));
            let _ = tx.send(UiEvent::ActionDone { key });
        });
    }

    pub fn open_browser(self: &Rc<Self>, proj: &ProjectInfo, custom_urls: Option<Vec<String>>) {
        let urls = match custom_urls {
            Some(u) if !u.is_empty() => u,
            _ => match proj.config.urls.as_ref() {
                Some(u) if !u.is_empty() => u.clone(),
                _ => proj.detected_urls.clone(),
            },
        };
        if urls.is_empty() {
            return;
        }
        let profile = proj
            .config
            .chrome_profile
            .clone()
            .unwrap_or_else(|| "Default".to_string());
        let key = format!("browser:{}", proj.name);
        self.state.borrow_mut().pending_actions.insert(key.clone());
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = proj.name.clone();
        thread::spawn(move || {
            open_in_browser(&shared, &pname, &profile, &urls);
            thread::sleep(Duration::from_millis(250));
            let _ = tx.send(UiEvent::ActionDone { key });
        });
    }

    pub fn open_terminal(self: &Rc<Self>, project_name: &str, service: Option<&str>) {
        let key = match service {
            Some(svc) => format!("terminal:{project_name}:{svc}"),
            None => format!("terminal:{project_name}"),
        };
        self.state.borrow_mut().pending_actions.insert(key.clone());
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let svc_owned = service.map(String::from);
        thread::spawn(move || {
            open_in_terminal(&shared, &pname, svc_owned.as_deref());
            thread::sleep(Duration::from_millis(250));
            let _ = tx.send(UiEvent::ActionDone { key });
        });
    }

    pub fn open_ssh(self: &Rc<Self>, project_name: &str, ssh: &SshSessionConfig, key: &str) {
        let k = key.to_string();
        self.state.borrow_mut().pending_actions.insert(k.clone());
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let sess = ssh.clone();
        thread::spawn(move || {
            open_ssh_session(&shared, &pname, &sess);
            thread::sleep(Duration::from_millis(250));
            let _ = tx.send(UiEvent::ActionDone { key: k });
        });
    }

    pub fn test_ssh(self: &Rc<Self>, project_name: &str, id: &str, ssh: &SshSessionConfig) {
        self.state.borrow_mut().ssh_tests.insert(
            id.to_string(),
            SshTestState {
                testing: true,
                ok: None,
                message: None,
            },
        );
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let sid = id.to_string();
        let sess = ssh.clone();
        thread::spawn(move || {
            let (ok, message) = test_ssh_connection(&shared, &pname, &sess);
            let _ = tx.send(UiEvent::SshTestFinished {
                id: sid,
                ok,
                message,
            });
        });
    }

    pub fn run_docker_command(self: &Rc<Self>, project_name: &str, service: &str, cmd: &str) {
        let key = format!("docker-cmd:{project_name}:{service}");
        self.state.borrow_mut().pending_actions.insert(key.clone());
        self.set_show_logs(true);
        self.render_content();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = project_name.to_string();
        let svc = service.to_string();
        let command = cmd.to_string();
        thread::spawn(move || {
            let _ = run_docker_service_command(&shared, &pname, &svc, &command);
            thread::sleep(Duration::from_millis(350));
            let _ = tx.send(UiEvent::ActionDone { key });
        });
    }

    pub fn open_notes_dialog(self: &Rc<Self>, proj: &ProjectInfo) {
        let current = proj.config.notes.as_deref().unwrap_or("");
        let c = self.clone();
        let pname = proj.name.clone();
        dialogs::show_notes_dialog(&self.window, &proj.name, current, move |updated| {
            let trimmed = updated.trim().to_string();
            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.notes = if trimmed.is_empty() {
                        None
                    } else {
                        Some(updated.clone())
                    };
                },
                Some("Saved project notes"),
            );
        });
    }

    pub fn open_settings_dialog(self: &Rc<Self>) {
        let current = self.settings();
        let c = self.clone();
        dialogs::show_settings_dialog(&self.window, &current, move |next| {
            match save_settings(&next) {
                Ok(saved) => {
                    c.state.borrow_mut().settings = saved;
                    c.show_toast("Settings saved");
                    c.trigger_scan();
                }
                Err(e) => {
                    c.show_toast(&format!("Settings error: {e}"));
                }
            }
        });
    }

    // =========================================================================
    // UI RENDERING HELPERS
    // =========================================================================

    fn sync_visibility_and_render(self: &Rc<Self>) {
        self.update_header();
        self.update_toolbar();
        self.render_content();
        self.update_log_toggle_badge();
        if self.state.borrow().show_logs {
            self.refresh_log_drawer();
        }
    }

    fn update_header(&self) {
        let w_guard = self.widgets.borrow();
        let Some(w) = w_guard.as_ref() else { return };
        let st = self.state.borrow();

        let is_manage = st.selected_project.is_some();
        w.back_btn.set_visible(is_manage);
        w.folder_btn.set_visible(!is_manage);
        w.folder_lbl.set_text(&st.settings.projects_root);

        if let Some(ref sel) = st.selected_project {
            w.window_title.set_subtitle(&format!("Managing: {sel}"));
        } else {
            w.window_title
                .set_subtitle(&format!("{} projects", st.projects.len()));
        }

        // Active projects excluding self-app
        let active_names: Vec<&str> = st
            .projects
            .iter()
            .filter(|p| p.is_running && !p.is_self_app)
            .map(|p| p.name.as_str())
            .collect();

        if active_names.is_empty() {
            w.active_box.set_visible(false);
        } else {
            w.active_lbl
                .set_text(&format!("Active: {}", active_names.join(", ")));
            w.stop_all_btn
                .set_sensitive(!st.stopping_all && st.busy_project.is_none());
            w.stop_all_btn.set_label(if st.stopping_all {
                "Stopping..."
            } else {
                "Stop All"
            });
            w.active_box.set_visible(true);
        }

        // Refresh button spinner
        clear_box(&w.refresh_icon_box);
        if st.scanning {
            let sp = gtk4::Spinner::new();
            sp.start();
            w.refresh_icon_box.append(&sp);
            w.refresh_btn.set_sensitive(false);
        } else {
            w.refresh_icon_box
                .append(&gtk4::Image::from_icon_name("view-refresh-symbolic"));
            w.refresh_btn.set_sensitive(true);
        }

        w.log_revealer.set_visible(st.show_logs);
        w.log_revealer.set_reveal_child(st.show_logs);
    }

    fn update_toolbar(&self) {
        let w_guard = self.widgets.borrow();
        let Some(w) = w_guard.as_ref() else { return };
        let st = self.state.borrow();

        w.toolbar_box.set_visible(st.selected_project.is_none());

        let fav_count = st
            .projects
            .iter()
            .filter(|p| p.config.favorite.unwrap_or(false))
            .count();
        let all_count = st.projects.len();
        let run_count = st.projects.iter().filter(|p| p.is_running).count();
        let dock_count = st.projects.iter().filter(|p| p.has_docker_compose).count();

        w.filter_fav_btn.set_label(&format!("Favorites ({fav_count})"));
        w.filter_all_btn.set_label(&format!("All ({all_count})"));
        w.filter_run_btn.set_label(&format!("Running ({run_count})"));
        w.filter_dock_btn.set_label(&format!("Docker ({dock_count})"));

        for (btn, mode) in [
            (&w.filter_fav_btn, FilterMode::Favorites),
            (&w.filter_all_btn, FilterMode::All),
            (&w.filter_run_btn, FilterMode::Running),
            (&w.filter_dock_btn, FilterMode::Docker),
        ] {
            if st.filter_mode == mode {
                btn.add_css_class("suggested-action");
            } else {
                btn.remove_css_class("suggested-action");
            }
        }
    }

    fn render_content(self: &Rc<Self>) {
        let content_box = {
            let w_guard = self.widgets.borrow();
            let Some(w) = w_guard.as_ref() else { return };
            w.content_box.clone()
        };

        clear_box(&content_box);

        let selected = {
            let st = self.state.borrow();
            st.selected_project.as_ref().and_then(|name| {
                st.projects.iter().find(|p| &p.name == name).cloned()
            })
        };

        let view = if let Some(proj) = selected {
            project_manage::build_project_manage_widget(self, &proj)
        } else {
            project_list::build_project_list_widget(self)
        };

        content_box.append(&view);
    }

    fn update_log_toggle_badge(&self) {
        let w_guard = self.widgets.borrow();
        let Some(w) = w_guard.as_ref() else { return };
        let running = self.shared.running_processes().len();
        if running > 0 {
            w.log_toggle_lbl.set_text(&format!("Log ({running})"));
        } else {
            w.log_toggle_lbl.set_text("Log");
        }
    }

    fn refresh_log_drawer(self: &Rc<Self>) {
        let (procs_box, text_view, scroll) = {
            let w_guard = self.widgets.borrow();
            let Some(w) = w_guard.as_ref() else { return };
            (
                w.log_procs_box.clone(),
                w.log_text_view.clone(),
                w.log_scroll.clone(),
            )
        };

        clear_box(&procs_box);
        for proc in self.shared.running_processes() {
            let chip = gtk4::Box::new(gtk4::Orientation::Horizontal, 5);
            chip.add_css_class("status-pill");
            chip.add_css_class("status-pill-active");
            let sp = gtk4::Spinner::new();
            sp.start();
            let lbl = gtk4::Label::new(Some(&format!("{}: {}", proc.project, proc.label)));
            let stop_b = gtk4::Button::with_label("×");
            stop_b.add_css_class("flat");
            stop_b.add_css_class("flat-icon-btn");
            stop_b.set_tooltip_text(Some("Stop this process"));
            {
                let shared = self.shared.clone();
                let pid = proc.id.clone();
                let c = self.clone();
                stop_b.connect_clicked(move |_| {
                    shared.kill_process_by_id(&pid);
                    c.trigger_scan();
                });
            }
            chip.append(&sp);
            chip.append(&lbl);
            chip.append(&stop_b);
            procs_box.append(&chip);
        }

        let (_, entries) = self.shared.logs_snapshot();
        let mut text = String::new();
        if entries.is_empty() {
            text.push_str(
                "No logs yet. Activate a project or run a command to stream live output here.",
            );
        } else {
            for e in &entries {
                let tag = match e.stream {
                    LogStream::Stdout => "OUT",
                    LogStream::Stderr => "ERR",
                    LogStream::System => "SYS",
                };
                text.push_str(&format!(
                    "[{}] [{}] [{}] {}\n",
                    e.timestamp, e.project, tag, e.line
                ));
            }
        }
        text_view.buffer().set_text(&text);
        let adj = scroll.vadjustment();
        glib::idle_add_local_once(move || {
            adj.set_value(adj.upper() - adj.page_size());
        });
    }
}
