use crate::launchers::{project_can_activate, project_has_web};
use crate::models::{
    find_browser_option, find_ide_option, ProjectInfo, SshSessionConfig, BROWSER_OPTIONS,
    IDE_OPTIONS,
};
use crate::ui::AppController;
use gtk4::glib;
use gtk4::pango;
use gtk4::prelude::*;
use libadwaita as adw;
use libadwaita::prelude::*;
use std::collections::BTreeSet;
use std::rc::Rc;

#[derive(Debug, Clone)]
struct ParsedPort {
    label: String,
    url: Option<String>,
}

fn parse_docker_ports(raw: &str) -> Vec<ParsedPort> {
    let mut mapped_seen = BTreeSet::new();
    let mut internal_seen = BTreeSet::new();
    let mut result = Vec::new();

    for part in raw.split(',').map(str::trim).filter(|s| !s.is_empty()) {
        if let Some((left, right)) = part.split_once("->") {
            let host_port = left.rsplit(':').next().unwrap_or(left).trim();
            let container_port = right.split('/').next().unwrap_or(right).trim();
            if host_port.chars().all(|c| c.is_ascii_digit()) && !host_port.is_empty() {
                let key = format!("{host_port}->{container_port}");
                if mapped_seen.insert(key) {
                    let label = if host_port == container_port {
                        format!(":{host_port}")
                    } else {
                        format!(":{host_port} → {container_port}")
                    };
                    let url = if host_port == "80" {
                        Some("http://localhost".to_string())
                    } else if host_port == "443" {
                        Some("https://localhost".to_string())
                    } else {
                        Some(format!("http://localhost:{host_port}"))
                    };
                    result.push(ParsedPort { label, url });
                }
            }
        } else {
            let port_num = part.split('/').next().unwrap_or(part).trim();
            if port_num.chars().all(|c| c.is_ascii_digit()) && !port_num.is_empty() {
                if internal_seen.insert(port_num.to_string()) {
                    result.push(ParsedPort {
                        label: format!("{port_num}/tcp"),
                        url: None,
                    });
                }
            }
        }
    }

    result
}

fn make_status_dot(extra_class: Option<&str>) -> gtk4::Box {
    let dot = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
    dot.set_size_request(9, 9);
    dot.set_halign(gtk4::Align::Center);
    dot.set_valign(gtk4::Align::Center);
    dot.add_css_class("status-dot");
    if let Some(cls) = extra_class {
        dot.add_css_class(cls);
    }
    dot
}

fn make_bar_button(
    icon_name: &str,
    label: &str,
    pending: bool,
    style_class: Option<&str>,
    compact: bool,
) -> gtk4::Button {
    let btn = gtk4::Button::new();
    btn.add_css_class(if compact {
        "compact-btn"
    } else {
        "manage-action-btn"
    });
    if let Some(cls) = style_class {
        btn.add_css_class(cls);
    }
    let inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
    inner.set_halign(gtk4::Align::Center);
    inner.set_valign(gtk4::Align::Center);
    if pending {
        let sp = gtk4::Spinner::new();
        sp.start();
        inner.append(&sp);
    } else {
        let img = gtk4::Image::from_icon_name(icon_name);
        inner.append(&img);
    }
    let lbl = gtk4::Label::new(Some(label));
    inner.append(&lbl);
    btn.set_child(Some(&inner));
    btn
}

fn make_pill(text: &str, extra_class: Option<&str>) -> gtk4::Label {
    let lbl = gtk4::Label::new(Some(text));
    lbl.add_css_class("status-pill");
    if let Some(cls) = extra_class {
        lbl.add_css_class(cls);
    }
    lbl.set_valign(gtk4::Align::Center);
    lbl
}

