use crate::launchers::{project_can_activate, project_has_web};
use crate::models::{FilterMode, ProjectInfo};
use crate::ui::AppController;
use gtk::prelude::*;
use std::rc::Rc;

fn format_running_summary(proj: &ProjectInfo) -> String {
    let mut parts = Vec::new();
    for c in &proj.running_containers {
        if !c.compose_service.is_empty() {
            parts.push(c.compose_service.clone());
        } else {
            parts.push(c.name.clone());
        }
    }
    for s in &proj.running_servers {
        if let Some(port) = s.port {
            parts.push(format!("{} :{}", s.name, port));
        } else {
            parts.push(s.name.clone());
        }
    }
    parts.join(", ")
}

fn make_status_dot(running: bool) -> gtk::Box {
    let dot = gtk::Box::new(gtk::Orientation::Horizontal, 0);
    dot.set_size_request(9, 9);
    dot.set_halign(gtk::Align::Center);
    dot.set_valign(gtk::Align::Center);
    dot.style_context().add_class("status-dot");
    if running {
        dot.style_context().add_class("status-dot-running");
    }
    dot
}

fn make_action_button(
    icon_name: &str,
    label: &str,
    pending: bool,
    style_class: Option<&str>,
    size_group: &gtk::SizeGroup,
) -> gtk::Button {
    let btn = gtk::Button::new();
    btn.style_context().add_class("row-action-btn");
    if let Some(cls) = style_class {
        btn.style_context().add_class(cls);
    }

    let inner = gtk::Box::new(gtk::Orientation::Horizontal, 5);
    inner.set_halign(gtk::Align::Center);
    inner.set_valign(gtk::Align::Center);
    if pending {
        let spin = gtk::Spinner::new();
        spin.start();
        inner.pack_start(&spin, false, false, 0);
    } else {
        let img = gtk::Image::from_icon_name(Some(icon_name), gtk::IconSize::Menu);
        inner.pack_start(&img, false, false, 0);
    }
    let lbl = gtk::Label::new(Some(label));
    inner.pack_start(&lbl, false, false, 0);
    btn.add(&inner);
    size_group.add_widget(&btn);
    btn
}

