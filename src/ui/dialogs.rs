use crate::models::{
    AppSettings, ProjectInfo, BROWSER_OPTIONS, IDE_OPTIONS, TERMINAL_OPTIONS,
};
use gtk4::prelude::*;
use libadwaita as adw;
use libadwaita::prelude::*;
use std::rc::Rc;

pub fn show_confirm_stop_one<F: Fn() + 'static>(
    parent: &adw::ApplicationWindow,
    proj: &ProjectInfo,
    on_confirm: F,
) {
    let body = if proj.is_self_app {
        format!(
            "Stop {}?\n\nThis will close the Orchestrator application.",
            proj.name
        )
    } else {
        format!(
            "Stop all running containers and servers for {}?",
            proj.name
        )
    };

    let dialog = adw::AlertDialog::new(Some("Are you sure?"), Some(&body));
    dialog.add_response("cancel", "Cancel");
    dialog.add_response("stop", &format!("Yes, Stop {}", proj.name));
    dialog.set_response_appearance("stop", adw::ResponseAppearance::Destructive);
    dialog.set_default_response(Some("cancel"));
    dialog.set_close_response("cancel");

    dialog.connect_response(None, move |_, resp| {
        if resp == "stop" {
            on_confirm();
        }
    });
    dialog.present(Some(parent));
}

pub fn show_confirm_stop_all<F: Fn() + 'static>(
    parent: &adw::ApplicationWindow,
    project_names: &[String],
    on_confirm: F,
) {
    let body = format!(
        "Stop all running containers and servers across:\n{}?",
        project_names.join(", ")
    );

    let dialog = adw::AlertDialog::new(Some("Stop All Active Projects?"), Some(&body));
    dialog.add_response("cancel", "Cancel");
    dialog.add_response("stop_all", "Yes, Stop All");
    dialog.set_response_appearance("stop_all", adw::ResponseAppearance::Destructive);
    dialog.set_default_response(Some("cancel"));
    dialog.set_close_response("cancel");

    dialog.connect_response(None, move |_, resp| {
        if resp == "stop_all" {
            on_confirm();
        }
    });
    dialog.present(Some(parent));
}

pub fn show_notes_dialog<F: Fn(String) + 'static>(
    parent: &adw::ApplicationWindow,
    project_name: &str,
    current_notes: &str,
    on_save: F,
) {
    let dialog = adw::Dialog::builder()
        .title(format!("Notes — {project_name}"))
        .content_width(540)
        .content_height(360)
        .build();

    let toolbar = adw::ToolbarView::new();
    let header = adw::HeaderBar::new();
    header.set_show_end_title_buttons(false);
    header.set_show_start_title_buttons(false);

    let cancel_btn = gtk4::Button::with_label("Cancel");
    {
        let dlg = dialog.clone();
        cancel_btn.connect_clicked(move |_| {
            dlg.close();
        });
    }
    header.pack_start(&cancel_btn);

    let save_btn = gtk4::Button::with_label("Save Notes");
    save_btn.add_css_class("suggested-action");
    header.pack_end(&save_btn);

    toolbar.add_top_bar(&header);

    let body = gtk4::Box::new(gtk4::Orientation::Vertical, 10);
    body.set_margin_top(14);
    body.set_margin_bottom(16);
    body.set_margin_start(16);
    body.set_margin_end(16);

    let hint = gtk4::Label::new(Some(
        "Store credential hints, setup notes, or reminders for this project:",
    ));
    hint.set_halign(gtk4::Align::Start);
    hint.set_xalign(0.0);
    hint.add_css_class("dim-label");
    body.append(&hint);

    let scroll = gtk4::ScrolledWindow::new();
    scroll.set_vexpand(true);
    scroll.add_css_class("urls-frame");

    let tv = gtk4::TextView::new();
    tv.set_wrap_mode(gtk4::WrapMode::WordChar);
    tv.set_left_margin(10);
    tv.set_right_margin(10);
    tv.set_top_margin(10);
    tv.set_bottom_margin(10);
    tv.buffer().set_text(current_notes);
    scroll.set_child(Some(&tv));
    body.append(&scroll);

    {
        let dlg = dialog.clone();
        let tv_ref = tv.clone();
        save_btn.connect_clicked(move |_| {
            let buf = tv_ref.buffer();
            let (s, e) = buf.bounds();
            let text = buf.text(&s, &e, false).to_string();
            on_save(text);
            dlg.close();
        });
    }

    toolbar.set_content(Some(&body));
    dialog.set_child(Some(&toolbar));
    dialog.present(Some(parent));
}