pub fn build_project_manage_widget(ctrl: &Rc<AppController>, proj: &ProjectInfo) -> gtk4::Box {
    let outer = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
    outer.set_vexpand(true);

    let scroll = gtk4::ScrolledWindow::new();
    scroll.set_vexpand(true);
    scroll.set_hexpand(true);
    scroll.set_policy(gtk4::PolicyType::Never, gtk4::PolicyType::Automatic);

    let container = gtk4::Box::new(gtk4::Orientation::Vertical, 14);
    container.set_hexpand(true);
    container.set_margin_top(20);
    container.set_margin_bottom(28);
    container.set_margin_start(24);
    container.set_margin_end(24);

    let settings = ctrl.settings();
    let profiles = ctrl.chrome_profiles();
    let any_busy = ctrl.is_any_busy();
    let busy_proj = ctrl.busy_project();
    let is_busy_here = busy_proj.as_deref() == Some(&proj.name);
    let is_activating =
        is_busy_here || ctrl.is_action_pending(&format!("activate:{}", proj.name));
    let is_stopping = is_busy_here || ctrl.is_action_pending(&format!("stop:{}", proj.name));
    let is_ide_busy = ctrl.is_action_pending(&format!("ide:{}", proj.name));
    let is_browser_busy = ctrl.is_action_pending(&format!("browser:{}", proj.name));
    let is_term_busy = ctrl.is_action_pending(&format!("terminal:{}", proj.name));
    let is_notes_busy = ctrl.is_action_pending(&format!("notes:{}", proj.name));
    let is_fav_busy = ctrl.is_action_pending(&format!("favorite:{}", proj.name));

    let has_web = project_has_web(proj);
    let can_activate = project_can_activate(proj);
    let ide_info = ctrl.get_project_ide_info(proj);
    let browser_info = ctrl.get_project_browser_info(proj);
    let switch_summary = ctrl.get_switch_summary(proj);
    let running_count = proj.running_containers.len() + proj.running_servers.len();
    let ssh_sessions = proj.config.ssh_sessions.clone().unwrap_or_default();

    // =========================================================================
    // 1. PROJECT OVERVIEW CARD (.card)
    // =========================================================================
    let overview_card = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
    overview_card.add_css_class("card");

    let top_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 14);
    top_row.add_css_class("overview-top");

    let icon_tile = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
    icon_tile.set_size_request(44, 44);
    icon_tile.set_hexpand(false);
    icon_tile.set_halign(gtk4::Align::Start);
    icon_tile.set_valign(gtk4::Align::Center);
    icon_tile.add_css_class("icon-tile");
    if proj.is_running {
        icon_tile.add_css_class("icon-tile-running");
    }
    let tile_icon_name = if proj.has_docker_compose {
        "package-x-generic-symbolic"
    } else if proj.is_self_app {
        "application-x-executable-symbolic"
    } else {
        "folder-symbolic"
    };
    let tile_img = gtk4::Image::from_icon_name(tile_icon_name);
    tile_img.set_pixel_size(22);
    tile_img.set_size_request(44, 44);
    tile_img.set_halign(gtk4::Align::Center);
    tile_img.set_valign(gtk4::Align::Center);
    icon_tile.append(&tile_img);
    top_row.append(&icon_tile);

    let title_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
    title_box.set_hexpand(true);
    title_box.set_valign(gtk4::Align::Center);

    let name_lbl = gtk4::Label::new(Some(&proj.name));
    name_lbl.add_css_class("title-2");
    name_lbl.set_valign(gtk4::Align::Center);
    title_box.append(&name_lbl);

    let fav_btn = gtk4::Button::new();
    fav_btn.add_css_class("flat");
    fav_btn.add_css_class("flat-icon-btn");
    fav_btn.set_valign(gtk4::Align::Center);
    let is_fav = proj.config.favorite.unwrap_or(false);
    if is_fav_busy {
        let sp = gtk4::Spinner::new();
        sp.start();
        fav_btn.set_child(Some(&sp));
        fav_btn.set_sensitive(false);
    } else {
        let star = gtk4::Label::new(Some(if is_fav { "★" } else { "☆" }));
        star.add_css_class(if is_fav { "fav-active" } else { "fav-inactive" });
        fav_btn.set_child(Some(&star));
    }
    fav_btn.set_tooltip_text(Some(if is_fav {
        "Remove from Favorites"
    } else {
        "Add to Favorites"
    }));
    {
        let c = ctrl.clone();
        let p = proj.clone();
        fav_btn.connect_clicked(move |_| c.toggle_favorite(&p));
    }
    title_box.append(&fav_btn);

    if proj.is_running {
        let status_txt = if proj.is_self_app {
            "RUNNING".to_string()
        } else {
            format!("ACTIVE ({running_count} running)")
        };
        title_box.append(&make_pill(&status_txt, Some("status-pill-active")));
    } else {
        title_box.append(&make_pill("STOPPED", None));
    }
    top_row.append(&title_box);

    // Right capability pills
    let cap_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
    cap_box.set_valign(gtk4::Align::Center);
    cap_box.append(&make_pill(&format!("IDE: {}", ide_info.short_label), None));
    if has_web {
        cap_box.append(&make_pill(
            &format!("Web: {}", browser_info.short_label),
            None,
        ));
    }
    if proj.has_docker_compose {
        cap_box.append(&make_pill(
            &format!(
                "Docker: {}/{}",
                proj.running_containers.len(),
                proj.compose_services.len()
            ),
            if !proj.running_containers.is_empty() {
                Some("status-pill-active")
            } else {
                None
            },
        ));
    }
    top_row.append(&cap_box);
    overview_card.append(&top_row);

    // Bottom 3-column metadata strip
    let meta_wrapper = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
    meta_wrapper.add_css_class("overview-meta");

    let meta_grid = gtk4::Grid::new();
    meta_grid.set_hexpand(true);
    meta_grid.set_column_homogeneous(true);
    meta_grid.set_column_spacing(20);

    let add_meta_col = |col: i32, heading: &str, value: &str, mono: bool| {
        let b = gtk4::Box::new(gtk4::Orientation::Vertical, 4);
        let h = gtk4::Label::new(Some(heading));
        h.set_halign(gtk4::Align::Start);
        h.set_xalign(0.0);
        h.add_css_class("section-title");
        let v = gtk4::Label::new(Some(value));
        v.set_halign(gtk4::Align::Start);
        v.set_xalign(0.0);
        v.set_ellipsize(pango::EllipsizeMode::Middle);
        v.set_selectable(true);
        v.set_tooltip_text(Some(value));
        if mono {
            v.add_css_class("monospace");
        }
        b.append(&h);
        b.append(&v);
        meta_grid.attach(&b, col, 0, 1, 1);
    };

    add_meta_col(0, "DIRECTORY", &proj.path, true);
    add_meta_col(
        1,
        "REPOSITORY",
        proj.git_remote.as_deref().unwrap_or("No git remote detected"),
        proj.git_remote.is_some(),
    );
    add_meta_col(2, "ON ACTIVATE", &switch_summary, false);

    meta_wrapper.append(&meta_grid);
    overview_card.append(&meta_wrapper);
    container.append(&overview_card);

    // =========================================================================
    // 2. SEPARATE ACTIONS BAR CARD (.card)
    // =========================================================================
    let actions_card = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
    actions_card.add_css_class("card");
    actions_card.add_css_class("actions-bar");

    let act_label = gtk4::Label::new(Some("ACTIONS"));
    act_label.add_css_class("section-title");
    act_label.set_valign(gtk4::Align::Center);
    act_label.set_margin_end(6);
    actions_card.append(&act_label);

    let lifecycle_btn = if proj.is_running {
        let b = make_bar_button(
            "media-playback-stop-symbolic",
            "Stop",
            is_stopping,
            Some("destructive-action"),
            false,
        );
        b.set_sensitive(!any_busy && !is_stopping);
        let c = ctrl.clone();
        let p = proj.clone();
        b.connect_clicked(move |_| c.request_stop_project(&p));
        b
    } else {
        let b = make_bar_button(
            "media-playback-start-symbolic",
            "Activate",
            is_activating,
            if can_activate {
                Some("suggested-action")
            } else {
                None
            },
            false,
        );
        b.set_sensitive(can_activate && !any_busy && !is_activating);
        b.set_tooltip_text(Some(&switch_summary));
        let c = ctrl.clone();
        let pname = proj.name.clone();
        b.connect_clicked(move |_| c.activate_project(&pname));
        b
    };
    actions_card.append(&lifecycle_btn);

    let vsep = gtk4::Separator::new(gtk4::Orientation::Vertical);
    vsep.set_margin_start(4);
    vsep.set_margin_end(4);
    vsep.set_margin_top(4);
    vsep.set_margin_bottom(4);
    actions_card.append(&vsep);

    // IDE
    let ide_btn = make_bar_button(
        "accessories-text-editor-symbolic",
        ide_info.short_label,
        is_ide_busy,
        None,
        false,
    );
    ide_btn.set_sensitive(!is_ide_busy);
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        ide_btn.connect_clicked(move |_| c.open_ide(&pname));
    }
    actions_card.append(&ide_btn);

    // Browser
    let browser_btn =
        make_bar_button("web-browser-symbolic", "Browser", is_browser_busy, None, false);
    browser_btn.set_sensitive(has_web && !is_browser_busy);
    {
        let c = ctrl.clone();
        let p = proj.clone();
        browser_btn.connect_clicked(move |_| c.open_browser(&p, None));
    }
    actions_card.append(&browser_btn);

    // Host Terminal
    let term_btn = make_bar_button(
        "utilities-terminal-symbolic",
        "Host Terminal",
        is_term_busy,
        None,
        false,
    );
    term_btn.set_sensitive(!is_term_busy);
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        term_btn.connect_clicked(move |_| c.open_terminal(&pname, None));
    }
    actions_card.append(&term_btn);

    // Notes
    let has_notes = proj
        .config
        .notes
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);
    let notes_btn = make_bar_button(
        "document-edit-symbolic",
        if has_notes { "Notes •" } else { "Notes" },
        is_notes_busy,
        None,
        false,
    );
    notes_btn.set_sensitive(!is_notes_busy);
    {
        let c = ctrl.clone();
        let p = proj.clone();
        notes_btn.connect_clicked(move |_| c.open_notes_dialog(&p));
    }
    actions_card.append(&notes_btn);

    // SSH Access
    if ssh_sessions.len() == 1 {
        let sess = ssh_sessions[0].clone();
        let label = sess
            .label
            .as_deref()
            .filter(|s| !s.trim().is_empty())
            .map(|l| format!("SSH: {l}"))
            .unwrap_or_else(|| "SSH Access".to_string());
        let key = format!("ssh:{}:{}", proj.name, sess.id);
        let ssh_btn = make_bar_button(
            "network-server-symbolic",
            &label,
            ctrl.is_action_pending(&key),
            None,
            false,
        );
        ssh_btn.set_tooltip_text(Some(&sess.command));
        {
            let c = ctrl.clone();
            let pname = proj.name.clone();
            ssh_btn.connect_clicked(move |_| c.open_ssh(&pname, &sess, &key));
        }
        actions_card.append(&ssh_btn);
    } else if ssh_sessions.len() > 1 {
        let menu_btn = gtk4::MenuButton::new();
        menu_btn.add_css_class("manage-action-btn");
        let inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
        inner.set_halign(gtk4::Align::Center);
        inner.set_valign(gtk4::Align::Center);
        inner.append(&gtk4::Image::from_icon_name("network-server-symbolic"));
        inner.append(&gtk4::Label::new(Some(&format!(
            "SSH Access ({})",
            ssh_sessions.len()
        ))));
        inner.append(&gtk4::Image::from_icon_name("pan-down-symbolic"));
        menu_btn.set_child(Some(&inner));

        let popover = gtk4::Popover::new();
        let pop_box = gtk4::Box::new(gtk4::Orientation::Vertical, 4);
        pop_box.set_margin_top(6);
        pop_box.set_margin_bottom(6);
        pop_box.set_margin_start(6);
        pop_box.set_margin_end(6);
        for sess in &ssh_sessions {
            let item_btn = gtk4::Button::new();
            item_btn.add_css_class("flat");
            let row_b = gtk4::Box::new(gtk4::Orientation::Vertical, 2);
            let t = gtk4::Label::new(Some(
                sess.label
                    .as_deref()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or("SSH Session"),
            ));
            t.set_halign(gtk4::Align::Start);
            t.set_xalign(0.0);
            t.add_css_class("heading");
            let cmd = gtk4::Label::new(Some(&sess.command));
            cmd.set_halign(gtk4::Align::Start);
            cmd.set_xalign(0.0);
            cmd.add_css_class("monospace");
            cmd.add_css_class("subtitle-small");
            row_b.append(&t);
            row_b.append(&cmd);
            item_btn.set_child(Some(&row_b));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let s = sess.clone();
                let pop_ref = popover.clone();
                let key = format!("ssh:{}:{}", proj.name, sess.id);
                item_btn.connect_clicked(move |_| {
                    pop_ref.popdown();
                    c.open_ssh(&pname, &s, &key);
                });
            }
            pop_box.append(&item_btn);
        }
        popover.set_child(Some(&pop_box));
        menu_btn.set_popover(Some(&popover));
        actions_card.append(&menu_btn);
    }

    container.append(&actions_card);

    // =========================================================================
    // 3. GENEROUS SPACING + LABELED "PROJECT SETTINGS" DIVIDER
    // =========================================================================
    let divider_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 14);
    divider_row.set_margin_top(18);
    divider_row.set_margin_bottom(2);

    let sep_left = gtk4::Separator::new(gtk4::Orientation::Horizontal);
    sep_left.set_hexpand(true);
    sep_left.set_valign(gtk4::Align::Center);
    let div_lbl = gtk4::Label::new(Some("PROJECT SETTINGS"));
    div_lbl.add_css_class("section-title");
    let sep_right = gtk4::Separator::new(gtk4::Orientation::Horizontal);
    sep_right.set_hexpand(true);
    sep_right.set_valign(gtk4::Align::Center);

    divider_row.append(&sep_left);
    divider_row.append(&div_lbl);
    divider_row.append(&sep_right);
    container.append(&divider_row);

    // =========================================================================
    // 4. SETTINGS TABS (Preserved across re-renders!)
    // =========================================================================
    let mut tabs: Vec<(&'static str, String)> = vec![
        ("startup", "Startup & Server".to_string()),
        ("ide", "IDE".to_string()),
        ("browser", "Browser & URLs".to_string()),
    ];
    if proj.has_docker_compose {
        tabs.push(("docker", format!("Docker ({})", proj.compose_services.len())));
    }
    tabs.push((
        "ssh",
        if ssh_sessions.is_empty() {
            "SSH".to_string()
        } else {
            format!("SSH ({})", ssh_sessions.len())
        },
    ));

    let mut active_tab = ctrl.active_manage_tab();
    if !tabs.iter().any(|(id, _)| *id == active_tab) {
        active_tab = "startup".to_string();
    }

    let tab_bar = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
    tab_bar.set_margin_bottom(4);
    for (id, label) in &tabs {
        let btn = gtk4::Button::with_label(label);
        btn.add_css_class("tab-btn");
        if *id == active_tab {
            btn.add_css_class("suggested-action");
        }
        let c = ctrl.clone();
        let tab_id = (*id).to_string();
        btn.connect_clicked(move |_| c.set_active_manage_tab(&tab_id));
        tab_bar.append(&btn);
    }
    container.append(&tab_bar);

    // =========================================================================
    // 5. ACTIVE TAB PANEL
    // =========================================================================
    let tab_content = gtk4::Box::new(gtk4::Orientation::Vertical, 16);
    match active_tab.as_str() {
        "startup" => build_startup_tab(
            &tab_content,
            ctrl,
            proj,
            ide_info.short_label,
            browser_info.short_label,
        ),
        "ide" => build_ide_tab(&tab_content, ctrl, proj, &settings.ide),
        "browser" => build_browser_tab(&tab_content, ctrl, proj, &settings.browser, &profiles),
        "docker" => build_docker_tab(&tab_content, ctrl, proj),
        "ssh" => build_ssh_tab(&tab_content, ctrl, proj),
        _ => build_startup_tab(
            &tab_content,
            ctrl,
            proj,
            ide_info.short_label,
            browser_info.short_label,
        ),
    }

    container.append(&tab_content);

    scroll.set_child(Some(&container));
    outer.append(&scroll);
    outer
}

