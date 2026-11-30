use crate::launchers::{project_can_activate, project_has_web};
use crate::models::{FilterMode, ProjectInfo};
use crate::ui::AppController;
use gtk4::glib;
use gtk4::pango;
use gtk4::prelude::*;
use libadwaita as adw;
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

fn make_status_dot(running: bool) -> gtk4::Box {
    let dot = gtk4::Box::new(gtk4::Orientation::Horizontal, 0);
    dot.set_size_request(9, 9);
    dot.set_halign(gtk4::Align::Center);
    dot.set_valign(gtk4::Align::Center);
    dot.add_css_class("status-dot");
    if running {
        dot.add_css_class("status-dot-running");
    }
    dot
}

fn make_action_button(
    icon_name: &str,
    label: &str,
    pending: bool,
    style_class: Option<&str>,
    size_group: &gtk4::SizeGroup,
) -> gtk4::Button {
    let btn = gtk4::Button::new();
    btn.add_css_class("row-action-btn");
    if let Some(cls) = style_class {
        btn.add_css_class(cls);
    }

    let inner = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
    inner.set_halign(gtk4::Align::Center);
    inner.set_valign(gtk4::Align::Center);
    if pending {
        let spin = gtk4::Spinner::new();
        spin.start();
        inner.append(&spin);
    } else {
        let img = gtk4::Image::from_icon_name(icon_name);
        inner.append(&img);
    }
    let lbl = gtk4::Label::new(Some(label));
    inner.append(&lbl);
    btn.set_child(Some(&inner));
    size_group.add_widget(&btn);
    btn
}

