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
use gtk::gdk;
use gtk::glib;
use gtk::prelude::*;
use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::rc::Rc;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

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
    status_message: Option<String>,
}

struct UiWidgets {
    header_bar: gtk::HeaderBar,
    back_btn: gtk::Button,
    folder_btn: gtk::Button,
    folder_lbl: gtk::Label,
    active_box: gtk::Box,
    active_lbl: gtk::Label,
    stop_all_btn: gtk::Button,
    log_toggle_btn: gtk::ToggleButton,
    log_toggle_lbl: gtk::Label,
    refresh_btn: gtk::Button,
    refresh_icon_box: gtk::Box,
    toolbar_box: gtk::Box,
    filter_fav_btn: gtk::Button,
    filter_all_btn: gtk::Button,
    filter_run_btn: gtk::Button,
    filter_dock_btn: gtk::Button,
    status_bar: gtk::Box,
    status_lbl: gtk::Label,
    content_box: gtk::Box,
    log_drawer: gtk::Box,
    log_procs_box: gtk::Box,
    log_text_view: gtk::TextView,
    log_scroll: gtk::ScrolledWindow,
}

pub struct AppController {
    window: gtk::ApplicationWindow,
    shared: SharedState,
    tx: mpsc::Sender<UiEvent>,
    state: RefCell<UiState>,
    widgets: RefCell<Option<UiWidgets>>,
}