fn build_startup_tab(
    panel: &gtk4::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    ide_label: &str,
    browser_label: &str,
) {
    // Native libadwaita PreferencesGroup with Ubuntu 26.04 SwitchRows
    let behavior_group = adw::PreferencesGroup::builder()
        .title("Activation Behavior")
        .description("Actions performed automatically when Activate is clicked")
        .build();

    if proj.has_docker_compose {
        let sw_stop = adw::SwitchRow::builder()
            .title("Stop other running Docker projects first")
            .active(proj.config.stop_others_on_switch.unwrap_or(false))
            .build();
        {
            let c = ctrl.clone();
            let pname = proj.name.clone();
            sw_stop.connect_active_notify(move |sw| {
                let val = sw.is_active();
                c.update_project_config(&pname, |cfg| cfg.stop_others_on_switch = Some(val), None);
            });
        }
        behavior_group.add(&sw_stop);

        let sw_docker = adw::SwitchRow::builder()
            .title("Start Docker Compose stack")
            .subtitle("Runs docker compose up -d")
            .active(proj.config.start_docker_on_switch.unwrap_or(false))
            .build();
        {
            let c = ctrl.clone();
            let pname = proj.name.clone();
            sw_docker.connect_active_notify(move |sw| {
                let val = sw.is_active();
                c.update_project_config(
                    &pname,
                    |cfg| cfg.start_docker_on_switch = Some(val),
                    None,
                );
            });
        }
        behavior_group.add(&sw_docker);
    }

    let sw_ide = adw::SwitchRow::builder()
        .title(format!("Open in {ide_label} on Activate"))
        .active(proj.config.open_php_storm_on_switch.unwrap_or(true))
        .build();
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        sw_ide.connect_active_notify(move |sw| {
            let val = sw.is_active();
            c.update_project_config(
                &pname,
                |cfg| cfg.open_php_storm_on_switch = Some(val),
                None,
            );
        });
    }
    behavior_group.add(&sw_ide);

    let sw_browser = adw::SwitchRow::builder()
        .title(format!("Open URLs in {browser_label} on Activate"))
        .active(proj.config.open_chrome_on_switch.unwrap_or(false))
        .build();
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        sw_browser.connect_active_notify(move |sw| {
            let val = sw.is_active();
            c.update_project_config(&pname, |cfg| cfg.open_chrome_on_switch = Some(val), None);
        });
    }
    behavior_group.add(&sw_browser);
    panel.append(&behavior_group);

    // Local Dev Server / App Command group
    let srv_desc = if !proj.detected_server_command.is_empty() {
        format!(
            "Auto-detected: {}  (leave blank to use auto-detected command)",
            proj.detected_server_command
        )
    } else {
        "Optional command launched on Activate (e.g. npm run dev, cargo run, python3 -m http.server 8000)".to_string()
    };

    let srv_group = adw::PreferencesGroup::builder()
        .title("Local Dev Server / App Command")
        .description(srv_desc)
        .build();

    let cmd_row = adw::EntryRow::builder()
        .title("Server / App Command")
        .text(proj.config.server_command.as_deref().unwrap_or(""))
        .show_apply_button(true)
        .build();
    cmd_row.add_css_class("monospace");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        cmd_row.connect_apply(move |row| {
            let val = row.text().trim().to_string();
            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.server_command = if val.is_empty() { None } else { Some(val) };
                },
                Some("Saved local server command"),
            );
        });
    }
    srv_group.add(&cmd_row);
    panel.append(&srv_group);

    if !proj.running_servers.is_empty() {
        let run_card = gtk4::Box::new(gtk4::Orientation::Vertical, 6);
        run_card.add_css_class("card");
        run_card.add_css_class("tab-panel");
        let rh = gtk4::Label::new(Some("DETECTED RUNNING PROCESSES"));
        rh.set_halign(gtk4::Align::Start);
        rh.set_xalign(0.0);
        rh.add_css_class("section-title");
        run_card.append(&rh);
        for s in &proj.running_servers {
            let port_part = s.port.map(|p| format!(" (port :{p})")).unwrap_or_default();
            let line = gtk4::Label::new(Some(&format!(
                "• {} [PID {}]{} — {}",
                s.name, s.pid, port_part, s.command
            )));
            line.set_halign(gtk4::Align::Start);
            line.set_xalign(0.0);
            line.set_ellipsize(pango::EllipsizeMode::End);
            line.add_css_class("monospace");
            run_card.append(&line);
        }
        panel.append(&run_card);
    }
}