pub fn build_project_list_widget(ctrl: &Rc<AppController>) -> gtk4::Box {
    let wrapper = gtk4::Box::new(gtk4::Orientation::Vertical, 0);
    wrapper.set_vexpand(true);

    // Pixel-exact column alignment via GTK4 SizeGroups
    let col1_group = gtk4::SizeGroup::new(gtk4::SizeGroupMode::Horizontal);
    let col3_group = gtk4::SizeGroup::new(gtk4::SizeGroupMode::Horizontal);
    let btn_group = gtk4::SizeGroup::new(gtk4::SizeGroupMode::Both);

    // Solid, opaque Table Column Header (PROJECT | DETAILS | ACTIONS)
    let header = gtk4::Box::new(gtk4::Orientation::Horizontal, 16);
    header.add_css_class("table-header");

    let h_proj = gtk4::Label::new(Some("PROJECT"));
    h_proj.set_halign(gtk4::Align::Start);
    h_proj.set_xalign(0.0);
    h_proj.set_width_request(290);
    h_proj.add_css_class("section-title");
    col1_group.add_widget(&h_proj);

    let h_det = gtk4::Label::new(Some("DETAILS"));
    h_det.set_halign(gtk4::Align::Start);
    h_det.set_xalign(0.0);
    h_det.set_hexpand(true);
    h_det.add_css_class("section-title");

    let h_act = gtk4::Label::new(Some("ACTIONS"));
    h_act.set_halign(gtk4::Align::Start);
    h_act.set_xalign(0.0);
    h_act.add_css_class("section-title");
    col3_group.add_widget(&h_act);

    header.append(&h_proj);
    header.append(&h_det);
    header.append(&h_act);
    wrapper.append(&header);

    let scroll = gtk4::ScrolledWindow::new();
    scroll.set_vexpand(true);
    scroll.set_policy(gtk4::PolicyType::Never, gtk4::PolicyType::Automatic);

    let list_box = gtk4::Box::new(gtk4::Orientation::Vertical, 0);

    let filtered = ctrl.filtered_projects();
    let filter_mode = ctrl.filter_mode();
    let search_q = ctrl.search_text();
    let any_busy = ctrl.is_any_busy();
    let busy_proj = ctrl.busy_project();

    if filtered.is_empty() {
        let (icon, title, desc) = if !search_q.trim().is_empty() {
            (
                "edit-find-symbolic",
                "No Matching Projects",
                format!("No projects match \"{}\"", search_q.trim()),
            )
        } else if filter_mode == FilterMode::Favorites {
            (
                "starred-symbolic",
                "No Favorite Projects Yet",
                "Star your frequent projects to pin them here for quick switching.".to_string(),
            )
        } else if filter_mode == FilterMode::Running {
            (
                "media-playback-stop-symbolic",
                "No Active Projects",
                "Activate a project to start its Docker stack or local server.".to_string(),
            )
        } else {
            (
                "folder-symbolic",
                "No Projects Found",
                "No projects found in this filter.".to_string(),
            )
        };

        let status = adw::StatusPage::builder()
            .icon_name(icon)
            .title(title)
            .description(desc)
            .vexpand(true)
            .build();

        if search_q.trim().is_empty() && filter_mode == FilterMode::Favorites {
            let show_all = gtk4::Button::with_label("Show All Projects");
            show_all.add_css_class("suggested-action");
            show_all.add_css_class("pill");
            show_all.set_halign(gtk4::Align::Center);
            let c = ctrl.clone();
            show_all.connect_clicked(move |_| c.set_filter_mode(FilterMode::All));
            status.set_child(Some(&show_all));
        }

        list_box.append(&status);
    } else {
        let profiles = ctrl.chrome_profiles();

        for proj in filtered {
            let row = gtk4::Box::new(gtk4::Orientation::Horizontal, 16);
            row.add_css_class("project-row");
            if proj.is_running {
                row.add_css_class("project-row-running");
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
            let col1 = gtk4::Box::new(gtk4::Orientation::Horizontal, 10);
            col1.set_width_request(290);
            col1.set_hexpand(false);
            col1.set_halign(gtk4::Align::Fill);
            col1.set_valign(gtk4::Align::Center);
            col1_group.add_widget(&col1);

            let fav_btn = gtk4::Button::new();
            fav_btn.add_css_class("flat");
            fav_btn.add_css_class("flat-icon-btn");
            fav_btn.set_valign(gtk4::Align::Center);
            let is_favorite = proj.config.favorite.unwrap_or(false);
            if is_fav {
                let sp = gtk4::Spinner::new();
                sp.start();
                fav_btn.set_child(Some(&sp));
                fav_btn.set_sensitive(false);
            } else {
                let star_lbl = gtk4::Label::new(Some(if is_favorite { "★" } else { "☆" }));
                star_lbl.add_css_class(if is_favorite {
                    "fav-active"
                } else {
                    "fav-inactive"
                });
                fav_btn.set_child(Some(&star_lbl));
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
            col1.append(&fav_btn);

            let dot = make_status_dot(proj.is_running);
            col1.append(&dot);

            let name_col = gtk4::Box::new(gtk4::Orientation::Vertical, 3);
            name_col.set_hexpand(false);
            name_col.set_halign(gtk4::Align::Start);
            name_col.set_valign(gtk4::Align::Center);

            let title_line = gtk4::Box::new(gtk4::Orientation::Horizontal, 8);
            title_line.set_halign(gtk4::Align::Start);
            title_line.set_valign(gtk4::Align::Center);

            let name_btn = gtk4::Button::new();
            name_btn.add_css_class("flat");
            name_btn.add_css_class("flat-link-btn");
            name_btn.set_halign(gtk4::Align::Start);
            name_btn.set_valign(gtk4::Align::Center);
            name_btn.set_tooltip_text(Some(&format!("On Activate: {switch_summary}")));
            let name_lbl = gtk4::Label::new(None);
            name_lbl.set_markup(&format!("<b>{}</b>", glib::markup_escape_text(&proj.name)));
            name_lbl.set_xalign(0.0);
            name_lbl.set_ellipsize(pango::EllipsizeMode::End);
            name_lbl.set_max_width_chars(20);
            name_btn.set_child(Some(&name_lbl));
            {
                let c = ctrl.clone();
                let pname = proj.name.clone();
                name_btn.connect_clicked(move |_| c.select_project(Some(pname.clone())));
            }
            title_line.append(&name_btn);

            if proj.is_running {
                let badge_txt = if proj.is_self_app {
                    "RUNNING".to_string()
                } else {
                    format!("ACTIVE ({running_count})")
                };
                let badge = gtk4::Label::new(Some(&badge_txt));
                badge.add_css_class("status-pill");
                badge.add_css_class("status-pill-active");
                badge.set_valign(gtk4::Align::Center);
                title_line.append(&badge);
            }
            name_col.append(&title_line);

            if proj.is_running && !running_summary.is_empty() {
                let run_lbl = gtk4::Label::new(Some(&format!("Running: {running_summary}")));
                run_lbl.set_halign(gtk4::Align::Start);
                run_lbl.set_xalign(0.0);
                run_lbl.set_ellipsize(pango::EllipsizeMode::End);
                run_lbl.add_css_class("subtitle-small");
                name_col.append(&run_lbl);
            }

            col1.append(&name_col);
            row.append(&col1);

            // COL 2: Details (Primary URL, IDE/Browser profile, Git Remote)
            let col2 = gtk4::Box::new(gtk4::Orientation::Vertical, 3);
            col2.set_hexpand(true);
            col2.set_halign(gtk4::Align::Fill);
            col2.set_valign(gtk4::Align::Center);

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

            let url_lbl = gtk4::Label::new(None);
            url_lbl.set_halign(gtk4::Align::Start);
            url_lbl.set_xalign(0.0);
            url_lbl.set_ellipsize(pango::EllipsizeMode::End);
            if let Some(u) = &primary_url {
                let display = if u.starts_with("file://") {
                    let fname = u.rsplit('/').next().unwrap_or("index.html");
                    format!("{fname} (local HTML)")
                } else {
                    u.clone()
                };
                url_lbl.set_text(&display);
                url_lbl.set_tooltip_text(Some(u));
                url_lbl.add_css_class("monospace");
                url_lbl.add_css_class("url-text");
            } else {
                let txt = if proj.config.browser.as_deref() == Some("none") || proj.is_self_app {
                    "Desktop / App Project"
                } else {
                    "No URL configured"
                };
                url_lbl.set_text(txt);
                url_lbl.add_css_class("subtitle-small");
            }
            col2.append(&url_lbl);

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
            let meta_lbl = gtk4::Label::new(Some(&meta_line));
            meta_lbl.set_halign(gtk4::Align::Start);
            meta_lbl.set_xalign(0.0);
            meta_lbl.set_ellipsize(pango::EllipsizeMode::End);
            meta_lbl.add_css_class("subtitle-small");
            col2.append(&meta_lbl);

            if let Some(remote) = &proj.git_remote {
                let git_lbl = gtk4::Label::new(Some(&format!("⎇ {remote}")));
                git_lbl.set_halign(gtk4::Align::Start);
                git_lbl.set_xalign(0.0);
                git_lbl.set_ellipsize(pango::EllipsizeMode::End);
                git_lbl.set_tooltip_text(Some(remote));
                git_lbl.add_css_class("monospace");
                git_lbl.add_css_class("subtitle-small");
                col2.append(&git_lbl);
            }

            row.append(&col2);

            // COL 3: 5 Pixel-Uniform Action Buttons
            let col3 = gtk4::Box::new(gtk4::Orientation::Horizontal, 6);
            col3.set_valign(gtk4::Align::Center);
            col3.set_halign(gtk4::Align::End);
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
            col3.append(&lifecycle_btn);

            // IDE — always clickable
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
            col3.append(&ide_btn);

            // Browser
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
            col3.append(&browser_btn);

            // Notes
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
            col3.append(&notes_btn);

            // Manage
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
            col3.append(&manage_btn);

            row.append(&col3);
            list_box.append(&row);
        }
    }

    scroll.set_child(Some(&list_box));
    wrapper.append(&scroll);
    wrapper
}
