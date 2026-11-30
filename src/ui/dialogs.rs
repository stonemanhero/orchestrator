use crate::models::{
    AppSettings, ProjectInfo, BROWSER_OPTIONS, IDE_OPTIONS, TERMINAL_OPTIONS,
};
use gtk::prelude::*;

pub fn show_confirm_stop_one(parent: &gtk::ApplicationWindow, proj: &ProjectInfo) -> bool {
    let msg = if proj.is_self_app {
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

    let dialog = gtk::MessageDialog::new(
        Some(parent),
        gtk::DialogFlags::MODAL | gtk::DialogFlags::DESTROY_WITH_PARENT,
        gtk::MessageType::Warning,
        gtk::ButtonsType::None,
        &msg,
    );
    dialog.set_title("Are you sure?");
    dialog.add_button("Cancel", gtk::ResponseType::Cancel);
    let confirm_btn = dialog.add_button(
        &format!("Yes, Stop {}", proj.name),
        gtk::ResponseType::Accept,
    );
    confirm_btn
        .style_context()
        .add_class("destructive-action");

    let resp = dialog.run();
    dialog.close();
    resp == gtk::ResponseType::Accept
}

pub fn show_confirm_stop_all(parent: &gtk::ApplicationWindow, project_names: &[String]) -> bool {
    let msg = format!(
        "Stop all running containers and servers across:\n{}?",
        project_names.join(", ")
    );

    let dialog = gtk::MessageDialog::new(
        Some(parent),
        gtk::DialogFlags::MODAL | gtk::DialogFlags::DESTROY_WITH_PARENT,
        gtk::MessageType::Warning,
        gtk::ButtonsType::None,
        &msg,
    );
    dialog.set_title("Stop All Active Projects");
    dialog.add_button("Cancel", gtk::ResponseType::Cancel);
    let confirm_btn = dialog.add_button("Yes, Stop All", gtk::ResponseType::Accept);
    confirm_btn
        .style_context()
        .add_class("destructive-action");

    let resp = dialog.run();
    dialog.close();
    resp == gtk::ResponseType::Accept
}

pub fn show_notes_dialog(
    parent: &gtk::ApplicationWindow,
    project_name: &str,
    current_notes: &str,
) -> Option<String> {
    let dialog = gtk::Dialog::with_buttons(
        Some(&format!("Project Notes — {project_name}")),
        Some(parent),
        gtk::DialogFlags::MODAL | gtk::DialogFlags::DESTROY_WITH_PARENT,
        &[
            ("Cancel", gtk::ResponseType::Cancel),
            ("Save Notes", gtk::ResponseType::Accept),
        ],
    );
    dialog.set_default_size(520, 320);
    if let Some(save_btn) = dialog.widget_for_response(gtk::ResponseType::Accept) {
        save_btn.style_context().add_class("suggested-action");
    }

    let content = dialog.content_area();
    content.set_margin_top(12);
    content.set_margin_bottom(12);
    content.set_margin_start(14);
    content.set_margin_end(14);
    content.set_spacing(8);

    let hint = gtk::Label::new(Some("Store credentials hints, setup notes, or reminders for this project:"));
    hint.set_halign(gtk::Align::Start);
    hint.style_context().add_class("dim-label");
    content.pack_start(&hint, false, false, 0);

    let scroll = gtk::ScrolledWindow::new(gtk::Adjustment::NONE, gtk::Adjustment::NONE);
    scroll.set_shadow_type(gtk::ShadowType::In);
    scroll.set_vexpand(true);

    let tv = gtk::TextView::new();
    tv.set_wrap_mode(gtk::WrapMode::WordChar);
    tv.set_left_margin(8);
    tv.set_right_margin(8);
    tv.set_top_margin(8);
    tv.set_bottom_margin(8);
    if let Some(buf) = tv.buffer() {
        buf.set_text(current_notes);
    }
    scroll.add(&tv);
    content.pack_start(&scroll, true, true, 0);

    dialog.show_all();
    let resp = dialog.run();
    let result = if resp == gtk::ResponseType::Accept {
        tv.buffer().and_then(|b| {
            let (s, e) = b.bounds();
            b.text(&s, &e, false).map(|g| g.to_string())
        })
    } else {
        None
    };
    dialog.close();
    result
}

pub fn show_about_dialog(parent: &gtk::ApplicationWindow, projects_root: &str, count: usize) {
    let dialog = gtk::AboutDialog::new();
    dialog.set_transient_for(Some(parent));
    dialog.set_modal(true);
    dialog.set_program_name("Orchestrator");
    dialog.set_version(Some("2.0.0 (Pure Rust + GTK3)"));
    dialog.set_comments(Some(&format!(
        "Native Ubuntu Project Switcher, Docker Compose & Dev Server Manager.\n\nWorkspace: {projects_root} ({count} projects)\nTheme: Native Ubuntu GTK Theme"
    )));
    dialog.set_license_type(gtk::License::Gpl30);
    if let Ok(pix) = gtk::gdk_pixbuf::Pixbuf::from_file("assets/icon.png") {
        dialog.set_logo(Some(&pix));
    }
    dialog.run();
    dialog.close();
}

pub fn show_settings_dialog(
    parent: &gtk::ApplicationWindow,
    current: &AppSettings,
) -> Option<AppSettings> {
    let dialog = gtk::Dialog::with_buttons(
        Some("Orchestrator Settings"),
        Some(parent),
        gtk::DialogFlags::MODAL | gtk::DialogFlags::DESTROY_WITH_PARENT,
        &[
            ("Cancel", gtk::ResponseType::Cancel),
            ("Save Settings", gtk::ResponseType::Accept),
        ],
    );
    dialog.set_default_size(580, 440);
    if let Some(save_btn) = dialog.widget_for_response(gtk::ResponseType::Accept) {
        save_btn.style_context().add_class("suggested-action");
    }

    let content = dialog.content_area();
    content.set_margin_top(12);
    content.set_margin_bottom(12);
    content.set_margin_start(14);
    content.set_margin_end(14);
    content.set_spacing(10);

    let notebook = gtk::Notebook::new();
    notebook.set_vexpand(true);

    // TAB 1: General Tools (IDE, Browser, Terminal)
    let tools_box = gtk::Box::new(gtk::Orientation::Vertical, 12);
    tools_box.set_margin_top(14);
    tools_box.set_margin_bottom(14);
    tools_box.set_margin_start(14);
    tools_box.set_margin_end(14);

    let ide_lbl = gtk::Label::new(Some("Default IDE / Code Editor"));
    ide_lbl.set_halign(gtk::Align::Start);
    let ide_combo = gtk::ComboBoxText::new();
    for opt in IDE_OPTIONS {
        ide_combo.append(Some(opt.value), opt.label);
    }
    ide_combo.set_active_id(Some(&current.ide));
    let ide_custom = gtk::Entry::new();
    ide_custom.set_placeholder_text(Some("Custom IDE command (when Custom is selected)"));
    ide_custom.set_text(&current.ide_custom_command);

    let browser_lbl = gtk::Label::new(Some("Default Web Browser"));
    browser_lbl.set_halign(gtk::Align::Start);
    let browser_combo = gtk::ComboBoxText::new();
    for opt in BROWSER_OPTIONS {
        browser_combo.append(Some(opt.value), opt.label);
    }
    browser_combo.set_active_id(Some(&current.browser));
    let browser_custom = gtk::Entry::new();
    browser_custom.set_placeholder_text(Some("Custom Browser command (when Custom is selected)"));
    browser_custom.set_text(&current.browser_custom_command);

    let term_lbl = gtk::Label::new(Some("Terminal Emulator"));
    term_lbl.set_halign(gtk::Align::Start);
    let term_combo = gtk::ComboBoxText::new();
    for opt in TERMINAL_OPTIONS {
        term_combo.append(Some(opt.value), opt.label);
    }
    term_combo.set_active_id(Some(&current.terminal));
    let term_custom = gtk::Entry::new();
    term_custom.set_placeholder_text(Some("Custom Terminal command (when Custom is selected)"));
    term_custom.set_text(&current.terminal_custom_command);

    let theme_note = gtk::Label::new(Some(
        "Appearance: Automatically follows your Ubuntu desktop GTK theme.",
    ));
    theme_note.set_halign(gtk::Align::Start);
    theme_note.style_context().add_class("dim-label");

    tools_box.pack_start(&ide_lbl, false, false, 0);
    tools_box.pack_start(&ide_combo, false, false, 0);
    tools_box.pack_start(&ide_custom, false, false, 0);
    tools_box.pack_start(&browser_lbl, false, false, 4);
    tools_box.pack_start(&browser_combo, false, false, 0);
    tools_box.pack_start(&browser_custom, false, false, 0);
    tools_box.pack_start(&term_lbl, false, false, 4);
    tools_box.pack_start(&term_combo, false, false, 0);
    tools_box.pack_start(&term_custom, false, false, 0);
    tools_box.pack_start(&theme_note, false, false, 6);

    notebook.append_page(&tools_box, Some(&gtk::Label::new(Some("Tools & Defaults"))));

    // TAB 2: Default Startup Behavior
    let startup_box = gtk::Box::new(gtk::Orientation::Vertical, 10);
    startup_box.set_margin_top(14);
    startup_box.set_margin_bottom(14);
    startup_box.set_margin_start(14);
    startup_box.set_margin_end(14);

    let startup_hint = gtk::Label::new(Some(
        "Defaults applied to newly discovered projects when Activate is clicked:",
    ));
    startup_hint.set_halign(gtk::Align::Start);
    startup_hint.style_context().add_class("dim-label");

    let cb_stop_others =
        gtk::CheckButton::with_label("Stop other running Docker projects first");
    cb_stop_others.set_active(current.default_startup.stop_others_on_switch);

    let cb_start_docker =
        gtk::CheckButton::with_label("Start Docker Compose containers (docker compose up -d)");
    cb_start_docker.set_active(current.default_startup.start_docker_on_switch);

    let cb_open_ide = gtk::CheckButton::with_label("Open project in IDE on Activate");
    cb_open_ide.set_active(current.default_startup.open_ide_on_switch);

    let cb_open_browser =
        gtk::CheckButton::with_label("Open project URLs in Browser on Activate");
    cb_open_browser.set_active(current.default_startup.open_browser_on_switch);

    startup_box.pack_start(&startup_hint, false, false, 0);
    startup_box.pack_start(&cb_stop_others, false, false, 4);
    startup_box.pack_start(&cb_start_docker, false, false, 2);
    startup_box.pack_start(&cb_open_ide, false, false, 2);
    startup_box.pack_start(&cb_open_browser, false, false, 2);

    notebook.append_page(&startup_box, Some(&gtk::Label::new(Some("Default Startup"))));

    // TAB 3: Projects Folder
    let folder_box = gtk::Box::new(gtk::Orientation::Vertical, 10);
    folder_box.set_margin_top(14);
    folder_box.set_margin_bottom(14);
    folder_box.set_margin_start(14);
    folder_box.set_margin_end(14);

    let folder_lbl = gtk::Label::new(Some("Root Projects Directory"));
    folder_lbl.set_halign(gtk::Align::Start);

    let folder_row = gtk::Box::new(gtk::Orientation::Horizontal, 8);
    let folder_entry = gtk::Entry::new();
    folder_entry.set_text(&current.projects_root);
    folder_entry.style_context().add_class("mono");
    folder_entry.set_hexpand(true);

    let browse_btn = gtk::Button::with_label("Browse...");
    {
        let entry_ref = folder_entry.clone();
        let dlg_ref = dialog.clone();
        browse_btn.connect_clicked(move |_| {
            let chooser = gtk::FileChooserDialog::with_buttons(
                Some("Select Projects Folder"),
                Some(&dlg_ref),
                gtk::FileChooserAction::SelectFolder,
                &[
                    ("Cancel", gtk::ResponseType::Cancel),
                    ("Select", gtk::ResponseType::Accept),
                ],
            );
            if chooser.run() == gtk::ResponseType::Accept {
                if let Some(path) = chooser.filename() {
                    entry_ref.set_text(&path.to_string_lossy());
                }
            }
            chooser.close();
        });
    }

    folder_row.pack_start(&folder_entry, true, true, 0);
    folder_row.pack_start(&browse_btn, false, false, 0);

    let folder_hint = gtk::Label::new(Some(
        "Orchestrator scans subdirectories inside this folder for Docker Compose stacks, local servers, apps, and static HTML projects.",
    ));
    folder_hint.set_halign(gtk::Align::Start);
    folder_hint.set_line_wrap(true);
    folder_hint.style_context().add_class("dim-label");

    folder_box.pack_start(&folder_lbl, false, false, 0);
    folder_box.pack_start(&folder_row, false, false, 0);
    folder_box.pack_start(&folder_hint, false, false, 4);

    notebook.append_page(&folder_box, Some(&gtk::Label::new(Some("Projects Folder"))));

    content.pack_start(&notebook, true, true, 0);
    dialog.show_all();

    let resp = dialog.run();
    let result = if resp == gtk::ResponseType::Accept {
        let mut next = current.clone();
        next.projects_root = folder_entry.text().trim().to_string();
        if let Some(id) = ide_combo.active_id() {
            next.ide = id.to_string();
        }
        next.ide_custom_command = ide_custom.text().trim().to_string();
        if let Some(id) = browser_combo.active_id() {
            next.browser = id.to_string();
        }
        next.browser_custom_command = browser_custom.text().trim().to_string();
        if let Some(id) = term_combo.active_id() {
            next.terminal = id.to_string();
        }
        next.terminal_custom_command = term_custom.text().trim().to_string();
        next.default_startup.stop_others_on_switch = cb_stop_others.is_active();
        next.default_startup.start_docker_on_switch = cb_start_docker.is_active();
        next.default_startup.open_ide_on_switch = cb_open_ide.is_active();
        next.default_startup.open_browser_on_switch = cb_open_browser.is_active();
        Some(next)
    } else {
        None
    };

    dialog.close();
    result
}