fn build_ide_tab(
    panel: &gtk4::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    global_ide: &str,
) {
    let global_opt = find_ide_option(global_ide);

    let group = adw::PreferencesGroup::builder()
        .title("IDE / Code Editor Override")
        .description("Override the global default editor for this project only")
        .build();

    let mut labels = vec![format!("Use Global Default ({})", global_opt.label)];
    let mut values = vec![String::new()];
    for opt in IDE_OPTIONS {
        labels.push(opt.label.to_string());
        values.push(opt.value.to_string());
    }
    let str_refs: Vec<&str> = labels.iter().map(String::as_str).collect();
    let model = gtk4::StringList::new(&str_refs);

    let combo = adw::ComboRow::builder()
        .title("Project IDE")
        .model(&model)
        .build();
    let current_val = proj.config.ide.as_deref().unwrap_or("");
    let selected_idx = values.iter().position(|v| v == current_val).unwrap_or(0) as u32;
    combo.set_selected(selected_idx);

    let custom_row = adw::EntryRow::builder()
        .title("Custom IDE Command (when Custom is selected)")
        .text(proj.config.ide_custom_command.as_deref().unwrap_or(""))
        .build();
    custom_row.add_css_class("monospace");

    group.add(&combo);
    group.add(&custom_row);
    panel.append(&group);

    let save_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
    let save_btn = gtk4::Button::with_label("Save IDE Settings");
    save_btn.add_css_class("suggested-action");
    save_btn.add_css_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let cb = combo.clone();
        let cust = custom_row.clone();
        save_btn.connect_clicked(move |_| {
            let sel = values
                .get(cb.selected() as usize)
                .cloned()
                .unwrap_or_default();
            let custom = cust.text().trim().to_string();
            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.ide = if sel.is_empty() { None } else { Some(sel) };
                    cfg.ide_custom_command = if custom.is_empty() { None } else { Some(custom) };
                },
                Some("Saved IDE settings"),
            );
        });
    }
    save_row.append(&save_btn);
    panel.append(&save_row);
}

