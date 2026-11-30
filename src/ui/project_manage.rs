use crate::launchers::{project_can_activate, project_has_web};
use crate::models::{
    find_browser_option, find_ide_option, ProjectInfo, SshSessionConfig, BROWSER_OPTIONS,
    IDE_OPTIONS,
};
use crate::ui::AppController;
use gtk::prelude::*;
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

fn make_status_dot(extra_class: Option<&str>) -> gtk::Box {
    let dot = gtk::Box::new(gtk::Orientation::Horizontal, 0);
    dot.set_size_request(9, 9);
    dot.set_halign(gtk::Align::Center);
    dot.set_valign(gtk::Align::Center);
    dot.style_context().add_class("status-dot");
    if let Some(cls) = extra_class {
        dot.style_context().add_class(cls);
    }
    dot
}

fn make_bar_button(
    icon_name: &str,
    label: &str,
    pending: bool,
    style_class: Option<&str>,
    compact: bool,
) -> gtk::Button {
    let btn = gtk::Button::new();
    btn.style_context().add_class(if compact {
        "compact-btn"
    } else {
        "manage-action-btn"
    });
    if let Some(cls) = style_class {
        btn.style_context().add_class(cls);
    }
    let inner = gtk::Box::new(gtk::Orientation::Horizontal, 6);
    inner.set_halign(gtk::Align::Center);
    inner.set_valign(gtk::Align::Center);
    if pending {
        let sp = gtk::Spinner::new();
        sp.start();
        inner.pack_start(&sp, false, false, 0);
    } else {
        let img = gtk::Image::from_icon_name(Some(icon_name), gtk::IconSize::Menu);
        inner.pack_start(&img, false, false, 0);
    }
    let lbl = gtk::Label::new(Some(label));
    inner.pack_start(&lbl, false, false, 0);
    btn.add(&inner);
    btn
}

fn make_pill(text: &str, extra_class: Option<&str>) -> gtk::Label {
    let lbl = gtk::Label::new(Some(text));
    lbl.style_context().add_class("pill");
    if let Some(cls) = extra_class {
        lbl.style_context().add_class(cls);
    }
    lbl.set_valign(gtk::Align::Center);
    lbl
}