impl AppController {
    pub fn build(app: &gtk::Application) -> Rc<Self> {
        let window = gtk::ApplicationWindow::new(app);
        window.set_title("Orchestrator");
        window.set_default_size(1200, 780);
        window.set_position(gtk::WindowPosition::Center);

        if let Ok(pix) = gtk::gdk_pixbuf::Pixbuf::from_file("assets/icon.png") {
            window.set_icon(Some(&pix));
        } else if let Ok(exe) = std::env::current_exe() {
            if let Some(root) = exe.parent().and_then(|p| p.parent()).and_then(|p| p.parent()) {
                let candidate = root.join("assets/icon.png");
                if let Ok(pix) = gtk::gdk_pixbuf::Pixbuf::from_file(candidate) {
                    window.set_icon(Some(&pix));
                }
            }
        }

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
                status_message: None,
            }),
            widgets: RefCell::new(None),
        });

        ctrl.init_ui();
        ctrl.start_event_loop(rx);
        ctrl.trigger_scan();

        window.show_all();
        // Ensure initially hidden elements stay hidden after show_all
        ctrl.sync_visibility_and_render();

        ctrl
    }

    fn init_ui(self: &Rc<Self>) {
        // =====================================================================
        // NATIVE UBUNTU HEADER BAR
        // =====================================================================
        let header_bar = gtk::HeaderBar::new();
        header_bar.set_show_close_button(true);
        header_bar.set_title(Some("Orchestrator"));

        // Left: Back button (Manage view) + Workspace Folder button (List view)
        let back_btn = gtk::Button::new();
        let back_inner = gtk::Box::new(gtk::Orientation::Horizontal, 5);
        back_inner.pack_start(
            &gtk::Image::from_icon_name(Some("go-previous-symbolic"), gtk::IconSize::Menu),
            false,
            false,
            0,
        );
        back_inner.pack_start(&gtk::Label::new(Some("Projects")), false, false, 0);
        back_btn.add(&back_inner);
        {
            let c = self.clone();
            back_btn.connect_clicked(move |_| c.select_project(None));
        }
        header_bar.pack_start(&back_btn);

        let folder_btn = gtk::Button::new();
        folder_btn.set_tooltip_text(Some("Change Projects Directory"));
        let folder_inner = gtk::Box::new(gtk::Orientation::Horizontal, 6);
        folder_inner.pack_start(
            &gtk::Image::from_icon_name(Some("folder-open-symbolic"), gtk::IconSize::Menu),
            false,
            false,
            0,
        );
        let folder_lbl = gtk::Label::new(Some(&self.state.borrow().settings.projects_root));
        folder_lbl.set_ellipsize(gtk::pango::EllipsizeMode::Start);
        folder_lbl.set_max_width_chars(24);
        folder_lbl.style_context().add_class("mono");
        folder_inner.pack_start(&folder_lbl, false, false, 0);
        folder_btn.add(&folder_inner);
        {
            let c = self.clone();
            folder_btn.connect_clicked(move |_| c.open_settings_dialog());
        }
        header_bar.pack_start(&folder_btn);

        // Right controls (packed from right to left in HeaderBar)
        let about_btn =
            gtk::Button::from_icon_name(Some("help-about-symbolic"), gtk::IconSize::Menu);
        about_btn.set_tooltip_text(Some("About Orchestrator"));
        {
            let c = self.clone();
            about_btn.connect_clicked(move |_| {
                let st = c.state.borrow();
                dialogs::show_about_dialog(&c.window, &st.settings.projects_root, st.projects.len());
            });
        }
        header_bar.pack_end(&about_btn);

        let settings_btn =
            gtk::Button::from_icon_name(Some("emblem-system-symbolic"), gtk::IconSize::Menu);
        settings_btn.set_tooltip_text(Some("Settings"));
        {
            let c = self.clone();
            settings_btn.connect_clicked(move |_| c.open_settings_dialog());
        }
        header_bar.pack_end(&settings_btn);

        let refresh_btn = gtk::Button::new();
        refresh_btn.set_tooltip_text(Some("Refresh projects and running status"));
        let refresh_icon_box = gtk::Box::new(gtk::Orientation::Horizontal, 4);
        refresh_icon_box.pack_start(
            &gtk::Image::from_icon_name(Some("view-refresh-symbolic"), gtk::IconSize::Menu),
            false,
            false,
            0,
        );
        refresh_btn.add(&refresh_icon_box);
        {
            let c = self.clone();
            refresh_btn.connect_clicked(move |_| c.trigger_scan());
        }
        header_bar.pack_end(&refresh_btn);

        let log_toggle_btn = gtk::ToggleButton::new();
        log_toggle_btn.set_tooltip_text(Some("Toggle Live Log Drawer"));
        let log_inner = gtk::Box::new(gtk::Orientation::Horizontal, 5);
        log_inner.pack_start(
            &gtk::Image::from_icon_name(Some("utilities-terminal-symbolic"), gtk::IconSize::Menu),
            false,
            false,
            0,
        );
        let log_toggle_lbl = gtk::Label::new(Some("Log"));
        log_inner.pack_start(&log_toggle_lbl, false, false, 0);
        log_toggle_btn.add(&log_inner);
        {
            let c = self.clone();
            log_toggle_btn.connect_toggled(move |tb| {
                c.set_show_logs(tb.is_active());
            });
        }
        header_bar.pack_end(&log_toggle_btn);

        // Active banner: "Active: <project_name>" + "Stop All"
        let active_box = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        active_box.set_valign(gtk::Align::Center);
        active_box.style_context().add_class("active-banner");
        let active_dot = gtk::Box::new(gtk::Orientation::Horizontal, 0);
        active_dot.set_size_request(8, 8);
        active_dot.set_halign(gtk::Align::Center);
        active_dot.set_valign(gtk::Align::Center);
        active_dot.style_context().add_class("status-dot");
        active_dot.style_context().add_class("status-dot-running");
        let active_lbl = gtk::Label::new(Some("Active:"));
        active_lbl.set_valign(gtk::Align::Center);
        active_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
        active_lbl.set_max_width_chars(28);
        let stop_all_btn = gtk::Button::with_label("Stop All");
        stop_all_btn.set_valign(gtk::Align::Center);
        stop_all_btn.style_context().add_class("destructive-action");
        stop_all_btn.style_context().add_class("compact-btn");
        {
            let c = self.clone();
            stop_all_btn.connect_clicked(move |_| c.request_stop_all());
        }
        active_box.pack_start(&active_dot, false, false, 0);
        active_box.pack_start(&active_lbl, false, false, 0);
        active_box.pack_start(&stop_all_btn, false, false, 0);
        header_bar.pack_end(&active_box);

        self.window.set_titlebar(Some(&header_bar));

        // =====================================================================
        // MAIN VERTICAL LAYOUT
        // =====================================================================
        let root_vbox = gtk::Box::new(gtk::Orientation::Vertical, 0);

        // Search + Filter Toolbar (visible on project list view)
        let toolbar_box = gtk::Box::new(gtk::Orientation::Horizontal, 14);
        toolbar_box.style_context().add_class("toolbar-bar");

        let search_entry = gtk::SearchEntry::new();
        search_entry.set_placeholder_text(Some("Search projects by name, URL, or git remote..."));
        search_entry.set_hexpand(true);
        search_entry.set_valign(gtk::Align::Center);
        {
            let c = self.clone();
            search_entry.connect_search_changed(move |se| {
                c.state.borrow_mut().search = se.text().to_string();
                c.render_content();
            });
        }
        toolbar_box.pack_start(&search_entry, true, true, 0);

        let filter_group = gtk::Box::new(gtk::Orientation::Horizontal, 0);
        filter_group.set_valign(gtk::Align::Center);
        filter_group.style_context().add_class("linked");

        let filter_fav_btn = gtk::Button::with_label("Favorites");
        let filter_all_btn = gtk::Button::with_label("All");
        let filter_run_btn = gtk::Button::with_label("Running (0)");
        let filter_dock_btn = gtk::Button::with_label("Docker");

        for (btn, mode) in [
            (&filter_fav_btn, FilterMode::Favorites),
            (&filter_all_btn, FilterMode::All),
            (&filter_run_btn, FilterMode::Running),
            (&filter_dock_btn, FilterMode::Docker),
        ] {
            let c = self.clone();
            btn.connect_clicked(move |_| c.set_filter_mode(mode));
            filter_group.pack_start(btn, false, false, 0);
        }
        toolbar_box.pack_end(&filter_group, false, false, 0);
        root_vbox.pack_start(&toolbar_box, false, false, 0);

        // Status Toast Banner (auto-hidden when empty)
        let status_bar = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        status_bar.set_margin_top(6);
        status_bar.set_margin_start(20);
        status_bar.set_margin_end(20);
        status_bar.set_margin_bottom(6);
        let status_lbl = gtk::Label::new(None);
        status_lbl.set_halign(gtk::Align::Start);
        status_lbl.style_context().add_class("pill");
        status_lbl.style_context().add_class("pill-active");
        status_bar.pack_start(&status_lbl, false, false, 0);
        root_vbox.pack_start(&status_bar, false, false, 0);

        // Content area (Project List OR Project Manage)
        let content_box = gtk::Box::new(gtk::Orientation::Vertical, 0);
        content_box.set_vexpand(true);
        root_vbox.pack_start(&content_box, true, true, 0);

        // =====================================================================
        // COLLAPSIBLE BOTTOM LOG DRAWER
        // =====================================================================
        let log_drawer = gtk::Box::new(gtk::Orientation::Vertical, 0);
        log_drawer.style_context().add_class("log-drawer");
        log_drawer.set_size_request(-1, 220);

        let log_hdr = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        log_hdr.style_context().add_class("log-drawer-header");

        let log_title = gtk::Label::new(Some("LOG"));
        log_title.set_valign(gtk::Align::Center);
        log_title.style_context().add_class("section-title");
        log_hdr.pack_start(&log_title, false, false, 0);

        let log_procs_box = gtk::Box::new(gtk::Orientation::Horizontal, 6);
        log_procs_box.set_hexpand(true);
        log_procs_box.set_valign(gtk::Align::Center);
        log_hdr.pack_start(&log_procs_box, true, true, 6);

        let clear_btn = gtk::Button::with_label("Clear");
        clear_btn.style_context().add_class("compact-btn");
        {
            let c = self.clone();
            clear_btn.connect_clicked(move |_| {
                c.shared.clear_logs();
                c.refresh_log_drawer();
            });
        }
        let hide_btn = gtk::Button::with_label("Hide");
        hide_btn.style_context().add_class("compact-btn");
        {
            let c = self.clone();
            hide_btn.connect_clicked(move |_| c.set_show_logs(false));
        }
        log_hdr.pack_end(&hide_btn, false, false, 0);
        log_hdr.pack_end(&clear_btn, false, false, 0);
        log_drawer.pack_start(&log_hdr, false, false, 0);

        let log_scroll = gtk::ScrolledWindow::new(gtk::Adjustment::NONE, gtk::Adjustment::NONE);
        log_scroll.set_vexpand(true);
        log_scroll.set_policy(gtk::PolicyType::Automatic, gtk::PolicyType::Automatic);

        let log_text_view = gtk::TextView::new();
        log_text_view.set_editable(false);
        log_text_view.set_cursor_visible(false);
        log_text_view.set_wrap_mode(gtk::WrapMode::WordChar);
        log_text_view.set_left_margin(12);
        log_text_view.set_right_margin(12);
        log_text_view.set_top_margin(6);
        log_text_view.set_bottom_margin(8);
        log_text_view.style_context().add_class("log-view");
        log_scroll.add(&log_text_view);
        log_drawer.pack_start(&log_scroll, true, true, 0);

        root_vbox.pack_end(&log_drawer, false, false, 0);

        self.window.add(&root_vbox);

        // Escape key handler (back from manage / clear search)
        {
            let c = self.clone();
            let se = search_entry.clone();
            self.window.connect_key_press_event(move |_, ev| {
                if ev.keyval() == gdk::keys::constants::Escape {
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

        *self.widgets.borrow_mut() = Some(UiWidgets {
            header_bar,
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
            status_bar,
            status_lbl,
            content_box,
            log_drawer,
            log_procs_box,
            log_text_view,
            log_scroll,
        });
    }

    fn start_event_loop(self: &Rc<Self>, rx: mpsc::Receiver<UiEvent>) {
        // Poll worker events & live logs smoothly every 50ms on GTK main loop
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
                                if let Err(e) = result {
                                    st.status_message = Some(format!("Activate failed: {e}"));
                                }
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
                            {
                                let mut st = c.state.borrow_mut();
                                st.stopping_all = false;
                            }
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
    // STATE ACCESSORS FOR CHILD VIEWS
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

        // Sort: running first, favorites second, then alphabetical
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
            w.log_drawer.set_visible(show);
        }
        if show {
            self.refresh_log_drawer();
        }
    }

    pub fn show_status(self: &Rc<Self>, msg: &str) {
        self.state.borrow_mut().status_message = Some(msg.to_string());
        self.update_status_bar();
        let c = self.clone();
        let expected = msg.to_string();
        glib::timeout_add_local_once(Duration::from_secs(4), move || {
            let mut st = c.state.borrow_mut();
            if st.status_message.as_deref() == Some(expected.as_str()) {
                st.status_message = None;
                drop(st);
                c.update_status_bar();
            }
        });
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
                self.show_status(&format!("Failed to save config: {e}"));
            } else if let Some(msg) = toast {
                self.show_status(msg);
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
        if !dialogs::show_confirm_stop_one(&self.window, proj) {
            return;
        }
        {
            let mut st = self.state.borrow_mut();
            st.busy_project = Some(proj.name.clone());
            st.pending_actions.insert(format!("stop:{}", proj.name));
        }
        self.set_show_logs(true);
        self.sync_visibility_and_render();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        let pname = proj.name.clone();
        thread::spawn(move || {
            let outcome = stop_project(&shared, &pname);
            let _ = tx.send(UiEvent::StopFinished {
                project: pname,
                quit_app: matches!(outcome, StopOutcome::QuitSelfApp),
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
        if !dialogs::show_confirm_stop_all(&self.window, &names) {
            return;
        }
        self.state.borrow_mut().stopping_all = true;
        self.set_show_logs(true);
        self.sync_visibility_and_render();

        let shared = self.shared.clone();
        let tx = self.tx.clone();
        thread::spawn(move || {
            stop_all_projects(&shared);
            let _ = tx.send(UiEvent::StopAllFinished);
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
        if let Some(updated) = dialogs::show_notes_dialog(&self.window, &proj.name, current) {
            let trimmed = updated.trim().to_string();
            self.update_project_config(
                &proj.name,
                |cfg| {
                    cfg.notes = if trimmed.is_empty() {
                        None
                    } else {
                        Some(updated)
                    };
                },
                Some("Saved project notes."),
            );
        }
    }

    pub fn open_settings_dialog(self: &Rc<Self>) {
        let current = self.settings();
        if let Some(next) = dialogs::show_settings_dialog(&self.window, &current) {
            match save_settings(&next) {
                Ok(saved) => {
                    self.state.borrow_mut().settings = saved;
                    self.show_status("Settings saved.");
                    self.trigger_scan();
                }
                Err(e) => {
                    self.show_status(&format!("Settings error: {e}"));
                }
            }
        }
    }

    // =========================================================================
    // UI RENDERING HELPERS
    // =========================================================================

    fn sync_visibility_and_render(self: &Rc<Self>) {
        self.update_header();
        self.update_toolbar();
        self.update_status_bar();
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
            w.header_bar.set_subtitle(Some(&format!("Managing: {sel}")));
        } else {
            w.header_bar
                .set_subtitle(Some(&format!("{} projects", st.projects.len())));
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
            w.stop_all_btn.set_sensitive(!st.stopping_all && st.busy_project.is_none());
            w.stop_all_btn.set_label(if st.stopping_all {
                "Stopping..."
            } else {
                "Stop All"
            });
            w.active_box.set_visible(true);
        }

        // Refresh button spinner
        for child in w.refresh_icon_box.children() {
            w.refresh_icon_box.remove(&child);
        }
        if st.scanning {
            let sp = gtk::Spinner::new();
            sp.start();
            w.refresh_icon_box.pack_start(&sp, false, false, 0);
            w.refresh_btn.set_sensitive(false);
        } else {
            let img = gtk::Image::from_icon_name(Some("view-refresh-symbolic"), gtk::IconSize::Menu);
            w.refresh_icon_box.pack_start(&img, false, false, 0);
            w.refresh_btn.set_sensitive(true);
        }
        w.refresh_icon_box.show_all();

        w.log_drawer.set_visible(st.show_logs);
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
            let ctx = btn.style_context();
            if st.filter_mode == mode {
                ctx.add_class("suggested-action");
            } else {
                ctx.remove_class("suggested-action");
            }
        }
    }

    fn update_status_bar(&self) {
        let w_guard = self.widgets.borrow();
        let Some(w) = w_guard.as_ref() else { return };
        let st = self.state.borrow();
        if let Some(ref msg) = st.status_message {
            w.status_lbl.set_text(msg);
            w.status_bar.set_visible(true);
        } else {
            w.status_bar.set_visible(false);
        }
    }

    fn render_content(self: &Rc<Self>) {
        let content_box = {
            let w_guard = self.widgets.borrow();
            let Some(w) = w_guard.as_ref() else { return };
            w.content_box.clone()
        };

        for child in content_box.children() {
            content_box.remove(&child);
        }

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

        content_box.pack_start(&view, true, true, 0);
        content_box.show_all();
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

        // Update running process chips
        for child in procs_box.children() {
            procs_box.remove(&child);
        }
        for proc in self.shared.running_processes() {
            let chip = gtk::Box::new(gtk::Orientation::Horizontal, 4);
            chip.style_context().add_class("pill");
            chip.style_context().add_class("pill-active");
            let sp = gtk::Spinner::new();
            sp.start();
            let lbl = gtk::Label::new(Some(&format!("{}: {}", proc.project, proc.label)));
            let stop_b = gtk::Button::with_label("×");
            stop_b.set_relief(gtk::ReliefStyle::None);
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
            chip.pack_start(&sp, false, false, 0);
            chip.pack_start(&lbl, false, false, 0);
            chip.pack_start(&stop_b, false, false, 0);
            procs_box.pack_start(&chip, false, false, 0);
        }
        procs_box.show_all();

        // Render log lines
        let (_, entries) = self.shared.logs_snapshot();
        if let Some(buf) = text_view.buffer() {
            let mut text = String::new();
            if entries.is_empty() {
                text.push_str("No logs yet. Activate a project or run a command to stream live output here.");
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
            buf.set_text(&text);
            let adj = scroll.vadjustment();
            glib::idle_add_local_once(move || {
                adj.set_value(adj.upper() - adj.page_size());
            });
        }
    }
}