fn build_browser_tab(
    panel: &gtk4::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    global_browser: &str,
    profiles: &[crate::models::ChromeProfile],
) {
    let global_opt = find_browser_option(global_browser);

    let group = adw::PreferencesGroup::builder()
        .title("Browser & Profile")
        .description("Configure which browser and profile launch for this project")
        .build();

    let mut b_labels = vec![
        format!("Use Global Default ({})", global_opt.label),
        "No Browser (Desktop / CLI Project)".to_string(),
    ];
    let mut b_values = vec![String::new(), "none".to_string()];
    for opt in BROWSER_OPTIONS {
        b_labels.push(opt.label.to_string());
        b_values.push(opt.value.to_string());
    }
    let b_refs: Vec<&str> = b_labels.iter().map(String::as_str).collect();
    let b_model = gtk4::StringList::new(&b_refs);
    let browser_row = adw::ComboRow::builder()
        .title("Project Browser")
        .model(&b_model)
        .build();
    let cur_b = proj.config.browser.as_deref().unwrap_or("");
    let b_idx = b_values.iter().position(|v| v == cur_b).unwrap_or(0) as u32;
    browser_row.set_selected(b_idx);

    let custom_row = adw::EntryRow::builder()
        .title("Custom Browser Command (when Custom is selected)")
        .text(proj.config.browser_custom_command.as_deref().unwrap_or(""))
        .build();
    custom_row.add_css_class("monospace");

    let mut p_labels = Vec::new();
    let mut p_values = Vec::new();
    if profiles.is_empty() {
        p_labels.push("Default".to_string());
        p_values.push("Default".to_string());
    } else {
        for p in profiles {
            let lbl = if p.user_name.is_empty() {
                format!("{} ({})", p.name, p.directory)
            } else {
                format!("{} — {} ({})", p.name, p.user_name, p.directory)
            };
            p_labels.push(lbl);
            p_values.push(p.directory.clone());
        }
    }
    let p_refs: Vec<&str> = p_labels.iter().map(String::as_str).collect();
    let p_model = gtk4::StringList::new(&p_refs);
    let prof_row = adw::ComboRow::builder()
        .title("Browser Profile")
        .subtitle("Applies to Chrome, Brave, Chromium, Edge, and Vivaldi")
        .model(&p_model)
        .build();
    let cur_p = proj.config.chrome_profile.as_deref().unwrap_or("Default");
    let p_idx = p_values.iter().position(|v| v == cur_p).unwrap_or(0) as u32;
    prof_row.set_selected(p_idx);

    group.add(&browser_row);
    group.add(&custom_row);
    group.add(&prof_row);
    panel.append(&group);

    // URLs Card
    let urls_card = gtk4::Box::new(gtk4::Orientation::Vertical, 10);
    urls_card.add_css_class("card");
    urls_card.add_css_class("tab-panel");

    let urls_title = gtk4::Label::new(Some("Project URLs"));
    urls_title.set_halign(gtk4::Align::Start);
    urls_title.set_xalign(0.0);
    urls_title.add_css_class("heading");
    urls_card.append(&urls_title);

    let urls_hint = gtk4::Label::new(Some(
        "One URL per line — supports http://, https://, and local file:// paths.",
    ));
    urls_hint.set_halign(gtk4::Align::Start);
    urls_hint.set_xalign(0.0);
    urls_hint.add_css_class("subtitle-small");
    urls_card.append(&urls_hint);

    let urls_scroll = gtk4::ScrolledWindow::new();
    urls_scroll.set_min_content_height(96);
    urls_scroll.add_css_class("urls-frame");

    let urls_tv = gtk4::TextView::new();
    urls_tv.add_css_class("monospace");
    urls_tv.set_left_margin(10);
    urls_tv.set_right_margin(10);
    urls_tv.set_top_margin(8);
    urls_tv.set_bottom_margin(8);

    let effective_urls = match proj.config.urls.as_ref() {
        Some(u) if !u.is_empty() => u.clone(),
        _ => proj.detected_urls.clone(),
    };
    urls_tv.buffer().set_text(&effective_urls.join("\n"));
    urls_scroll.set_child(Some(&urls_tv));
    urls_card.append(&urls_scroll);

    let btn_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
    let save_btn = gtk4::Button::with_label("Save Browser & URLs");
    save_btn.add_css_class("suggested-action");
    save_btn.add_css_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let b_cb = browser_row.clone();
        let b_cust = custom_row.clone();
        let p_cb = prof_row.clone();
        let tv = urls_tv.clone();
        save_btn.connect_clicked(move |_| {
            let b_sel = b_values
                .get(b_cb.selected() as usize)
                .cloned()
                .unwrap_or_default();
            let b_custom_val = b_cust.text().trim().to_string();
            let p_sel = p_values
                .get(p_cb.selected() as usize)
                .cloned()
                .unwrap_or_else(|| "Default".to_string());
            let buf = tv.buffer();
            let (s, e) = buf.bounds();
            let raw = buf.text(&s, &e, false).to_string();
            let parsed_urls: Vec<String> = raw
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .map(String::from)
                .collect();

            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.browser = if b_sel.is_empty() { None } else { Some(b_sel) };
                    cfg.browser_custom_command = if b_custom_val.is_empty() {
                        None
                    } else {
                        Some(b_custom_val)
                    };
                    cfg.chrome_profile = Some(p_sel);
                    cfg.urls = if parsed_urls.is_empty() {
                        None
                    } else {
                        Some(parsed_urls)
                    };
                },
                Some("Saved browser & URL settings"),
            );
        });
    }
    btn_row.append(&save_btn);

    if !proj.detected_urls.is_empty() {
        let reset_btn = gtk4::Button::with_label("Use Auto-Detected URLs");
        reset_btn.add_css_class("manage-action-btn");
        let c = ctrl.clone();
        let pname = proj.name.clone();
        reset_btn.connect_clicked(move |_| {
            c.update_project_config(
                &pname,
                |cfg| cfg.urls = None,
                Some("Reset URLs to auto-detected"),
            );
        });
        btn_row.append(&reset_btn);
    }
    urls_card.append(&btn_row);

    if !effective_urls.is_empty() && proj.config.browser.as_deref() != Some("none") {
        let quick_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
        quick_row.set_halign(gtk4::Align::Start);
        quick_row.set_margin_top(4);
        for url in &effective_urls {
            let chip = gtk4::Button::with_label(url);
            chip.add_css_class("port-badge");
            chip.add_css_class("port-badge-http");
            let c = ctrl.clone();
            let p = proj.clone();
            let u = url.clone();
            chip.connect_clicked(move |_| c.open_browser(&p, Some(vec![u.clone()])));
            quick_row.append(&chip);
        }
        urls_card.append(&quick_row);
    }

    panel.append(&urls_card);
}