pub fn build_project_manage_widget(ctrl: &Rc<AppController>, proj: &ProjectInfo) -> gtk::Box {
    let outer = gtk::Box::new(gtk::Orientation::Vertical, 0);
    outer.set_vexpand(true);

    let scroll = gtk::ScrolledWindow::new(gtk::Adjustment::NONE, gtk::Adjustment::NONE);
    scroll.set_vexpand(true);
    scroll.set_policy(gtk::PolicyType::Never, gtk::PolicyType::Automatic);

    let container = gtk::Box::new(gtk::Orientation::Vertical, 14);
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
    // 1. PROJECT OVERVIEW CARD
    // =========================================================================
    let overview_card = gtk::Box::new(gtk::Orientation::Vertical, 0);
    overview_card.style_context().add_class("card-box");

    // Top row: Icon tile + Name + Star + Status pill | Right side capability pills
    let top_row = gtk::Box::new(gtk::Orientation::Horizontal, 14);
    top_row.style_context().add_class("card-top");

    let icon_tile = gtk::Box::new(gtk::Orientation::Horizontal, 0);
    icon_tile.set_size_request(44, 44);
    icon_tile.set_halign(gtk::Align::Center);
    icon_tile.set_valign(gtk::Align::Center);
    icon_tile.style_context().add_class("icon-tile");
    if proj.is_running {
        icon_tile.style_context().add_class("icon-tile-running");
    }
    let tile_icon_name = if proj.has_docker_compose {
        "package-x-generic-symbolic"
    } else if proj.is_self_app {
        "application-x-executable-symbolic"
    } else {
        "folder-symbolic"
    };
    let tile_img = gtk::Image::from_icon_name(Some(tile_icon_name), gtk::IconSize::LargeToolbar);
    tile_img.set_halign(gtk::Align::Center);
    tile_img.set_valign(gtk::Align::Center);
    icon_tile.pack_start(&tile_img, true, true, 0);
    top_row.pack_start(&icon_tile, false, false, 0);

    let title_box = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    title_box.set_valign(gtk::Align::Center);

    let name_lbl = gtk::Label::new(None);
    name_lbl.set_markup(&format!(
        "<span size='x-large' weight='bold'>{}</span>",
        gtk::glib::markup_escape_text(&proj.name)
    ));
    name_lbl.set_valign(gtk::Align::Center);
    title_box.pack_start(&name_lbl, false, false, 0);

    let fav_btn = gtk::Button::new();
    fav_btn.set_relief(gtk::ReliefStyle::None);
    fav_btn.set_valign(gtk::Align::Center);
    fav_btn.style_context().add_class("flat-icon-btn");
    let is_fav = proj.config.favorite.unwrap_or(false);
    if is_fav_busy {
        let sp = gtk::Spinner::new();
        sp.start();
        fav_btn.add(&sp);
        fav_btn.set_sensitive(false);
    } else {
        let star = gtk::Label::new(Some(if is_fav { "★" } else { "☆" }));
        star.style_context()
            .add_class(if is_fav { "fav-active" } else { "fav-inactive" });
        fav_btn.add(&star);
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
    title_box.pack_start(&fav_btn, false, false, 0);

    if proj.is_running {
        let status_txt = if proj.is_self_app {
            "RUNNING".to_string()
        } else {
            format!("ACTIVE ({running_count} running)")
        };
        title_box.pack_start(&make_pill(&status_txt, Some("pill-active")), false, false, 0);
    } else {
        title_box.pack_start(&make_pill("STOPPED", None), false, false, 0);
    }

    top_row.pack_start(&title_box, true, true, 0);

    // Right capability pills (IDE, Browser, Containers)
    let cap_box = gtk::Box::new(gtk::Orientation::Horizontal, 6);
    cap_box.set_valign(gtk::Align::Center);
    cap_box.pack_start(
        &make_pill(&format!("IDE: {}", ide_info.short_label), None),
        false,
        false,
        0,
    );
    if has_web {
        cap_box.pack_start(
            &make_pill(&format!("Web: {}", browser_info.short_label), None),
            false,
            false,
            0,
        );
    }
    if proj.has_docker_compose {
        cap_box.pack_start(
            &make_pill(
                &format!(
                    "Docker: {}/{}",
                    proj.running_containers.len(),
                    proj.compose_services.len()
                ),
                if !proj.running_containers.is_empty() {
                    Some("pill-active")
                } else {
                    None
                },
            ),
            false,
            false,
            0,
        );
    }
    top_row.pack_end(&cap_box, false, false, 0);
    overview_card.pack_start(&top_row, false, false, 0);

    // Bottom 3-column metadata strip: Directory | Repository | On Activate
    let meta_wrapper = gtk::Box::new(gtk::Orientation::Horizontal, 0);
    meta_wrapper.style_context().add_class("card-inner");

    let meta_grid = gtk::Grid::new();
    meta_grid.set_hexpand(true);
    meta_grid.set_column_homogeneous(true);
    meta_grid.set_column_spacing(20);

    let add_meta_col = |col: i32, heading: &str, value: &str, mono: bool| {
        let b = gtk::Box::new(gtk::Orientation::Vertical, 4);
        let h = gtk::Label::new(Some(heading));
        h.set_halign(gtk::Align::Start);
        h.set_xalign(0.0);
        h.style_context().add_class("section-title");
        let v = gtk::Label::new(Some(value));
        v.set_halign(gtk::Align::Start);
        v.set_xalign(0.0);
        v.set_ellipsize(gtk::pango::EllipsizeMode::Middle);
        v.set_selectable(true);
        v.set_tooltip_text(Some(value));
        if mono {
            v.style_context().add_class("mono");
        }
        b.pack_start(&h, false, false, 0);
        b.pack_start(&v, false, false, 0);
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

    meta_wrapper.pack_start(&meta_grid, true, true, 0);
    overview_card.pack_start(&meta_wrapper, false, false, 0);
    container.pack_start(&overview_card, false, false, 0);

    // =========================================================================
    // 2. SEPARATE ACTIONS BAR CARD
    // =========================================================================
    let actions_card = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    actions_card.style_context().add_class("actions-bar");

    let act_label = gtk::Label::new(Some("ACTIONS"));
    act_label.style_context().add_class("section-title");
    act_label.set_valign(gtk::Align::Center);
    act_label.set_margin_end(6);
    actions_card.pack_start(&act_label, false, false, 0);

    // Primary Activate / Stop button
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
    actions_card.pack_start(&lifecycle_btn, false, false, 0);

    let vsep = gtk::Separator::new(gtk::Orientation::Vertical);
    vsep.set_margin_start(4);
    vsep.set_margin_end(4);
    vsep.set_margin_top(4);
    vsep.set_margin_bottom(4);
    actions_card.pack_start(&vsep, false, false, 0);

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
    actions_card.pack_start(&ide_btn, false, false, 0);

    // Browser
    let browser_btn =
        make_bar_button("web-browser-symbolic", "Browser", is_browser_busy, None, false);
    browser_btn.set_sensitive(has_web && !is_browser_busy);
    {
        let c = ctrl.clone();
        let p = proj.clone();
        browser_btn.connect_clicked(move |_| c.open_browser(&p, None));
    }
    actions_card.pack_start(&browser_btn, false, false, 0);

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
    actions_card.pack_start(&term_btn, false, false, 0);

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
    actions_card.pack_start(&notes_btn, false, false, 0);

    // SSH Access (direct button if 1 session, MenuButton popover if >1)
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
        actions_card.pack_start(&ssh_btn, false, false, 0);
    } else if ssh_sessions.len() > 1 {
        let menu_btn = gtk::MenuButton::new();
        menu_btn.style_context().add_class("manage-action-btn");
        let inner = gtk::Box::new(gtk::Orientation::Horizontal, 6);
        inner.set_halign(gtk::Align::Center);
        inner.set_valign(gtk::Align::Center);
        let img = gtk::Image::from_icon_name(Some("network-server-symbolic"), gtk::IconSize::Menu);
        let lbl = gtk::Label::new(Some(&format!("SSH Access ({})", ssh_sessions.len())));
        let arrow = gtk::Image::from_icon_name(Some("pan-down-symbolic"), gtk::IconSize::Menu);
        inner.pack_start(&img, false, false, 0);
        inner.pack_start(&lbl, false, false, 0);
        inner.pack_start(&arrow, false, false, 0);
        menu_btn.add(&inner);

        let popover = gtk::Popover::new(Some(&menu_btn));
        let pop_box = gtk::Box::new(gtk::Orientation::Vertical, 4);
        pop_box.set_margin_top(8);
        pop_box.set_margin_bottom(8);
        pop_box.set_margin_start(8);
        pop_box.set_margin_end(8);
        for sess in &ssh_sessions {
            let item_btn = gtk::Button::new();
            item_btn.set_relief(gtk::ReliefStyle::None);
            let row_b = gtk::Box::new(gtk::Orientation::Vertical, 2);
            let t = gtk::Label::new(Some(
                sess.label
                    .as_deref()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or("SSH Session"),
            ));
            t.set_halign(gtk::Align::Start);
            t.set_xalign(0.0);
            let cmd = gtk::Label::new(Some(&sess.command));
            cmd.set_halign(gtk::Align::Start);
            cmd.set_xalign(0.0);
            cmd.style_context().add_class("mono");
            cmd.style_context().add_class("subtitle-small");
            row_b.pack_start(&t, false, false, 0);
            row_b.pack_start(&cmd, false, false, 0);
            item_btn.add(&row_b);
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
            pop_box.pack_start(&item_btn, false, false, 0);
        }
        pop_box.show_all();
        popover.add(&pop_box);
        menu_btn.set_popover(Some(&popover));
        actions_card.pack_start(&menu_btn, false, false, 0);
    }

    container.pack_start(&actions_card, false, false, 0);

    // =========================================================================
    // 3. GENEROUS SPACING + LABELED "PROJECT SETTINGS" DIVIDER
    // =========================================================================
    let divider_row = gtk::Box::new(gtk::Orientation::Horizontal, 14);
    divider_row.set_margin_top(16);
    divider_row.set_margin_bottom(2);

    let sep_left = gtk::Separator::new(gtk::Orientation::Horizontal);
    sep_left.set_valign(gtk::Align::Center);
    let div_lbl = gtk::Label::new(Some("PROJECT SETTINGS"));
    div_lbl.style_context().add_class("section-title");
    let sep_right = gtk::Separator::new(gtk::Orientation::Horizontal);
    sep_right.set_valign(gtk::Align::Center);

    divider_row.pack_start(&sep_left, true, true, 0);
    divider_row.pack_start(&div_lbl, false, false, 0);
    divider_row.pack_start(&sep_right, true, true, 0);
    container.pack_start(&divider_row, false, false, 0);

    // =========================================================================
    // 4. SETTINGS TABS (Preserved across re-renders!)
    // =========================================================================
    let mut tabs: Vec<(&'static str, String)> = vec![
        ("startup", "Startup & Server".to_string()),
        ("ide", "IDE".to_string()),
        ("browser", "Browser & URLs".to_string()),
    ];
    if proj.has_docker_compose {
        tabs.push((
            "docker",
            format!("Docker ({})", proj.compose_services.len()),
        ));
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

    let tab_bar = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    tab_bar.set_margin_bottom(2);
    for (id, label) in &tabs {
        let btn = gtk::Button::with_label(label);
        btn.style_context().add_class("tab-btn");
        if *id == active_tab {
            btn.style_context().add_class("suggested-action");
        }
        let c = ctrl.clone();
        let tab_id = (*id).to_string();
        btn.connect_clicked(move |_| c.set_active_manage_tab(&tab_id));
        tab_bar.pack_start(&btn, false, false, 0);
    }
    container.pack_start(&tab_bar, false, false, 0);

    // =========================================================================
    // 5. ACTIVE TAB PANEL CARD
    // =========================================================================
    let tab_card = gtk::Box::new(gtk::Orientation::Vertical, 12);
    tab_card.style_context().add_class("tab-panel");

    match active_tab.as_str() {
        "startup" => build_startup_tab(
            &tab_card,
            ctrl,
            proj,
            ide_info.short_label,
            browser_info.short_label,
        ),
        "ide" => build_ide_tab(&tab_card, ctrl, proj, &settings.ide),
        "browser" => build_browser_tab(&tab_card, ctrl, proj, &settings.browser, &profiles),
        "docker" => build_docker_tab(&tab_card, ctrl, proj),
        "ssh" => build_ssh_tab(&tab_card, ctrl, proj),
        _ => build_startup_tab(
            &tab_card,
            ctrl,
            proj,
            ide_info.short_label,
            browser_info.short_label,
        ),
    }

    container.pack_start(&tab_card, false, false, 0);

    scroll.add(&container);
    outer.pack_start(&scroll, true, true, 0);
    outer
}

fn build_startup_tab(
    panel: &gtk::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    ide_label: &str,
    browser_label: &str,
) {
    let title = gtk::Label::new(None);
    title.set_halign(gtk::Align::Start);
    title.set_xalign(0.0);
    title.set_markup("<b>Activation Behavior &amp; Local Server</b>");
    panel.pack_start(&title, false, false, 0);

    let checks_box = gtk::Box::new(gtk::Orientation::Vertical, 6);
    if proj.has_docker_compose {
        let cb_stop = gtk::CheckButton::with_label("Stop other running Docker projects first");
        cb_stop.set_active(proj.config.stop_others_on_switch.unwrap_or(false));
        {
            let c = ctrl.clone();
            let pname = proj.name.clone();
            cb_stop.connect_toggled(move |cb| {
                let val = cb.is_active();
                c.update_project_config(&pname, |cfg| cfg.stop_others_on_switch = Some(val), None);
            });
        }
        checks_box.pack_start(&cb_stop, false, false, 0);

        let cb_docker =
            gtk::CheckButton::with_label("Start Docker Compose stack (docker compose up -d)");
        cb_docker.set_active(proj.config.start_docker_on_switch.unwrap_or(false));
        {
            let c = ctrl.clone();
            let pname = proj.name.clone();
            cb_docker.connect_toggled(move |cb| {
                let val = cb.is_active();
                c.update_project_config(&pname, |cfg| cfg.start_docker_on_switch = Some(val), None);
            });
        }
        checks_box.pack_start(&cb_docker, false, false, 0);
    }

    let cb_ide = gtk::CheckButton::with_label(&format!("Open in {ide_label} on Activate"));
    cb_ide.set_active(proj.config.open_php_storm_on_switch.unwrap_or(true));
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        cb_ide.connect_toggled(move |cb| {
            let val = cb.is_active();
            c.update_project_config(
                &pname,
                |cfg| cfg.open_php_storm_on_switch = Some(val),
                None,
            );
        });
    }
    checks_box.pack_start(&cb_ide, false, false, 0);

    let cb_browser =
        gtk::CheckButton::with_label(&format!("Open URLs in {browser_label} on Activate"));
    cb_browser.set_active(proj.config.open_chrome_on_switch.unwrap_or(false));
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        cb_browser.connect_toggled(move |cb| {
            let val = cb.is_active();
            c.update_project_config(&pname, |cfg| cfg.open_chrome_on_switch = Some(val), None);
        });
    }
    checks_box.pack_start(&cb_browser, false, false, 0);
    panel.pack_start(&checks_box, false, false, 0);

    let sep = gtk::Separator::new(gtk::Orientation::Horizontal);
    sep.set_margin_top(6);
    sep.set_margin_bottom(4);
    panel.pack_start(&sep, false, false, 0);

    let srv_title = gtk::Label::new(None);
    srv_title.set_halign(gtk::Align::Start);
    srv_title.set_xalign(0.0);
    srv_title.set_markup("<b>Local Dev Server / App Command</b>");
    panel.pack_start(&srv_title, false, false, 0);

    let srv_hint_text = if !proj.detected_server_command.is_empty() {
        format!(
            "Auto-detected: {}  (leave blank to use auto-detected command)",
            proj.detected_server_command
        )
    } else {
        "Optional command launched on Activate (e.g. npm run dev, cargo run, python3 -m http.server 8000)".to_string()
    };
    let srv_hint = gtk::Label::new(Some(&srv_hint_text));
    srv_hint.set_halign(gtk::Align::Start);
    srv_hint.set_xalign(0.0);
    srv_hint.set_line_wrap(true);
    srv_hint.style_context().add_class("subtitle-small");
    panel.pack_start(&srv_hint, false, false, 0);

    let cmd_row = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    let cmd_entry = gtk::Entry::new();
    cmd_entry.set_hexpand(true);
    cmd_entry.style_context().add_class("mono");
    cmd_entry.set_placeholder_text(Some(if !proj.detected_server_command.is_empty() {
        &proj.detected_server_command
    } else {
        "e.g. npm run dev"
    }));
    if let Some(cmd) = &proj.config.server_command {
        cmd_entry.set_text(cmd);
    }

    let save_btn = gtk::Button::with_label("Save Command");
    save_btn.style_context().add_class("suggested-action");
    save_btn.style_context().add_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let entry = cmd_entry.clone();
        save_btn.connect_clicked(move |_| {
            let val = entry.text().trim().to_string();
            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.server_command = if val.is_empty() { None } else { Some(val) };
                },
                Some("Updated local server command."),
            );
        });
    }
    cmd_row.pack_start(&cmd_entry, true, true, 0);
    cmd_row.pack_start(&save_btn, false, false, 0);
    panel.pack_start(&cmd_row, false, false, 0);

    if !proj.running_servers.is_empty() {
        let run_box = gtk::Box::new(gtk::Orientation::Vertical, 4);
        run_box.set_margin_top(6);
        let rh = gtk::Label::new(Some("DETECTED RUNNING PROCESSES"));
        rh.set_halign(gtk::Align::Start);
        rh.set_xalign(0.0);
        rh.style_context().add_class("section-title");
        run_box.pack_start(&rh, false, false, 0);
        for s in &proj.running_servers {
            let port_part = s.port.map(|p| format!(" (port :{p})")).unwrap_or_default();
            let line = gtk::Label::new(Some(&format!(
                "• {} [PID {}]{} — {}",
                s.name, s.pid, port_part, s.command
            )));
            line.set_halign(gtk::Align::Start);
            line.set_xalign(0.0);
            line.set_ellipsize(gtk::pango::EllipsizeMode::End);
            line.style_context().add_class("mono");
            run_box.pack_start(&line, false, false, 0);
        }
        panel.pack_start(&run_box, false, false, 0);
    }
}