pub fn build_project_list_widget(ctrl: &Rc<AppController>) -> gtk::Box {
    let wrapper = gtk::Box::new(gtk::Orientation::Vertical, 0);
    wrapper.set_vexpand(true);

    // Pixel-exact column alignment via GTK SizeGroups
    let col1_group = gtk::SizeGroup::new(gtk::SizeGroupMode::Horizontal);
    let col3_group = gtk::SizeGroup::new(gtk::SizeGroupMode::Horizontal);
    let btn_group = gtk::SizeGroup::new(gtk::SizeGroupMode::Both);

    // Solid, opaque Table Column Header (PROJECT | DETAILS | ACTIONS)
    let header = gtk::Box::new(gtk::Orientation::Horizontal, 16);
    header.style_context().add_class("table-header");

    let h_proj = gtk::Label::new(Some("PROJECT"));
    h_proj.set_halign(gtk::Align::Start);
    h_proj.set_xalign(0.0);
    h_proj.set_width_request(290);
    h_proj.style_context().add_class("section-title");
    col1_group.add_widget(&h_proj);

    let h_det = gtk::Label::new(Some("DETAILS"));
    h_det.set_halign(gtk::Align::Start);
    h_det.set_xalign(0.0);
    h_det.set_hexpand(true);
    h_det.style_context().add_class("section-title");

    let h_act = gtk::Label::new(Some("ACTIONS"));
    h_act.set_halign(gtk::Align::Start);
    h_act.set_xalign(0.0);
    h_act.style_context().add_class("section-title");
    col3_group.add_widget(&h_act);

    header.pack_start(&h_proj, false, false, 0);
    header.pack_start(&h_det, true, true, 0);
    header.pack_end(&h_act, false, false, 0);
    wrapper.pack_start(&header, false, false, 0);

    let scroll = gtk::ScrolledWindow::new(gtk::Adjustment::NONE, gtk::Adjustment::NONE);
    scroll.set_vexpand(true);
    scroll.set_policy(gtk::PolicyType::Never, gtk::PolicyType::Automatic);

    let list_box = gtk::Box::new(gtk::Orientation::Vertical, 0);

    let filtered = ctrl.filtered_projects();
    let filter_mode = ctrl.filter_mode();
    let search_q = ctrl.search_text();
    let any_busy = ctrl.is_any_busy();
    let busy_proj = ctrl.busy_project();

    if filtered.is_empty() {
        let empty = gtk::Box::new(gtk::Orientation::Vertical, 12);
        empty.set_valign(gtk::Align::Center);
        empty.set_halign(gtk::Align::Center);
        empty.set_margin_top(64);
        empty.set_margin_bottom(64);

        let text = if !search_q.trim().is_empty() {
            format!("No projects match \"{}\"", search_q.trim())
        } else if filter_mode == FilterMode::Favorites {
            "No favorite projects yet.".to_string()
        } else if filter_mode == FilterMode::Running {
            "No active projects right now.".to_string()
        } else {
            "No projects found in this filter.".to_string()
        };
        let lbl = gtk::Label::new(Some(&text));
        lbl.style_context().add_class("dim-label");
        empty.pack_start(&lbl, false, false, 0);

        if search_q.trim().is_empty() && filter_mode == FilterMode::Favorites {
            let show_all = gtk::Button::with_label("Show All Projects");
            show_all.style_context().add_class("suggested-action");
            show_all.style_context().add_class("manage-action-btn");
            let c = ctrl.clone();
            show_all.connect_clicked(move |_| c.set_filter_mode(FilterMode::All));
            empty.pack_start(&show_all, false, false, 0);
        }

        list_box.pack_start(&empty, true, true, 0);
    } else {
        let profiles = ctrl.chrome_profiles();

        for proj in filtered {
            let row = gtk::Box::new(gtk::Orientation::Horizontal, 16);
            row.style_context().add_class("project-row");
            if proj.is_running {
                row.style_context().add_class("project-row-running");
            }

            let is_activating = busy_proj.as_deref() == Some(&proj.name)
                || ctrl.is_action_pending(&format!("activate:{}", proj.name));
            let is_stopping = busy_proj.as_deref() == Some(&proj.name)
                || ctrl.is_action_pending(&format!("stop:{}", proj.name));
            let is_ide = ctrl.is_action_pending(&format!("ide:{}", proj.name));
            let is_browser = ctrl.is_action_pending(&format!("browser:{}", proj.name));
            let is_fav = ctrl.is_action_pending(&format!("favorite:{}", proj.name));
            let is_notes = ctrl.is_action_pending(&format!("notes:{}", proj.name));

            let has_web = project_has_web(&proj);
            let can_activate = project_can_activate(&proj);
            let ide_info = ctrl.get_project_ide_info(&proj);
            let browser_info = ctrl.get_project_browser_info(&proj);
            let switch_summary = ctrl.get_switch_summary(&proj);
            let running_count = proj.running_containers.len() + proj.running_servers.len();
            let running_summary = format_running_summary(&proj);

            // COL 1: Favorite + Status Dot + Project Name + Status Pill
            let col1 = gtk::Box::new(gtk::Orientation::Horizontal, 10);
            col1.set_width_request(290);
            col1.set_hexpand(false);
            col1.set_halign(gtk::Align::Fill);
            col1.set_valign(gtk::Align::Center);
            col1_group.add_widget(&col1);

            let fav_btn = gtk::Button::new();
            fav_btn.set_relief(gtk::ReliefStyle::None);
            fav_btn.set_valign(gtk::Align::Center);
            fav_btn.style_context().add_class("flat-icon-btn");
            let is_favorite = proj.config.favorite.unwrap_or(false);
            if is_fav {
                let sp = gtk::Spinner::new();
                sp.start();
                fav_btn.add(&sp);
                fav_btn.set_sensitive(false);
            } else {
                let star_lbl = gtk::Label::new(Some(if is_favorite { "★" } else { "☆" }));
                star_lbl
                    .style_context()
                    .add_class(if is_favorite { "fav-active" } else { "fav-inactive" });
                fav_btn.add(&star_lbl);
            }
            fav_btn.set_tooltip_text(Some(if is_favorite {
                "Remove from Favorites"
            } else {
                "Add to Favorites"
            }));
            {
                let c = ctrl.clone();
                let p = proj.clone();
                fav_btn.connect_clicked(move |_| c.toggle_favorite(&p));
            }
            col1.pack_start(&fav_btn, false, false, 0);

            let dot = make_status_dot(proj.is_running);
            col1.pack_start(&dot, false, false, 0);

            let name_col = gtk::Box::new(gtk::Orientation::Vertical, 3);
            name_col.set_hexpand(false);
            name_col.set_halign(gtk::Align::Start);
            name_col.set_valign(gtk::Align::Center);

            let title_line = gtk::Box::new(gtk::Orientation::Horizontal, 8);
            title_line.set_halign(gtk::Align::Start);
            title_line.set_valign(gtk::Align::Center);

            let name_btn = gtk::Button::new();
            name_btn.set_relief(gtk::ReliefStyle::None);
            name_btn.set_halign(gtk::Align::Start);
            name_btn.set_valign(gtk::Align::Center);
            name_btn.style_context().add_class("flat-link-btn");
            name_btn.set_tooltip_text(Some(&format!("On Activate: {switch_summary}")));
            let name_lbl = gtk::Label::new(None);
            name_lbl.set_markup(&format!(
                "<b>{}</b>",
                gtk::glib::markup_escape_text(&proj.name)
            ));
            name_lbl.set_xalign(0.0);
            name_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
            name_lbl.set_max_width_chars(20);
            name_btn.add(&name_lbl);
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                name_btn.connect_clicked(move |_| c.select_project(Some(pname.clone())));
            }
            title_line.pack_start(&name_btn, false, false, 0);

            if proj.is_running {
                let badge_txt = if proj.is_self_app {
                    "RUNNING".to_string()
                } else {
                    format!("ACTIVE ({running_count})")
                };
                let badge = gtk::Label::new(Some(&badge_txt));
                badge.style_context().add_class("pill");
                badge.style_context().add_class("pill-active");
                badge.set_valign(gtk::Align::Center);
                title_line.pack_start(&badge, false, false, 0);
            }
            name_col.pack_start(&title_line, false, false, 0);

            if proj.is_running && !running_summary.is_empty() {
                let run_lbl = gtk::Label::new(Some(&format!("Running: {running_summary}")));
                run_lbl.set_halign(gtk::Align::Start);
                run_lbl.set_xalign(0.0);
                run_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
                run_lbl.style_context().add_class("subtitle-small");
                name_col.pack_start(&run_lbl, false, false, 0);
            }

            col1.pack_start(&name_col, false, false, 0);
            row.pack_start(&col1, false, true, 0);

            // COL 2: Details (Primary URL, IDE/Browser profile, Git Remote)
            let col2 = gtk::Box::new(gtk::Orientation::Vertical, 3);
            col2.set_hexpand(true);
            col2.set_halign(gtk::Align::Fill);
            col2.set_valign(gtk::Align::Center);

            let primary_url = if has_web {
                proj.config
                    .urls
                    .as_ref()
                    .and_then(|u| u.first())
                    .or_else(|| proj.detected_urls.first())
                    .cloned()
            } else {
                None
            };

            let url_lbl = gtk::Label::new(None);
            url_lbl.set_halign(gtk::Align::Start);
            url_lbl.set_xalign(0.0);
            url_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
            if let Some(u) = &primary_url {
                let display = if u.starts_with("file://") {
                    let fname = u.rsplit('/').next().unwrap_or("index.html");
                    format!("{fname} (local HTML)")
                } else {
                    u.clone()
                };
                url_lbl.set_text(&display);
                url_lbl.set_tooltip_text(Some(u));
                url_lbl.style_context().add_class("mono");
                url_lbl.style_context().add_class("url-text");
            } else {
                let txt = if proj.config.browser.as_deref() == Some("none") || proj.is_self_app {
                    "Desktop / App Project"
                } else {
                    "No URL configured"
                };
                url_lbl.set_text(txt);
                url_lbl.style_context().add_class("subtitle-small");
            }
            col2.pack_start(&url_lbl, false, false, 0);

            let prof_dir = proj.config.chrome_profile.as_deref().unwrap_or("Default");
            let prof_name = profiles
                .iter()
                .find(|p| p.directory == prof_dir)
                .map(|p| p.name.as_str())
                .unwrap_or("Default");
            let meta_line = if has_web {
                if browser_info.supports_profiles {
                    format!(
                        "IDE: {}  •  {} ({})",
                        ide_info.short_label, browser_info.short_label, prof_name
                    )
                } else {
                    format!("IDE: {}  •  {}", ide_info.short_label, browser_info.short_label)
                }
            } else {
                format!("IDE: {}", ide_info.short_label)
            };
            let meta_lbl = gtk::Label::new(Some(&meta_line));
            meta_lbl.set_halign(gtk::Align::Start);
            meta_lbl.set_xalign(0.0);
            meta_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
            meta_lbl.style_context().add_class("subtitle-small");
            col2.pack_start(&meta_lbl, false, false, 0);

            if let Some(remote) = &proj.git_remote {
                let git_lbl = gtk::Label::new(Some(&format!("⎇ {remote}")));
                git_lbl.set_halign(gtk::Align::Start);
                git_lbl.set_xalign(0.0);
                git_lbl.set_ellipsize(gtk::pango::EllipsizeMode::End);
                git_lbl.set_tooltip_text(Some(remote));
                git_lbl.style_context().add_class("mono");
                git_lbl.style_context().add_class("subtitle-small");
                col2.pack_start(&git_lbl, false, false, 0);
            }

            row.pack_start(&col2, true, true, 0);

            // COL 3: 5 Pixel-Uniform Action Buttons (Activate/Stop, IDE, Browser, Notes, Manage)
            let col3 = gtk::Box::new(gtk::Orientation::Horizontal, 6);
            col3.set_valign(gtk::Align::Center);
            col3.set_halign(gtk::Align::End);
            col3_group.add_widget(&col3);

            let lifecycle_btn = if proj.is_running {
                let b = make_action_button(
                    "media-playback-stop-symbolic",
                    "Stop",
                    is_stopping,
                    Some("destructive-action"),
                    &btn_group,
                );
                b.set_sensitive(!any_busy && !is_stopping);
                b.set_tooltip_text(Some("Stop running containers / servers for this project"));
                let c = ctrl.clone();
                let p = proj.clone();
                b.connect_clicked(move |_| c.request_stop_project(&p));
                b
            } else {
                let style = if can_activate {
                    Some("suggested-action")
                } else {
                    None
                };
                let b = make_action_button(
                    "media-playback-start-symbolic",
                    "Activate",
                    is_activating,
                    style,
                    &btn_group,
                );
                b.set_sensitive(can_activate && !any_busy && !is_activating);
                b.set_tooltip_text(Some(&switch_summary));
                let c = ctrl.clone();
                let pname = proj.name.clone();
                b.connect_clicked(move |_| c.activate_project(&pname));
                b
            };
            col3.pack_start(&lifecycle_btn, false, false, 0);

            // IDE button — always clickable
            let ide_btn = make_action_button(
                "accessories-text-editor-symbolic",
                "IDE",
                is_ide,
                None,
                &btn_group,
            );
            ide_btn.set_sensitive(!is_ide);
            ide_btn.set_tooltip_text(Some(&format!("Open in {}", ide_info.short_label)));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                ide_btn.connect_clicked(move |_| c.open_ide(&pname));
            }
            col3.pack_start(&ide_btn, false, false, 0);

            // Browser button
            let browser_btn = make_action_button(
                "web-browser-symbolic",
                "Browser",
                is_browser,
                None,
                &btn_group,
            );
            browser_btn.set_sensitive(has_web && !is_browser);
            browser_btn.set_tooltip_text(Some(&if has_web {
                format!("Open in {}", browser_info.short_label)
            } else {
                "No browser URL configured for this project".to_string()
            }));
            {
                let c = ctrl.clone();
                let p = proj.clone();
                browser_btn.connect_clicked(move |_| c.open_browser(&p, None));
            }
            col3.pack_start(&browser_btn, false, false, 0);

            // Notes button
            let has_notes = proj
                .config
                .notes
                .as_deref()
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
            let notes_label = if has_notes { "Notes •" } else { "Notes" };
            let notes_btn = make_action_button(
                "document-edit-symbolic",
                notes_label,
                is_notes,
                None,
                &btn_group,
            );
            notes_btn.set_sensitive(!is_notes);
            if let Some(n) = proj.config.notes.as_deref().filter(|s| !s.trim().is_empty()) {
                notes_btn.set_tooltip_text(Some(&format!("Notes: {n}")));
            } else {
                notes_btn.set_tooltip_text(Some("Add or view project notes"));
            }
            {
                let c = ctrl.clone();
                let p = proj.clone();
                notes_btn.connect_clicked(move |_| c.open_notes_dialog(&p));
            }
            col3.pack_start(&notes_btn, false, false, 0);

            // Manage button
            let manage_btn = make_action_button(
                "emblem-system-symbolic",
                "Manage",
                false,
                None,
                &btn_group,
            );
            manage_btn.set_tooltip_text(Some(
                "Configure startup, server, IDE, Browser, Docker, and SSH settings",
            ));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                manage_btn.connect_clicked(move |_| c.select_project(Some(pname.clone())));
            }
            col3.pack_start(&manage_btn, false, false, 0);

            row.pack_end(&col3, false, false, 0);
            list_box.pack_start(&row, false, false, 0);
        }
    }

    scroll.add(&list_box);
    wrapper.pack_start(&scroll, true, true, 0);
    wrapper
}