fn build_docker_tab(panel: &gtk4::Box, ctrl: &Rc<AppController>, proj: &ProjectInfo) {
    let cf = proj
        .compose_file
        .as_deref()
        .unwrap_or("docker-compose.yml");
    let title = gtk4::Label::new(None);
    title.set_halign(gtk4::Align::Start);
    title.set_xalign(0.0);
    title.set_markup(&format!(
        "<b>Docker Containers</b>  <span alpha='65%'>({})</span>",
        glib::markup_escape_text(cf)
    ));
    panel.append(&title);

    let grid = gtk4::Grid::new();
    grid.set_column_homogeneous(true);
    grid.set_column_spacing(14);
    grid.set_row_spacing(14);

    for (idx, svc) in proj.compose_services.iter().enumerate() {
        let running = proj
            .running_containers
            .iter()
            .find(|c| c.compose_service == *svc);
        let is_wpcli = matches!(svc.to_lowercase().as_str(), "wpcli" | "wp-cli" | "cli");

        let card = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
        card.add_css_class("card");
        card.set_valign(gtk4::Align::Fill);

        // Card header: Status dot + Service name + Status badge | Pinned Shell button
        let card_hdr = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
        card_hdr.add_css_class("service-card-header");

        let dot = make_status_dot(if running.is_some() {
            Some("status-dot-running")
        } else if is_wpcli {
            Some("status-dot-warn")
        } else {
            None
        });
        card_hdr.append(&dot);

        let svc_lbl = gtk4::Label::new(None);
        svc_lbl.set_markup(&format!("<b>{}</b>", glib::markup_escape_text(svc)));
        svc_lbl.set_valign(gtk4::Align::Center);
        card_hdr.append(&svc_lbl);

        let status_pill = if let Some(rc) = running {
            make_pill(&rc.status, Some("status-pill-active"))
        } else if is_wpcli {
            make_pill("On-Demand CLI", Some("status-pill-warn"))
        } else {
            make_pill("Stopped", None)
        };
        card_hdr.append(&status_pill);

        // Spacer pushes Shell button flush right
        let spacer = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
        spacer.set_hexpand(true);
        card_hdr.append(&spacer);

        if running.is_some() {
            let term_key = format!("terminal:{}:{svc}", proj.name);
            let shell_btn = make_bar_button(
                "utilities-terminal-symbolic",
                "Shell",
                ctrl.is_action_pending(&term_key),
                None,
                true,
            );
            shell_btn.set_valign(gtk4::Align::Center);
            shell_btn.set_tooltip_text(Some(&format!("Open interactive shell inside {svc}")));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let sname = svc.clone();
                shell_btn.connect_clicked(move |_| c.open_terminal(&pname, Some(&sname)));
            }
            card_hdr.append(&shell_btn);
        }

        card.append(&card_hdr);

        // Card body
        let card_body = gtk4::Box::new(gtk4::Orientation::Vertical, 8);
        card_body.add_css_class("service-card-body");

        if is_wpcli {
            let wp_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
            let wp_prefix = gtk4::Label::new(Some("wp"));
            wp_prefix.add_css_class("monospace");
            wp_prefix.add_css_class("status-pill");
            wp_prefix.set_valign(gtk4::Align::Center);

            let wp_entry = gtk4::Entry::new();
            wp_entry.set_hexpand(true);
            wp_entry.add_css_class("monospace");
            wp_entry.set_placeholder_text(Some("plugin list, cache flush, user list..."));
            wp_entry.set_text("plugin list");

            let cmd_key = format!("docker-cmd:{}:{svc}", proj.name);
            let run_btn = make_bar_button(
                "media-playback-start-symbolic",
                "Run",
                ctrl.is_action_pending(&cmd_key),
                Some("suggested-action"),
                false,
            );
            run_btn.set_sensitive(!ctrl.is_action_pending(&cmd_key));

            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let sname = svc.clone();
                let ent = wp_entry.clone();
                run_btn.connect_clicked(move |_| {
                    let arg = ent.text().trim().to_string();
                    let cmd_arg = if arg.is_empty() {
                        "--info".to_string()
                    } else {
                        arg.strip_prefix("wp ")
                            .or_else(|| arg.strip_prefix("WP "))
                            .unwrap_or(&arg)
                            .to_string()
                    };
                    c.run_docker_command(&pname, &sname, &cmd_arg);
                });
            }
            {
                let btn_ref = run_btn.clone();
                wp_entry.connect_activate(move |_| btn_ref.emit_clicked());
            }

            wp_row.append(&wp_prefix);
            wp_row.append(&wp_entry);
            wp_row.append(&run_btn);
            card_body.append(&wp_row);
        } else if let Some(rc) = running {
            let ports = parse_docker_ports(&rc.ports);
            if ports.is_empty() {
                let no_ports = gtk4::Label::new(Some("No exposed ports"));
                no_ports.set_halign(gtk4::Align::Start);
                no_ports.set_xalign(0.0);
                no_ports.add_css_class("subtitle-small");
                card_body.append(&no_ports);
            } else {
                for chunk in ports.chunks(4) {
                    let row_b = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
                    row_b.set_halign(gtk4::Align::Start);
                    for p in chunk {
                        if let Some(url) = &p.url {
                            let b = gtk4::Button::with_label(&p.label);
                            b.add_css_class("port-badge");
                            b.add_css_class("port-badge-http");
                            b.set_tooltip_text(Some(&format!("Open {url}")));
                            let c = ctrl.clone();
                            let proj_c = proj.clone();
                            let u = url.clone();
                            b.connect_clicked(move |_| {
                                c.open_browser(&proj_c, Some(vec![u.clone()]))
                            });
                            row_b.append(&b);
                        } else {
                            let l = gtk4::Label::new(Some(&p.label));
                            l.add_css_class("port-badge");
                            row_b.append(&l);
                        }
                    }
                    card_body.append(&row_b);
                }
            }
        } else {
            let idle =
                gtk4::Label::new(Some("Container not started — click Activate to start stack"));
            idle.set_halign(gtk4::Align::Start);
            idle.set_xalign(0.0);
            idle.add_css_class("subtitle-small");
            card_body.append(&idle);
        }

        card.append(&card_body);

        let col = (idx % 2) as i32;
        let row = (idx / 2) as i32;
        grid.attach(&card, col, row, 1, 1);
    }

    panel.append(&grid);
}