fn build_ide_tab(
    panel: &gtk::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    global_ide: &str,
) {
    let title = gtk::Label::new(None);
    title.set_halign(gtk::Align::Start);
    title.set_xalign(0.0);
    title.set_markup("<b>IDE / Code Editor Override</b>");
    panel.pack_start(&title, false, false, 0);

    let global_opt = find_ide_option(global_ide);
    let combo = gtk::ComboBoxText::new();
    combo.append(
        Some(""),
        &format!("Use Global Default ({})", global_opt.label),
    );
    for opt in IDE_OPTIONS {
        combo.append(Some(opt.value), opt.label);
    }
    combo.set_active_id(Some(proj.config.ide.as_deref().unwrap_or("")));

    let custom_entry = gtk::Entry::new();
    custom_entry.set_placeholder_text(Some(
        "Custom IDE command (only used when Custom Command is selected)",
    ));
    custom_entry.style_context().add_class("mono");
    custom_entry.set_text(proj.config.ide_custom_command.as_deref().unwrap_or(""));

    let save_row = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    let save_btn = gtk::Button::with_label("Save IDE Settings");
    save_btn.style_context().add_class("suggested-action");
    save_btn.style_context().add_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let cb = combo.clone();
        let ent = custom_entry.clone();
        save_btn.connect_clicked(move |_| {
            let sel = cb.active_id().map(|g| g.to_string()).unwrap_or_default();
            let custom = ent.text().trim().to_string();
            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.ide = if sel.is_empty() { None } else { Some(sel) };
                    cfg.ide_custom_command = if custom.is_empty() { None } else { Some(custom) };
                },
                Some("Saved IDE override."),
            );
        });
    }
    save_row.pack_start(&save_btn, false, false, 0);

    panel.pack_start(&combo, false, false, 0);
    panel.pack_start(&custom_entry, false, false, 0);
    panel.pack_start(&save_row, false, false, 0);
}