pub fn show_about_dialog(parent: &adw::ApplicationWindow, projects_root: &str, count: usize) {
    let about = adw::AboutDialog::builder()
        .application_name("Orchestrator")
        .version("2.0.0 (Pure Rust + GTK4 / libadwaita)")
        .comments(format!(
            "Native Ubuntu 26.04 Project Switcher, Docker Compose & Dev Server Manager.\n\nWorkspace: {projects_root} ({count} projects)\nTheme: Native Ubuntu GTK4 / libadwaita"
        ))
        .license_type(gtk4::License::Gpl30)
        .application_icon("applications-development")
        .build();
    about.present(Some(parent));
}

pub fn show_settings_dialog<F: Fn(AppSettings) + 'static>(
    parent: &adw::ApplicationWindow,
    current: &AppSettings,
    on_save: F,
) {
    let dialog = adw::PreferencesDialog::builder()
        .title("Orchestrator Settings")
        .content_width(640)
        .content_height(540)
        .build();

    // =========================================================================
    // PAGE 1: Tools & Defaults
    // =========================================================================
    let tools_page = adw::PreferencesPage::builder()
        .title("Tools & Defaults")
        .icon_name("applications-engineering-symbolic")
        .build();

    // IDE group
    let ide_group = adw::PreferencesGroup::builder()
        .title("Code Editor / IDE")
        .build();
    let ide_labels: Vec<&str> = IDE_OPTIONS.iter().map(|o| o.label).collect();
    let ide_model = gtk4::StringList::new(&ide_labels);
    let ide_row = adw::ComboRow::builder()
        .title("Default IDE")
        .model(&ide_model)
        .build();
    let ide_idx = IDE_OPTIONS
        .iter()
        .position(|o| o.value == current.ide)
        .unwrap_or(0) as u32;
    ide_row.set_selected(ide_idx);
    let ide_custom_row = adw::EntryRow::builder()
        .title("Custom IDE Command (when Custom is selected)")
        .text(&current.ide_custom_command)
        .build();
    ide_group.add(&ide_row);
    ide_group.add(&ide_custom_row);
    tools_page.add(&ide_group);

    // Browser group
    let browser_group = adw::PreferencesGroup::builder()
        .title("Web Browser")
        .build();
    let browser_labels: Vec<&str> = BROWSER_OPTIONS.iter().map(|o| o.label).collect();
    let browser_model = gtk4::StringList::new(&browser_labels);
    let browser_row = adw::ComboRow::builder()
        .title("Default Browser")
        .model(&browser_model)
        .build();
    let browser_idx = BROWSER_OPTIONS
        .iter()
        .position(|o| o.value == current.browser)
        .unwrap_or(0) as u32;
    browser_row.set_selected(browser_idx);
    let browser_custom_row = adw::EntryRow::builder()
        .title("Custom Browser Command (when Custom is selected)")
        .text(&current.browser_custom_command)
        .build();
    browser_group.add(&browser_row);
    browser_group.add(&browser_custom_row);
    tools_page.add(&browser_group);

    // Terminal group
    let term_group = adw::PreferencesGroup::builder()
        .title("Terminal Emulator")
        .description("Appearance automatically follows your Ubuntu 26.04 desktop theme & accent color.")
        .build();
    let term_labels: Vec<&str> = TERMINAL_OPTIONS.iter().map(|o| o.label).collect();
    let term_model = gtk4::StringList::new(&term_labels);
    let term_row = adw::ComboRow::builder()
        .title("Terminal App")
        .model(&term_model)
        .build();
    let term_idx = TERMINAL_OPTIONS
        .iter()
        .position(|o| o.value == current.terminal)
        .unwrap_or(0) as u32;
    term_row.set_selected(term_idx);
    let term_custom_row = adw::EntryRow::builder()
        .title("Custom Terminal Command (when Custom is selected)")
        .text(&current.terminal_custom_command)
        .build();
    term_group.add(&term_row);
    term_group.add(&term_custom_row);
    tools_page.add(&term_group);

    dialog.add(&tools_page);

    // =========================================================================
    // PAGE 2: Default Startup
    // =========================================================================
    let startup_page = adw::PreferencesPage::builder()
        .title("Default Startup")
        .icon_name("media-playback-start-symbolic")
        .build();
    let startup_group = adw::PreferencesGroup::builder()
        .title("Activation Defaults")
        .description("Applied to newly discovered projects when Activate is clicked:")
        .build();

    let sw_stop_others = adw::SwitchRow::builder()
        .title("Stop other running Docker projects first")
        .active(current.default_startup.stop_others_on_switch)
        .build();
    let sw_start_docker = adw::SwitchRow::builder()
        .title("Start Docker Compose stack (docker compose up -d)")
        .active(current.default_startup.start_docker_on_switch)
        .build();
    let sw_open_ide = adw::SwitchRow::builder()
        .title("Open project in IDE on Activate")
        .active(current.default_startup.open_ide_on_switch)
        .build();
    let sw_open_browser = adw::SwitchRow::builder()
        .title("Open project URLs in Browser on Activate")
        .active(current.default_startup.open_browser_on_switch)
        .build();

    startup_group.add(&sw_stop_others);
    startup_group.add(&sw_start_docker);
    startup_group.add(&sw_open_ide);
    startup_group.add(&sw_open_browser);
    startup_page.add(&startup_group);
    dialog.add(&startup_page);

    // =========================================================================
    // PAGE 3: Projects Folder
    // =========================================================================
    let folder_page = adw::PreferencesPage::builder()
        .title("Projects Folder")
        .icon_name("folder-open-symbolic")
        .build();
    let folder_group = adw::PreferencesGroup::builder()
        .title("Workspace Directory")
        .description("Orchestrator scans subdirectories inside this folder for Docker Compose stacks, local servers, apps, and static HTML projects.")
        .build();

    let folder_entry_row = adw::EntryRow::builder()
        .title("Root Projects Directory")
        .text(&current.projects_root)
        .build();
    let browse_btn = gtk4::Button::builder()
        .label("Browse…")
        .valign(gtk4::Align::Center)
        .build();
    {
        let entry_ref = folder_entry_row.clone();
        let win_ref = parent.clone();
        browse_btn.connect_clicked(move |_| {
            let chooser = gtk4::FileDialog::builder()
                .title("Select Projects Folder")
                .modal(true)
                .build();
            let entry_c = entry_ref.clone();
            chooser.select_folder(
                Some(&win_ref),
                gtk4::gio::Cancellable::NONE,
                move |res| {
                    if let Ok(file) = res {
                        if let Some(path) = file.path() {
                            entry_c.set_text(&path.to_string_lossy());
                        }
                    }
                },
            );
        });
    }
    folder_entry_row.add_suffix(&browse_btn);
    folder_group.add(&folder_entry_row);
    folder_page.add(&folder_group);
    dialog.add(&folder_page);

    // Save automatically on close (native GNOME / Ubuntu Settings pattern)
    let on_save = Rc::new(on_save);
    let base_settings = current.clone();
    dialog.connect_closed(move |_| {
        let mut next = base_settings.clone();
        next.projects_root = folder_entry_row.text().trim().to_string();
        if let Some(opt) = IDE_OPTIONS.get(ide_row.selected() as usize) {
            next.ide = opt.value.to_string();
        }
        next.ide_custom_command = ide_custom_row.text().trim().to_string();
        if let Some(opt) = BROWSER_OPTIONS.get(browser_row.selected() as usize) {
            next.browser = opt.value.to_string();
        }
        next.browser_custom_command = browser_custom_row.text().trim().to_string();
        if let Some(opt) = TERMINAL_OPTIONS.get(term_row.selected() as usize) {
            next.terminal = opt.value.to_string();
        }
        next.terminal_custom_command = term_custom_row.text().trim().to_string();
        next.default_startup.stop_others_on_switch = sw_stop_others.is_active();
        next.default_startup.start_docker_on_switch = sw_start_docker.is_active();
        next.default_startup.open_ide_on_switch = sw_open_ide.is_active();
        next.default_startup.open_browser_on_switch = sw_open_browser.is_active();
        on_save(next);
    });

    dialog.present(Some(parent));
}