fn build_ssh_tab(panel: &gtk4::Box, ctrl: &Rc<AppController>, proj: &ProjectInfo) {
    let sessions = proj.config.ssh_sessions.clone().unwrap_or_default();

    // =========================================================================
    // 1. SAVED SSH SESSIONS GROUP
    // =========================================================================
    let saved_group = adw::PreferencesGroup::builder()
        .title("Saved SSH Sessions")
        .description("Quick-connect terminals and saved credentials for this project")
        .build();

    if sessions.is_empty() {
        let empty_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 14);
        empty_box.add_css_class("ssh-empty-row");

        let icon_tile = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
        icon_tile.set_size_request(38, 38);
        icon_tile.set_halign(gtk4::Align::Center);
        icon_tile.set_valign(gtk4::Align::Center);
        icon_tile.add_css_class("ssh-icon-tile");
        let icon = gtk4::Image::from_icon_name("network-server-symbolic");
        icon.set_pixel_size(18);
        icon.set_halign(gtk4::Align::Center);
        icon.set_valign(gtk4::Align::Center);
        icon.set_margin_start(10);
        icon.set_margin_end(10);
        icon_tile.append(&icon);
        empty_box.append(&icon_tile);

        let text_col = gtk4::Box::new(gtk4::Orientation::Vertical, 3);
        text_col.set_valign(gtk4::Align::Center);
        text_col.set_hexpand(true);

        let empty_title = gtk4::Label::new(Some("No SSH sessions configured yet"));
        empty_title.set_halign(gtk4::Align::Start);
        empty_title.set_xalign(0.0);
        empty_title.add_css_class("heading");
        text_col.append(&empty_title);

        let empty_sub = gtk4::Label::new(Some(
            "Add a production, staging, or bastion server below to test connectivity or connect with one click.",
        ));
        empty_sub.set_halign(gtk4::Align::Start);
        empty_sub.set_xalign(0.0);
        empty_sub.set_wrap(true);
        empty_sub.add_css_class("subtitle-small");
        text_col.append(&empty_sub);

        empty_box.append(&text_col);

        let empty_row = adw::PreferencesRow::builder()
            .activatable(false)
            .selectable(false)
            .child(&empty_box)
            .build();
        saved_group.add(&empty_row);
    } else {
        for sess in &sessions {
            let row_body = gtk4::Box::new(gtk4::Orientation::Vertical, 8);
            row_body.add_css_class("ssh-row");

            let top = gtk4::Box::new(gtk4::Orientation::Horizontal, 12);

            let icon_tile = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
            icon_tile.set_size_request(38, 38);
            icon_tile.set_halign(gtk4::Align::Center);
            icon_tile.set_valign(gtk4::Align::Center);
            icon_tile.add_css_class("ssh-icon-tile");
            let icon = gtk4::Image::from_icon_name("network-server-symbolic");
            icon.set_pixel_size(18);
            icon.set_halign(gtk4::Align::Center);
            icon.set_valign(gtk4::Align::Center);
            icon.set_margin_start(10);
            icon.set_margin_end(10);
            icon_tile.append(&icon);
            top.append(&icon_tile);

            let info = gtk4::Box::new(gtk4::Orientation::Vertical, 4);
            info.set_hexpand(true);
            info.set_valign(gtk4::Align::Center);

            let title_line = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
            let name = sess
                .label
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("SSH Session");
            let name_lbl = gtk4::Label::new(Some(name));
            name_lbl.set_halign(gtk4::Align::Start);
            name_lbl.set_xalign(0.0);
            name_lbl.add_css_class("heading");
            title_line.append(&name_lbl);

            if sess
                .password
                .as_deref()
                .map(|p| !p.is_empty())
                .unwrap_or(false)
            {
                let pwd_pill = gtk4::Label::new(Some("Password saved"));
                pwd_pill.set_valign(gtk4::Align::Center);
                pwd_pill.add_css_class("status-pill");
                title_line.append(&pwd_pill);
            }
            info.append(&title_line);

            let cmd_lbl = gtk4::Label::new(Some(&sess.command));
            cmd_lbl.set_halign(gtk4::Align::Start);
            cmd_lbl.set_xalign(0.0);
            cmd_lbl.set_selectable(true);
            cmd_lbl.set_wrap(true);
            cmd_lbl.add_css_class("monospace");
            cmd_lbl.add_css_class("subtitle-small");
            info.append(&cmd_lbl);

            top.append(&info);

            let btn_box = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
            btn_box.set_valign(gtk4::Align::Center);

            let test_status = ctrl.ssh_test_status(&sess.id);
            let is_testing = test_status.as_ref().map(|(t, _, _)| *t).unwrap_or(false);

            let test_btn = make_bar_button(
                "network-transmit-receive-symbolic",
                "Test",
                is_testing,
                None,
                false,
            );
            test_btn.set_valign(gtk4::Align::Center);
            test_btn.set_sensitive(!is_testing);
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let s = sess.clone();
                test_btn.connect_clicked(move |_| c.test_ssh(&pname, &s.id, &s));
            }
            btn_box.append(&test_btn);

            let conn_key = format!("ssh:{}:{}", proj.name, sess.id);
            let conn_btn = make_bar_button(
                "utilities-terminal-symbolic",
                "Connect",
                ctrl.is_action_pending(&conn_key),
                Some("suggested-action"),
                false,
            );
            conn_btn.set_valign(gtk4::Align::Center);
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let s = sess.clone();
                conn_btn.connect_clicked(move |_| c.open_ssh(&pname, &s, &conn_key));
            }
            btn_box.append(&conn_btn);

            let del_btn = gtk4::Button::from_icon_name("user-trash-symbolic");
            del_btn.set_valign(gtk4::Align::Center);
            del_btn.set_tooltip_text(Some("Remove SSH Session"));
            del_btn.add_css_class("destructive-action");
            del_btn.add_css_class("manage-action-btn");
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let sid = sess.id.clone();
                del_btn.connect_clicked(move |_| {
                    c.clear_ssh_test_status(&sid);
                    c.update_project_config(
                        &pname,
                        |cfg| {
                            if let Some(list) = cfg.ssh_sessions.as_mut() {
                                list.retain(|item| item.id != sid);
                            }
                        },
                        Some("Removed SSH session"),
                    );
                });
            }
            btn_box.append(&del_btn);

            top.append(&btn_box);
            row_body.append(&top);

            if let Some((testing, ok_opt, msg_opt)) = test_status {
                if !testing {
                    if let (Some(ok), Some(msg)) = (ok_opt, msg_opt) {
                        let res = gtk4::Label::new(Some(&format!(
                            "{} {}",
                            if ok { "✓" } else { "✗" },
                            msg
                        )));
                        res.set_halign(gtk4::Align::Start);
                        res.set_xalign(0.0);
                        res.set_margin_start(50);
                        res.set_wrap(true);
                        res.add_css_class("status-pill");
                        res.add_css_class(if ok {
                            "status-pill-active"
                        } else {
                            "status-pill-warn"
                        });
                        row_body.append(&res);
                    }
                }
            }

            let pref_row = adw::PreferencesRow::builder()
                .activatable(false)
                .selectable(false)
                .child(&row_body)
                .build();
            saved_group.add(&pref_row);
        }
    }

    panel.append(&saved_group);

    // =========================================================================
    // 2. ADD SSH SESSION GROUP (Native libadwaita EntryRow + PasswordEntryRow)
    // =========================================================================
    let add_group = adw::PreferencesGroup::builder()
        .title("Add SSH Session")
        .description("Save a host command to launch in your terminal with one click")
        .build();

    let lbl_row = adw::EntryRow::builder()
        .title("Session Label (e.g. Production, Staging)")
        .build();

    let cmd_row = adw::EntryRow::builder()
        .title("SSH Command (e.g. ssh user@server.com -p 22)")
        .build();
    cmd_row.add_css_class("monospace");

    let pass_row = adw::PasswordEntryRow::builder()
        .title("Password (optional — auto-filled via sshpass / expect)")
        .build();

    add_group.add(&lbl_row);
    add_group.add(&cmd_row);
    add_group.add(&pass_row);
    panel.append(&add_group);

    let submit_action = {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let lr = lbl_row.clone();
        let cr = cmd_row.clone();
        let pr = pass_row.clone();
        Rc::new(move || {
            let cmd = cr.text().trim().to_string();
            if cmd.is_empty() {
                c.show_toast("Please enter an SSH command (e.g. ssh user@host)");
                cr.grab_focus();
                return;
            }
            let lbl = lr.text().trim().to_string();
            let pwd = pr.text().to_string();
            let new_sess = SshSessionConfig {
                id: format!("ssh-{}", chrono::Utc::now().timestamp_millis()),
                label: if lbl.is_empty() { None } else { Some(lbl) },
                command: cmd,
                password: if pwd.is_empty() { None } else { Some(pwd) },
            };
            c.update_project_config(
                &pname,
                |cfg| {
                    let list = cfg.ssh_sessions.get_or_insert_with(Vec::new);
                    list.push(new_sess);
                },
                Some("Added SSH session"),
            );
        })
    };

    // Allow pressing Enter in any field to add the session
    {
        let submit = submit_action.clone();
        lbl_row.connect_entry_activated(move |_| submit());
    }
    {
        let submit = submit_action.clone();
        cmd_row.connect_entry_activated(move |_| submit());
    }
    {
        let submit = submit_action.clone();
        pass_row.connect_entry_activated(move |_| submit());
    }

    // Compact left-aligned footer row directly below the form group
    let action_row = gtk4::Box::new(gtk4::Orientation::Horizontal, 12);

    let add_btn = make_bar_button(
        "list-add-symbolic",
        "Add SSH Session",
        false,
        Some("suggested-action"),
        false,
    );
    add_btn.set_halign(gtk4::Align::Start);
    {
        let submit = submit_action.clone();
        add_btn.connect_clicked(move |_| submit());
    }
    action_row.append(&add_btn);

    let hint_lbl = gtk4::Label::new(Some("Press Enter in any field or click Add"));
    hint_lbl.set_valign(gtk4::Align::Center);
    hint_lbl.add_css_class("subtitle-small");
    action_row.append(&hint_lbl);

    panel.append(&action_row);
}