fn build_browser_tab(
    panel: &gtk::Box,
    ctrl: &Rc<AppController>,
    proj: &ProjectInfo,
    global_browser: &str,
    profiles: &[crate::models::ChromeProfile],
) {
    let title = gtk::Label::new(None);
    title.set_halign(gtk::Align::Start);
    title.set_xalign(0.0);
    title.set_markup("<b>Browser, Profile &amp; Project URLs</b>");
    panel.pack_start(&title, false, false, 0);

    let global_opt = find_browser_option(global_browser);
    let browser_combo = gtk::ComboBoxText::new();
    browser_combo.append(
        Some(""),
        &format!("Use Global Default ({})", global_opt.label),
    );
    browser_combo.append(Some("none"), "No Browser (Desktop / CLI Project)");
    for opt in BROWSER_OPTIONS {
        browser_combo.append(Some(opt.value), opt.label);
    }
    browser_combo.set_active_id(Some(proj.config.browser.as_deref().unwrap_or("")));

    let custom_entry = gtk::Entry::new();
    custom_entry.set_placeholder_text(Some(
        "Custom Browser command (when Custom Browser is selected)",
    ));
    custom_entry.style_context().add_class("mono");
    custom_entry.set_text(proj.config.browser_custom_command.as_deref().unwrap_or(""));

    let prof_lbl =
        gtk::Label::new(Some("Browser Profile (Chrome / Brave / Chromium / Edge / Vivaldi)"));
    prof_lbl.set_halign(gtk::Align::Start);
    prof_lbl.set_xalign(0.0);
    prof_lbl.style_context().add_class("subtitle-small");

    let prof_combo = gtk::ComboBoxText::new();
    if profiles.is_empty() {
        prof_combo.append(Some("Default"), "Default");
    } else {
        for p in profiles {
            let label = if p.user_name.is_empty() {
                format!("{} ({})", p.name, p.directory)
            } else {
                format!("{} — {} ({})", p.name, p.user_name, p.directory)
            };
            prof_combo.append(Some(&p.directory), &label);
        }
    }
    prof_combo.set_active_id(Some(
        proj.config.chrome_profile.as_deref().unwrap_or("Default"),
    ));

    let urls_lbl = gtk::Label::new(Some(
        "Project URLs (one per line — supports http://, https://, file://)",
    ));
    urls_lbl.set_halign(gtk::Align::Start);
    urls_lbl.set_xalign(0.0);
    urls_lbl.style_context().add_class("subtitle-small");

    let urls_scroll = gtk::ScrolledWindow::new(gtk::Adjustment::NONE, gtk::Adjustment::NONE);
    urls_scroll.set_shadow_type(gtk::ShadowType::In);
    urls_scroll.set_min_content_height(92);

    let urls_tv = gtk::TextView::new();
    urls_tv.style_context().add_class("mono");
    urls_tv.set_left_margin(10);
    urls_tv.set_right_margin(10);
    urls_tv.set_top_margin(8);
    urls_tv.set_bottom_margin(8);

    let effective_urls = match proj.config.urls.as_ref() {
        Some(u) if !u.is_empty() => u.clone(),
        _ => proj.detected_urls.clone(),
    };
    if let Some(buf) = urls_tv.buffer() {
        buf.set_text(&effective_urls.join("\n"));
    }
    urls_scroll.add(&urls_tv);

    let btn_row = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    let save_btn = gtk::Button::with_label("Save Browser & URLs");
    save_btn.style_context().add_class("suggested-action");
    save_btn.style_context().add_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let b_cb = browser_combo.clone();
        let b_custom = custom_entry.clone();
        let p_cb = prof_combo.clone();
        let tv = urls_tv.clone();
        save_btn.connect_clicked(move |_| {
            let b_sel = b_cb.active_id().map(|g| g.to_string()).unwrap_or_default();
            let b_cust = b_custom.text().trim().to_string();
            let p_sel = p_cb
                .active_id()
                .map(|g| g.to_string())
                .unwrap_or_else(|| "Default".to_string());
            let raw_urls = tv
                .buffer()
                .and_then(|b| {
                    let (s, e) = b.bounds();
                    b.text(&s, &e, false).map(|g| g.to_string())
                })
                .unwrap_or_default();
            let parsed_urls: Vec<String> = raw_urls
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .map(String::from)
                .collect();

            c.update_project_config(
                &pname,
                |cfg| {
                    cfg.browser = if b_sel.is_empty() { None } else { Some(b_sel) };
                    cfg.browser_custom_command =
                        if b_cust.is_empty() { None } else { Some(b_cust) };
                    cfg.chrome_profile = Some(p_sel);
                    cfg.urls = if parsed_urls.is_empty() {
                        None
                    } else {
                        Some(parsed_urls)
                    };
                },
                Some("Saved browser and URL settings."),
            );
        });
    }
    btn_row.pack_start(&save_btn, false, false, 0);

    if !proj.detected_urls.is_empty() {
        let reset_btn = gtk::Button::with_label("Use Auto-Detected URLs");
        reset_btn.style_context().add_class("manage-action-btn");
        let c = ctrl.clone();
        let pname = proj.name.clone();
        reset_btn.connect_clicked(move |_| {
            c.update_project_config(
                &pname,
                |cfg| cfg.urls = None,
                Some("Reset URLs to auto-detected."),
            );
        });
        btn_row.pack_start(&reset_btn, false, false, 0);
    }

    panel.pack_start(&browser_combo, false, false, 0);
    panel.pack_start(&custom_entry, false, false, 0);
    panel.pack_start(&prof_lbl, false, false, 2);
    panel.pack_start(&prof_combo, false, false, 0);
    panel.pack_start(&urls_lbl, false, false, 2);
    panel.pack_start(&urls_scroll, false, false, 0);
    panel.pack_start(&btn_row, false, false, 4);

    // Quick-launch URL chips (non-stretched horizontal rows)
    if !effective_urls.is_empty() && proj.config.browser.as_deref() != Some("none") {
        let quick_row = gtk::Box::new(gtk::Orientation::Horizontal, 6);
        quick_row.set_halign(gtk::Align::Start);
        for url in &effective_urls {
            let chip = gtk::Button::with_label(url);
            chip.style_context().add_class("port-badge");
            chip.style_context().add_class("port-badge-http");
            let c = ctrl.clone();
            let p = proj.clone();
            let u = url.clone();
            chip.connect_clicked(move |_| c.open_browser(&p, Some(vec![u.clone()])));
            quick_row.pack_start(&chip, false, false, 0);
        }
        panel.pack_start(&quick_row, false, false, 2);
    }
}

fn build_docker_tab(panel: &gtk::Box, ctrl: &Rc<AppController>, proj: &ProjectInfo) {
    let header_row = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    let title = gtk::Label::new(None);
    title.set_halign(gtk::Align::Start);
    title.set_xalign(0.0);
    let cf = proj
        .compose_file
        .as_deref()
        .unwrap_or("docker-compose.yml");
    title.set_markup(&format!(
        "<b>Docker Containers</b>  <span alpha='65%'>({})</span>",
        gtk::glib::markup_escape_text(cf)
    ));
    header_row.pack_start(&title, true, true, 0);
    panel.pack_start(&header_row, false, false, 0);

    let grid = gtk::Grid::new();
    grid.set_column_homogeneous(true);
    grid.set_column_spacing(14);
    grid.set_row_spacing(14);

    for (idx, svc) in proj.compose_services.iter().enumerate() {
        let running = proj
            .running_containers
            .iter()
            .find(|c| c.compose_service == *svc);
        let is_wpcli = matches!(svc.to_lowercase().as_str(), "wpcli" | "wp-cli" | "cli");

        let card = gtk::Box::new(gtk::Orientation::Vertical, 0);
        card.style_context().add_class("service-card");
        card.set_valign(gtk::Align::Fill);

        // Card header: Status dot + Service name + Status badge | Pinned Shell button
        let card_hdr = gtk::Box::new(gtk::Orientation::Horizontal, 8);
        card_hdr.style_context().add_class("service-card-header");

        let dot = make_status_dot(if running.is_some() {
            Some("status-dot-running")
        } else if is_wpcli {
            Some("status-dot-warn")
        } else {
            None
        });
        card_hdr.pack_start(&dot, false, false, 0);

        let svc_lbl = gtk::Label::new(None);
        svc_lbl.set_markup(&format!(
            "<b>{}</b>",
            gtk::glib::markup_escape_text(svc)
        ));
        svc_lbl.set_valign(gtk::Align::Center);
        card_hdr.pack_start(&svc_lbl, false, false, 0);

        if let Some(rc) = running {
            card_hdr.pack_start(&make_pill(&rc.status, Some("pill-active")), false, false, 0);
        } else if is_wpcli {
            card_hdr.pack_start(&make_pill("On-Demand CLI", Some("pill-warn")), false, false, 0);
        } else {
            card_hdr.pack_start(&make_pill("Stopped", None), false, false, 0);
        }

        if running.is_some() {
            let term_key = format!("terminal:{}:{svc}", proj.name);
            let shell_btn = make_bar_button(
                "utilities-terminal-symbolic",
                "Shell",
                ctrl.is_action_pending(&term_key),
                None,
                true,
            );
            shell_btn.set_valign(gtk::Align::Center);
            shell_btn.set_tooltip_text(Some(&format!("Open interactive shell inside {svc}")));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let sname = svc.clone();
                shell_btn.connect_clicked(move |_| c.open_terminal(&pname, Some(&sname)));
            }
            card_hdr.pack_end(&shell_btn, false, false, 0);
        }

        card.pack_start(&card_hdr, false, false, 0);

        // Card body: Deduplicated clickable port badges OR unified wp-cli command bar
        let card_body = gtk::Box::new(gtk::Orientation::Vertical, 8);
        card_body.style_context().add_class("service-card-body");

        if is_wpcli {
            let wp_row = gtk::Box::new(gtk::Orientation::Horizontal, 6);
            let wp_prefix = gtk::Label::new(Some("wp"));
            wp_prefix.style_context().add_class("mono");
            wp_prefix.style_context().add_class("pill");
            wp_prefix.set_valign(gtk::Align::Center);

            let wp_entry = gtk::Entry::new();
            wp_entry.set_hexpand(true);
            wp_entry.style_context().add_class("mono");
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
                wp_entry.connect_activate(move |_| btn_ref.clicked());
            }

            wp_row.pack_start(&wp_prefix, false, false, 0);
            wp_row.pack_start(&wp_entry, true, true, 0);
            wp_row.pack_start(&run_btn, false, false, 0);
            card_body.pack_start(&wp_row, false, false, 0);
        } else if let Some(rc) = running {
            let ports = parse_docker_ports(&rc.ports);
            if ports.is_empty() {
                let no_ports = gtk::Label::new(Some("No exposed ports"));
                no_ports.set_halign(gtk::Align::Start);
                no_ports.set_xalign(0.0);
                no_ports.style_context().add_class("subtitle-small");
                card_body.pack_start(&no_ports, false, false, 0);
            } else {
                // Tight, non-stretched rows of port badges (4 per row)
                for chunk in ports.chunks(4) {
                    let row_b = gtk::Box::new(gtk::Orientation::Horizontal, 6);
                    row_b.set_halign(gtk::Align::Start);
                    for p in chunk {
                        if let Some(url) = &p.url {
                            let b = gtk::Button::with_label(&p.label);
                            b.style_context().add_class("port-badge");
                            b.style_context().add_class("port-badge-http");
                            b.set_tooltip_text(Some(&format!("Open {url}")));
                            let c = ctrl.clone();
                            let proj_c = proj.clone();
                            let u = url.clone();
                            b.connect_clicked(move |_| c.open_browser(&proj_c, Some(vec![u.clone()])));
                            row_b.pack_start(&b, false, false, 0);
                        } else {
                            let l = gtk::Label::new(Some(&p.label));
                            l.style_context().add_class("port-badge");
                            row_b.pack_start(&l, false, false, 0);
                        }
                    }
                    card_body.pack_start(&row_b, false, false, 0);
                }
            }
        } else {
            let idle =
                gtk::Label::new(Some("Container not started — click Activate to start stack"));
            idle.set_halign(gtk::Align::Start);
            idle.set_xalign(0.0);
            idle.style_context().add_class("subtitle-small");
            card_body.pack_start(&idle, false, false, 0);
        }

        card.pack_start(&card_body, true, true, 0);

        let col = (idx % 2) as i32;
        let row = (idx / 2) as i32;
        grid.attach(&card, col, row, 1, 1);
    }

    panel.pack_start(&grid, false, false, 0);
}

fn build_ssh_tab(panel: &gtk::Box, ctrl: &Rc<AppController>, proj: &ProjectInfo) {
    let title = gtk::Label::new(None);
    title.set_halign(gtk::Align::Start);
    title.set_xalign(0.0);
    title.set_markup("<b>SSH Sessions</b>");
    panel.pack_start(&title, false, false, 0);

    let sessions = proj.config.ssh_sessions.clone().unwrap_or_default();

    if sessions.is_empty() {
        let empty = gtk::Label::new(Some("No SSH sessions configured for this project yet."));
        empty.set_halign(gtk::Align::Start);
        empty.set_xalign(0.0);
        empty.style_context().add_class("subtitle-small");
        panel.pack_start(&empty, false, false, 0);
    } else {
        for sess in &sessions {
            let card = gtk::Box::new(gtk::Orientation::Vertical, 8);
            card.style_context().add_class("ssh-card");

            let top = gtk::Box::new(gtk::Orientation::Horizontal, 8);
            let info = gtk::Box::new(gtk::Orientation::Vertical, 3);
            info.set_hexpand(true);
            info.set_valign(gtk::Align::Center);

            let name = sess
                .label
                .as_deref()
                .filter(|s| !s.trim().is_empty())
                .unwrap_or("SSH Session");
            let name_lbl = gtk::Label::new(None);
            name_lbl.set_halign(gtk::Align::Start);
            name_lbl.set_xalign(0.0);
            name_lbl.set_markup(&format!("<b>{}</b>", gtk::glib::markup_escape_text(name)));

            let cmd_lbl = gtk::Label::new(Some(&sess.command));
            cmd_lbl.set_halign(gtk::Align::Start);
            cmd_lbl.set_xalign(0.0);
            cmd_lbl.set_selectable(true);
            cmd_lbl.style_context().add_class("mono");
            cmd_lbl.style_context().add_class("subtitle-small");

            info.pack_start(&name_lbl, false, false, 0);
            info.pack_start(&cmd_lbl, false, false, 0);
            top.pack_start(&info, true, true, 0);

            let test_status = ctrl.ssh_test_status(&sess.id);
            let is_testing = test_status.as_ref().map(|(t, _, _)| *t).unwrap_or(false);

            let test_btn = make_bar_button(
                "network-transmit-receive-symbolic",
                "Test",
                is_testing,
                None,
                false,
            );
            test_btn.set_valign(gtk::Align::Center);
            test_btn.set_sensitive(!is_testing);
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let s = sess.clone();
                test_btn.connect_clicked(move |_| c.test_ssh(&pname, &s.id, &s));
            }
            top.pack_start(&test_btn, false, false, 0);

            let conn_key = format!("ssh:{}:{}", proj.name, sess.id);
            let conn_btn = make_bar_button(
                "utilities-terminal-symbolic",
                "Connect",
                ctrl.is_action_pending(&conn_key),
                Some("suggested-action"),
                false,
            );
            conn_btn.set_valign(gtk::Align::Center);
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                let s = sess.clone();
                conn_btn.connect_clicked(move |_| c.open_ssh(&pname, &s, &conn_key));
            }
            top.pack_start(&conn_btn, false, false, 0);

            let del_btn =
                gtk::Button::from_icon_name(Some("user-trash-symbolic"), gtk::IconSize::Menu);
            del_btn.set_valign(gtk::Align::Center);
            del_btn.set_tooltip_text(Some("Remove SSH Session"));
            del_btn.style_context().add_class("destructive-action");
            del_btn.style_context().add_class("manage-action-btn");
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
                        Some("Removed SSH session."),
                    );
                });
            }
            top.pack_start(&del_btn, false, false, 0);

            card.pack_start(&top, false, false, 0);

            if let Some((testing, ok_opt, msg_opt)) = test_status {
                if !testing {
                    if let (Some(ok), Some(msg)) = (ok_opt, msg_opt) {
                        let res = gtk::Label::new(Some(&format!(
                            "{} {}",
                            if ok { "✓" } else { "✗" },
                            msg
                        )));
                        res.set_halign(gtk::Align::Start);
                        res.set_xalign(0.0);
                        res.set_line_wrap(true);
                        res.style_context().add_class("pill");
                        res.style_context().add_class(if ok {
                            "pill-active"
                        } else {
                            "pill-warn"
                        });
                        card.pack_start(&res, false, false, 0);
                    }
                }
            }

            panel.pack_start(&card, false, false, 0);
        }
    }

    // Add new SSH session form
    let sep = gtk::Separator::new(gtk::Orientation::Horizontal);
    sep.set_margin_top(6);
    panel.pack_start(&sep, false, false, 0);

    let add_lbl = gtk::Label::new(None);
    add_lbl.set_halign(gtk::Align::Start);
    add_lbl.set_xalign(0.0);
    add_lbl.set_markup("<b>Add SSH Session</b>");
    panel.pack_start(&add_lbl, false, false, 0);

    let form = gtk::Grid::new();
    form.set_column_spacing(10);
    form.set_row_spacing(10);

    let lbl_entry = gtk::Entry::new();
    lbl_entry.set_placeholder_text(Some("Label (e.g. Production, Staging)"));
    lbl_entry.set_hexpand(true);

    let cmd_entry = gtk::Entry::new();
    cmd_entry.set_placeholder_text(Some("SSH Command (e.g. ssh user@server.com -p 22)"));
    cmd_entry.style_context().add_class("mono");
    cmd_entry.set_hexpand(true);

    let pass_box = gtk::Box::new(gtk::Orientation::Horizontal, 6);
    let pass_entry = gtk::Entry::new();
    pass_entry.set_placeholder_text(Some("Password (optional)"));
    pass_entry.set_visibility(false);
    pass_entry.set_hexpand(true);

    let toggle_pass = gtk::ToggleButton::new();
    toggle_pass.set_tooltip_text(Some("Show / hide password"));
    let eye_img = gtk::Image::from_icon_name(Some("view-reveal-symbolic"), gtk::IconSize::Menu);
    toggle_pass.add(&eye_img);
    {
        let pe = pass_entry.clone();
        toggle_pass.connect_toggled(move |tb| pe.set_visibility(tb.is_active()));
    }
    pass_box.pack_start(&pass_entry, true, true, 0);
    pass_box.pack_start(&toggle_pass, false, false, 0);

    let add_btn = gtk::Button::with_label("Add SSH Session");
    add_btn.style_context().add_class("suggested-action");
    add_btn.style_context().add_class("manage-action-btn");
    {
        let c = ctrl.clone();
        let pname = proj.name.clone();
        let le = lbl_entry.clone();
        let ce = cmd_entry.clone();
        let pe = pass_entry.clone();
        add_btn.connect_clicked(move |_| {
            let cmd = ce.text().trim().to_string();
            if cmd.is_empty() {
                return;
            }
            let lbl = le.text().trim().to_string();
            let pwd = pe.text().to_string();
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
                Some("Added SSH session."),
            );
        });
    }

    form.attach(&lbl_entry, 0, 0, 1, 1);
    form.attach(&cmd_entry, 1, 0, 1, 1);
    form.attach(&pass_box, 0, 1, 1, 1);
    form.attach(&add_btn, 1, 1, 1, 1);
    panel.pack_start(&form, false, false, 0);
}
