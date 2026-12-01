use crate::launchers::{project_can_activate, project_has_web};
use crate::models::{
    find_browser_option, find_ide_option, FilterMode, LogStream, ProjectInfo, TERMINAL_OPTIONS,
};
use crate::tui::app::{
    AddSshModal, App, ManageTab, NotesModal, Overlay, PickerModal, Screen, SettingsModalState,
    SettingsTab, TextInputModal,
};
use crate::tui::theme;
use ratatui::layout::{Constraint, Direction, Layout, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{
    Block, Borders, Cell, Clear, List, ListItem, ListState, Paragraph, Row, Table, TableState, Wrap,
};
use ratatui::Frame;

pub fn render(f: &mut Frame, app: &mut App) {
    let area = f.area();

    // Vertical layout: Header (1 line) | Main Content (min) | Optional Log Drawer (10 lines) | Footer Bar (2 lines)
    let mut constraints = vec![Constraint::Length(3), Constraint::Min(8)];
    if app.show_logs {
        constraints.push(Constraint::Length(10));
    }
    constraints.push(Constraint::Length(2));

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints(constraints)
        .split(area);

    render_header(f, app, chunks[0]);

    match app.screen.clone() {
        Screen::List => render_project_list(f, app, chunks[1]),
        Screen::Manage(pname) => render_project_manage(f, app, &pname, chunks[1]),
    }

    if app.show_logs {
        render_log_drawer(f, app, chunks[2]);
        render_footer(f, app, chunks[3]);
    } else {
        render_footer(f, app, chunks[2]);
    }

    // Active Modal / Overlay
    match app.overlay.clone() {
        Overlay::None => {}
        Overlay::Settings(st) => render_settings_modal(f, app, &st, area),
        Overlay::TextInput(modal) => render_text_input_modal(f, &modal, area),
        Overlay::Picker(modal) => render_picker_modal(f, &modal, area),
        Overlay::AddSsh(modal) => render_add_ssh_modal(f, &modal, area),
        Overlay::Notes(modal) => render_notes_modal(f, &modal, area),
        Overlay::ConfirmStop { target } => render_confirm_stop_modal(f, target.as_deref(), area),
        Overlay::Help { scroll } => render_help_modal(f, scroll, area),
    }
}

fn render_header(f: &mut Frame, app: &App, area: Rect) {
    let active_names: Vec<&str> = app
        .projects
        .iter()
        .filter(|p| p.is_running && !p.is_self_app)
        .map(|p| p.name.as_str())
        .collect();

    let mut left_spans = vec![
        Span::styled(" ◈ Orchestrator ", theme::title()),
        Span::styled("│ ", theme::muted()),
        Span::styled(&app.settings.projects_root, theme::cyan()),
        Span::styled(format!(" ({})", app.projects.len()), theme::muted()),
    ];

    if let Screen::Manage(ref name) = app.screen {
        left_spans.push(Span::styled("  ›  ", theme::muted()));
        left_spans.push(Span::styled(name.clone(), theme::heading()));
    }

    if app.scanning {
        left_spans.push(Span::styled(
            format!("  {} Scanning...", app.spinner_char()),
            theme::warn(),
        ));
    } else if let Some(ref busy) = app.busy_project {
        left_spans.push(Span::styled(
            format!("  {} Working on {busy}...", app.spinner_char()),
            theme::warn(),
        ));
    } else if app.stopping_all {
        left_spans.push(Span::styled(
            format!("  {} Stopping all...", app.spinner_char()),
            theme::danger(),
        ));
    }

    if !active_names.is_empty() {
        left_spans.push(Span::styled("   ● Active: ", theme::running()));
        left_spans.push(Span::styled(active_names.join(", "), theme::running()));
    }

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(theme::border());
    let header = Paragraph::new(Line::from(left_spans)).block(block);
    f.render_widget(header, area);
}

// =============================================================================
// PROJECT LIST SCREEN
// =============================================================================

fn render_project_list(f: &mut Frame, app: &mut App, area: Rect) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(3), Constraint::Min(5)])
        .split(area);

    // Search + Filter toolbar
    let toolbar_chunks = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Min(24), Constraint::Length(52)])
        .split(chunks[0]);

    let search_border = if app.search_focused {
        theme::border_active()
    } else {
        theme::border()
    };
    let search_text = if app.search.is_empty() && !app.search_focused {
        Span::styled("Search projects... (press /)", theme::muted())
    } else if app.search_focused {
        Span::styled(format!("{}▌", app.search), theme::heading())
    } else {
        Span::styled(app.search.clone(), theme::heading())
    };
    let search_box = Paragraph::new(Line::from(vec![
        Span::styled(" / ", theme::key_badge()),
        search_text,
    ]))
    .block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(search_border),
    );
    f.render_widget(search_box, toolbar_chunks[0]);

    let fav_n = app
        .projects
        .iter()
        .filter(|p| p.config.favorite.unwrap_or(false))
        .count();
    let all_n = app.projects.len();
    let run_n = app.projects.iter().filter(|p| p.is_running).count();
    let doc_n = app.projects.iter().filter(|p| p.has_docker_compose).count();

    let tab_span = |key: &str, label: &str, count: usize, active: bool| -> Span {
        let txt = format!(" [{key}] {label}({count}) ");
        if active {
            Span::styled(txt, theme::active_tab())
        } else {
            Span::styled(txt, theme::muted())
        }
    };

    let filters = Paragraph::new(Line::from(vec![
        tab_span("1", "Fav", fav_n, app.filter == FilterMode::Favorites),
        Span::raw(" "),
        tab_span("2", "All", all_n, app.filter == FilterMode::All),
        Span::raw(" "),
        tab_span("3", "Run", run_n, app.filter == FilterMode::Running),
        Span::raw(" "),
        tab_span("4", "Docker", doc_n, app.filter == FilterMode::Docker),
    ]))
    .block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(theme::border()),
    );
    f.render_widget(filters, toolbar_chunks[1]);

    // Project Table
    let table_area = chunks[1];
    app.list_table_area = table_area;

    let visible_rows = table_area.height.saturating_sub(3) as usize;
    if visible_rows > 0 {
        if app.list_selected < app.list_scroll {
            app.list_scroll = app.list_selected;
        } else if app.list_selected >= app.list_scroll + visible_rows {
            app.list_scroll = app.list_selected + 1 - visible_rows;
        }
    }

    let list = app.filtered_projects();
    if list.is_empty() {
        let msg = if app.scanning {
            "Scanning workspace..."
        } else if !app.search.is_empty() {
            "No projects match your search. Press Esc to clear."
        } else if app.filter == FilterMode::Favorites {
            "No favorites yet. Press [2] for All projects and press [f] to star favorites."
        } else {
            "No projects found in workspace. Press [s] to configure your Projects Directory."
        };
        let empty = Paragraph::new(Line::from(vec![Span::styled(msg, theme::muted())])).block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" Projects "),
        );
        f.render_widget(empty, table_area);
        return;
    }

    let header = Row::new(vec![
        Cell::from(" ★"),
        Cell::from("PROJECT"),
        Cell::from("STATUS"),
        Cell::from("PRIMARY URL / GIT"),
        Cell::from("IDE / DOCKER"),
    ])
    .style(theme::muted().add_modifier(Modifier::BOLD));

    let rows: Vec<Row> = list
        .iter()
        .map(|p| {
            let fav = if p.config.favorite.unwrap_or(false) {
                Span::styled(" ★", theme::warn())
            } else {
                Span::styled(" ·", theme::muted())
            };

            let status = if p.is_running {
                Span::styled("● RUNNING", theme::running())
            } else {
                Span::styled("○ Stopped", theme::muted())
            };

            let url_or_git = p
                .config
                .urls
                .as_ref()
                .and_then(|u| u.first())
                .or_else(|| p.detected_urls.first())
                .map(|u| Span::styled(u.clone(), theme::cyan()))
                .or_else(|| {
                    p.git_remote
                        .as_ref()
                        .map(|g| Span::styled(g.clone(), theme::muted()))
                })
                .unwrap_or_else(|| Span::styled("—", theme::muted()));

            let ide_val = p
                .config
                .ide
                .as_deref()
                .filter(|s| !s.is_empty())
                .unwrap_or(&app.settings.ide);
            let ide_short = find_ide_option(ide_val).short_label;
            let meta = if p.has_docker_compose {
                format!("{ide_short} • {} svc", p.compose_services.len())
            } else if !p.detected_server_command.is_empty()
                || p.config
                    .server_command
                    .as_deref()
                    .map(|s| !s.is_empty())
                    .unwrap_or(false)
            {
                format!("{ide_short} • Server")
            } else {
                ide_short.to_string()
            };

            let name_style = if p.is_running {
                theme::running()
            } else {
                theme::heading()
            };

            Row::new(vec![
                Cell::from(fav),
                Cell::from(Span::styled(p.name.clone(), name_style)),
                Cell::from(status),
                Cell::from(url_or_git),
                Cell::from(Span::styled(meta, theme::muted())),
            ])
        })
        .collect();

    let widths = [
        Constraint::Length(3),
        Constraint::Percentage(24),
        Constraint::Length(11),
        Constraint::Percentage(40),
        Constraint::Percentage(22),
    ];

    let table = Table::new(rows, widths)
        .header(header)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(format!(" Projects ({}) ", list.len())),
        )
        .row_highlight_style(theme::selected_row());

    let mut state = TableState::default().with_selected(Some(app.list_selected));
    *state.offset_mut() = app.list_scroll;
    f.render_stateful_widget(table, table_area, &mut state);
}

// =============================================================================
// MANAGE PROJECT SCREEN
// =============================================================================

fn section_divider<'a>(title: &'a str, width: u16) -> Line<'a> {
    let prefix = format!("── {title} ");
    let fill = (width as usize).saturating_sub(prefix.chars().count() + 1);
    Line::from(vec![
        Span::styled("── ", theme::accent()),
        Span::styled(title.to_uppercase(), theme::accent()),
        Span::styled(format!(" {}", "─".repeat(fill)), theme::muted()),
    ])
}

fn render_project_manage(f: &mut Frame, app: &App, pname: &str, area: Rect) {
    let Some(proj) = app.projects.iter().find(|p| p.name == pname) else {
        let missing = Paragraph::new("Project not found. Press Esc to return.")
            .block(Block::default().borders(Borders::ALL));
        f.render_widget(missing, area);
        return;
    };

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1), // Divider: Project Details
            Constraint::Length(6), // Details card
            Constraint::Length(1), // Divider: Actions
            Constraint::Length(3), // Actions bar
            Constraint::Length(1), // Divider: Project Settings
            Constraint::Length(1), // Tab bar
            Constraint::Min(6),    // Active tab panel
        ])
        .split(area);

    // 1. PROJECT DETAILS
    f.render_widget(
        Paragraph::new(section_divider("Project Details", area.width)),
        chunks[0],
    );
    render_manage_details(f, app, proj, chunks[1]);

    // 2. ACTIONS
    f.render_widget(
        Paragraph::new(section_divider("Actions", area.width)),
        chunks[2],
    );
    render_manage_actions(f, app, proj, chunks[3]);

    // 3. PROJECT SETTINGS
    f.render_widget(
        Paragraph::new(section_divider("Project Settings", area.width)),
        chunks[4],
    );
    render_manage_tabs(f, app, proj, chunks[5]);

    match app.manage_tab {
        ManageTab::Startup => render_tab_startup(f, app, proj, chunks[6]),
        ManageTab::Ide => render_tab_ide(f, app, proj, chunks[6]),
        ManageTab::Browser => render_tab_browser(f, app, proj, chunks[6]),
        ManageTab::Docker => render_tab_docker(f, app, proj, chunks[6]),
        ManageTab::Ssh => render_tab_ssh(f, app, proj, chunks[6]),
    }
}

fn render_manage_details(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let fav = if proj.config.favorite.unwrap_or(false) {
        Span::styled("★ ", theme::warn())
    } else {
        Span::styled("☆ ", theme::muted())
    };
    let status = if proj.is_running {
        Span::styled(" ● RUNNING ", theme::running())
    } else {
        Span::styled(" ○ Stopped ", theme::muted())
    };

    let ide_val = proj
        .config
        .ide
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or(&app.settings.ide);
    let br_val = proj
        .config
        .browser
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or(&app.settings.browser);
    let ide_lbl = find_ide_option(ide_val).short_label;
    let br_lbl = if project_has_web(proj) {
        find_browser_option(br_val).short_label
    } else {
        "No Browser"
    };

    let mut line1 = vec![
        Span::raw(" "),
        fav,
        Span::styled(&proj.name, theme::heading()),
        Span::raw("  "),
        status,
        Span::styled("   │ ", theme::muted()),
        Span::styled(format!("IDE: {ide_lbl}"), theme::cyan()),
        Span::styled("  •  ", theme::muted()),
        Span::styled(format!("Browser: {br_lbl}"), theme::cyan()),
    ];
    if proj.has_docker_compose {
        line1.push(Span::styled("  •  ", theme::muted()));
        line1.push(Span::styled(
            format!("Docker: {} containers", proj.compose_services.len()),
            theme::cyan(),
        ));
    }

    let line2 = Line::from(vec![
        Span::styled(" Directory:   ", theme::muted()),
        Span::raw(&proj.path),
    ]);
    let line3 = Line::from(vec![
        Span::styled(" Repository:  ", theme::muted()),
        Span::raw(proj.git_remote.as_deref().unwrap_or("—")),
    ]);
    let line4 = Line::from(vec![
        Span::styled(" On Activate: ", theme::muted()),
        Span::styled(app.get_switch_summary(proj), theme::accent()),
    ]);

    let p = Paragraph::new(vec![Line::from(line1), line2, line3, line4]).block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(theme::border()),
    );
    f.render_widget(p, area);
}

fn render_manage_actions(f: &mut Frame, _app: &App, proj: &ProjectInfo, area: Rect) {
    let act_span = if proj.is_running {
        Span::styled(" [a] ■ Stop ", theme::danger())
    } else if project_can_activate(proj) {
        Span::styled(" [a] ▶ Activate ", theme::running())
    } else {
        Span::styled(" [a] Activate (n/a) ", theme::muted())
    };

    let browser_span = if project_has_web(proj) {
        Span::styled(" [b] Browser ", theme::heading())
    } else {
        Span::styled(" [b] Browser (n/a) ", theme::muted())
    };

    let notes_dot = if proj
        .config
        .notes
        .as_deref()
        .map(|n| !n.trim().is_empty())
        .unwrap_or(false)
    {
        "●"
    } else {
        ""
    };

    let ssh_n = proj.config.ssh_sessions.as_ref().map(|v| v.len()).unwrap_or(0);
    let mut spans = vec![
        act_span,
        Span::styled(" │ ", theme::muted()),
        Span::styled("[i] IDE", theme::heading()),
        Span::raw("   "),
        browser_span,
        Span::raw("   "),
        Span::styled("[t] Host Terminal", theme::heading()),
        Span::raw("   "),
        Span::styled(format!("[n] Notes{notes_dot}"), theme::heading()),
        Span::raw("   "),
        Span::styled("[f] Favorite", theme::heading()),
    ];
    if ssh_n > 0 {
        spans.push(Span::raw("   "));
        spans.push(Span::styled(format!("[5] SSH ({ssh_n})"), theme::accent()));
    }

    let p = Paragraph::new(Line::from(spans)).block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(theme::border()),
    );
    f.render_widget(p, area);
}

fn render_manage_tabs(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let tabs = app.available_manage_tabs(proj);
    let mut spans = Vec::new();
    for (idx, t) in tabs.iter().enumerate() {
        let num = idx + 1;
        let label = match t {
            ManageTab::Startup => format!(" [{num}] Startup & Server "),
            ManageTab::Ide => format!(" [{num}] IDE "),
            ManageTab::Browser => format!(" [{num}] Browser & URLs "),
            ManageTab::Docker => format!(" [{num}] Docker ({}) ", proj.compose_services.len()),
            ManageTab::Ssh => {
                let n = proj.config.ssh_sessions.as_ref().map(|v| v.len()).unwrap_or(0);
                if n > 0 {
                    format!(" [{num}] SSH ({n}) ")
                } else {
                    format!(" [{num}] SSH ")
                }
            }
        };
        if *t == app.manage_tab {
            spans.push(Span::styled(label, theme::active_tab()));
        } else {
            spans.push(Span::styled(label, theme::muted()));
        }
        spans.push(Span::raw(" "));
    }
    f.render_widget(Paragraph::new(Line::from(spans)), area);
}

fn render_tab_startup(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let mut items: Vec<ListItem> = Vec::new();
    let check = |on: bool| -> Span {
        if on {
            Span::styled("[✓] ", theme::running())
        } else {
            Span::styled("[ ] ", theme::muted())
        }
    };

    if proj.has_docker_compose {
        items.push(ListItem::new(Line::from(vec![
            check(proj.config.stop_others_on_switch.unwrap_or(false)),
            Span::raw("Stop other running Docker projects first"),
        ])));
        items.push(ListItem::new(Line::from(vec![
            check(proj.config.start_docker_on_switch.unwrap_or(false)),
            Span::raw("Start Docker Compose stack (docker compose up -d)"),
        ])));
    }

    items.push(ListItem::new(Line::from(vec![
        check(proj.config.open_php_storm_on_switch.unwrap_or(true)),
        Span::raw("Open project in IDE on Activate"),
    ])));
    items.push(ListItem::new(Line::from(vec![
        check(proj.config.open_chrome_on_switch.unwrap_or(false)),
        Span::raw("Open project URLs in Browser on Activate"),
    ])));

    let srv_val = proj
        .config
        .server_command
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(|s| Span::styled(s.to_string(), theme::cyan()))
        .unwrap_or_else(|| {
            if !proj.detected_server_command.is_empty() {
                Span::styled(
                    format!("(auto: {})", proj.detected_server_command),
                    theme::muted(),
                )
            } else {
                Span::styled("(none — press Enter to set)", theme::muted())
            }
        });

    items.push(ListItem::new(Line::from(vec![
        Span::styled("Server / App Command: ", theme::heading()),
        srv_val,
    ])));

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" Startup & Server  (↑/↓ select • Space/Enter toggle or edit) "),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(app.manage_row));
    f.render_stateful_widget(list, area, &mut st);
}

fn render_tab_ide(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let global_lbl = find_ide_option(&app.settings.ide).label;
    let cur_ide = match proj.config.ide.as_deref().filter(|s| !s.is_empty()) {
        Some(v) => find_ide_option(v).label.to_string(),
        None => format!("Use Global Default ({global_lbl})"),
    };
    let custom_cmd = proj
        .config
        .ide_custom_command
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or("(empty)");

    let items = vec![
        ListItem::new(Line::from(vec![
            Span::styled("Project IDE:        ", theme::heading()),
            Span::styled(format!("◂ {cur_ide} ▸"), theme::cyan()),
        ])),
        ListItem::new(Line::from(vec![
            Span::styled("Custom IDE Command: ", theme::heading()),
            Span::styled(custom_cmd, theme::muted()),
        ])),
    ];

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" IDE Override  (←/→ cycle • Enter pick or edit) "),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(app.manage_row));
    f.render_stateful_widget(list, area, &mut st);
}

fn render_tab_browser(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let global_lbl = find_browser_option(&app.settings.browser).label;
    let cur_br = match proj.config.browser.as_deref().filter(|s| !s.is_empty()) {
        Some("none") => "No Browser".to_string(),
        Some(v) => find_browser_option(v).label.to_string(),
        None => format!("Use Global Default ({global_lbl})"),
    };
    let cur_prof = proj.config.chrome_profile.as_deref().unwrap_or("Default");
    let custom_cmd = proj
        .config
        .browser_custom_command
        .as_deref()
        .filter(|s| !s.is_empty())
        .unwrap_or("(empty)");

    let mut items = vec![
        ListItem::new(Line::from(vec![
            Span::styled("Project Browser:        ", theme::heading()),
            Span::styled(format!("◂ {cur_br} ▸"), theme::cyan()),
        ])),
        ListItem::new(Line::from(vec![
            Span::styled("Browser Profile:        ", theme::heading()),
            Span::styled(format!("◂ {cur_prof} ▸"), theme::cyan()),
        ])),
        ListItem::new(Line::from(vec![
            Span::styled("Custom Browser Command: ", theme::heading()),
            Span::styled(custom_cmd, theme::muted()),
        ])),
    ];

    let urls = proj.config.urls.clone().unwrap_or_default();
    for u in &urls {
        items.push(ListItem::new(Line::from(vec![
            Span::styled("Configured URL:         ", theme::muted()),
            Span::styled(u.clone(), theme::cyan()),
            Span::styled("   [o] open  [d] delete", theme::muted()),
        ])));
    }

    if urls.is_empty() && !proj.detected_urls.is_empty() {
        items.push(ListItem::new(Line::from(vec![
            Span::styled("Auto-detected URLs:     ", theme::muted()),
            Span::styled(proj.detected_urls.join(", "), theme::muted()),
        ])));
    }

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" Browser & URLs  (←/→ cycle • Enter pick/open • [+] add URL • [d] remove URL) "),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(app.manage_row));
    f.render_stateful_widget(list, area, &mut st);
}

fn render_tab_docker(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let items: Vec<ListItem> = proj
        .compose_services
        .iter()
        .map(|svc| {
            let running = proj
                .running_containers
                .iter()
                .find(|c| c.compose_service == *svc);
            let status = if let Some(rc) = running {
                let ports = if rc.ports.is_empty() {
                    String::new()
                } else {
                    format!("  ports: {}", rc.ports)
                };
                Span::styled(format!("● {} {ports}", rc.status), theme::running())
            } else {
                Span::styled("○ Stopped", theme::muted())
            };
            ListItem::new(Line::from(vec![
                Span::styled(format!("{svc:<22}"), theme::heading()),
                status,
            ]))
        })
        .collect();

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" Docker Compose Services  (Enter/[c] container shell • [w] run command • [a] up/down) "),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(app.manage_row));
    f.render_stateful_widget(list, area, &mut st);
}

fn render_tab_ssh(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let sessions = proj.config.ssh_sessions.clone().unwrap_or_default();
    if sessions.is_empty() {
        let p = Paragraph::new(vec![
            Line::raw(""),
            Line::from(vec![Span::styled(
                "  No SSH sessions configured for this project yet.",
                theme::muted(),
            )]),
            Line::from(vec![
                Span::styled("  Press ", theme::muted()),
                Span::styled("[+]", theme::key_badge()),
                Span::styled(" or ", theme::muted()),
                Span::styled("[Enter]", theme::key_badge()),
                Span::styled(" to add a new SSH session.", theme::muted()),
            ]),
        ])
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(" Saved SSH Sessions  ([+] add session) "),
        );
        f.render_widget(p, area);
        return;
    }

    let items: Vec<ListItem> = sessions
        .iter()
        .map(|s| {
            let name = s
                .label
                .as_deref()
                .filter(|l| !l.trim().is_empty())
                .unwrap_or("SSH Session");
            let mut spans = vec![
                Span::styled(format!("{name:<18}"), theme::heading()),
                Span::styled(&s.command, theme::cyan()),
            ];
            if s.password.as_deref().map(|p| !p.is_empty()).unwrap_or(false) {
                spans.push(Span::styled("  [pwd]", theme::muted()));
            }
            if let Some(ts) = app.ssh_tests.get(&s.id) {
                if ts.testing {
                    spans.push(Span::styled(
                        format!("  {} Testing...", app.spinner_char()),
                        theme::warn(),
                    ));
                } else if let (Some(ok), Some(ref msg)) = (ts.ok, &ts.message) {
                    let style = if ok { theme::running() } else { theme::danger() };
                    spans.push(Span::styled(
                        format!("  {} {msg}", if ok { "✓" } else { "✗" }),
                        style,
                    ));
                }
            }
            ListItem::new(Line::from(spans))
        })
        .collect();

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border())
                .title(
                    " Saved SSH Sessions  (Enter/[c] connect in new terminal • [T] test • [+] add • [d] delete) ",
                ),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(app.manage_row));
    f.render_stateful_widget(list, area, &mut st);
}

// =============================================================================
// LIVE LOG DRAWER & FOOTER
// =============================================================================

fn render_log_drawer(f: &mut Frame, app: &App, area: Rect) {
    let (_, entries) = app.shared.logs_snapshot();
    let max_lines = area.height.saturating_sub(2) as usize;
    let start = entries.len().saturating_sub(max_lines);

    let lines: Vec<Line> = if entries.is_empty() {
        vec![Line::from(Span::styled(
            " No logs yet. Activate a project or run a command to stream live output here.",
            theme::muted(),
        ))]
    } else {
        entries[start..]
            .iter()
            .map(|e| {
                let (tag, style) = match e.stream {
                    LogStream::Stdout => ("OUT", Style::default()),
                    LogStream::Stderr => ("ERR", theme::danger()),
                    LogStream::System => ("SYS", theme::cyan()),
                };
                Line::from(vec![
                    Span::styled(format!("[{}] ", e.timestamp), theme::muted()),
                    Span::styled(format!("[{}] ", e.project), theme::accent()),
                    Span::styled(format!("[{tag}] "), style),
                    Span::styled(e.line.clone(), style),
                ])
            })
            .collect()
    };

    let procs = app.shared.running_processes();
    let title = if procs.is_empty() {
        " Live Logs  ([l] hide • [c] clear) ".to_string()
    } else {
        format!(
            " Live Logs ({} active processes)  ([l] hide • [c] clear) ",
            procs.len()
        )
    };

    let p = Paragraph::new(lines).block(
        Block::default()
            .borders(Borders::ALL)
            .border_style(theme::border())
            .title(title),
    );
    f.render_widget(p, area);
}

fn render_footer(f: &mut Frame, app: &App, area: Rect) {
    let key_line = match (&app.overlay, &app.screen) {
        (Overlay::None, Screen::List) => {
            if app.search_focused {
                Line::from(vec![
                    Span::styled(" [Enter]", theme::key_badge()),
                    Span::raw(" Done searching  "),
                    Span::styled("[Esc]", theme::key_badge()),
                    Span::raw(" Clear search"),
                ])
            } else {
                Line::from(vec![
                    Span::styled(" [Enter]", theme::key_badge()),
                    Span::raw(" Manage "),
                    Span::styled("[a]", theme::key_badge()),
                    Span::raw(" Activate/Stop "),
                    Span::styled("[i]", theme::key_badge()),
                    Span::raw(" IDE "),
                    Span::styled("[b]", theme::key_badge()),
                    Span::raw(" Browser "),
                    Span::styled("[t]", theme::key_badge()),
                    Span::raw(" Term "),
                    Span::styled("[n]", theme::key_badge()),
                    Span::raw(" Notes "),
                    Span::styled("[f]", theme::key_badge()),
                    Span::raw(" Fav "),
                    Span::styled("[l]", theme::key_badge()),
                    Span::raw(" Logs "),
                    Span::styled("[s]", theme::key_badge()),
                    Span::raw(" Settings "),
                    Span::styled("[X]", theme::key_badge()),
                    Span::raw(" StopAll "),
                    Span::styled("[?]", theme::key_badge()),
                    Span::raw(" Help "),
                    Span::styled("[q]", theme::key_badge()),
                    Span::raw(" Quit"),
                ])
            }
        }
        (Overlay::None, Screen::Manage(_)) => Line::from(vec![
            Span::styled(" [Esc]", theme::key_badge()),
            Span::raw(" Back "),
            Span::styled("[1-5/Tab]", theme::key_badge()),
            Span::raw(" Tabs "),
            Span::styled("[↑/↓]", theme::key_badge()),
            Span::raw(" Row "),
            Span::styled("[Enter/Space]", theme::key_badge()),
            Span::raw(" Edit/Run "),
            Span::styled("[a]", theme::key_badge()),
            Span::raw(" Act/Stop "),
            Span::styled("[l]", theme::key_badge()),
            Span::raw(" Logs "),
            Span::styled("[s]", theme::key_badge()),
            Span::raw(" Settings "),
            Span::styled("[?]", theme::key_badge()),
            Span::raw(" Help"),
        ]),
        _ => Line::from(vec![
            Span::styled(" [Esc]", theme::key_badge()),
            Span::raw(" Close dialog"),
        ]),
    };

    let status_line = if let Some(msg) = app.current_toast() {
        Line::from(vec![
            Span::styled(" ● ", theme::accent()),
            Span::styled(msg, theme::heading()),
        ])
    } else {
        Line::from(Span::styled(
            " Pure Rust TUI — Config: ~/.config/orchestrator/  (shared with Desktop app)",
            theme::muted(),
        ))
    };

    f.render_widget(Paragraph::new(vec![key_line, status_line]), area);
}

// =============================================================================
// MODALS / OVERLAYS
// =============================================================================

fn centered_rect(percent_x: u16, height: u16, area: Rect) -> Rect {
    let w = (area.width * percent_x / 100).max(46).min(area.width.saturating_sub(2));
    let h = height.min(area.height.saturating_sub(2));
    let x = area.x + (area.width.saturating_sub(w)) / 2;
    let y = area.y + (area.height.saturating_sub(h)) / 2;
    Rect::new(x, y, w, h)
}

fn render_settings_modal(f: &mut Frame, app: &App, st: &SettingsModalState, area: Rect) {
    let popup = centered_rect(72, 16, area);
    f.render_widget(Clear, popup);

    let outer = Block::default()
        .borders(Borders::ALL)
        .border_style(theme::border_active())
        .title(" Global Settings  ([1-3/Tab] switch tab • [Esc] close) ");
    let inner = outer.inner(popup);
    f.render_widget(outer, popup);

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(2), Constraint::Min(6), Constraint::Length(1)])
        .split(inner);

    let tab_btn = |k: &str, name: &str, active: bool| -> Span {
        let s = format!(" [{k}] {name} ");
        if active {
            Span::styled(s, theme::active_tab())
        } else {
            Span::styled(s, theme::muted())
        }
    };
    f.render_widget(
        Paragraph::new(Line::from(vec![
            tab_btn("1", "Tools", st.tab == SettingsTab::Tools),
            Span::raw(" "),
            tab_btn("2", "Default Startup", st.tab == SettingsTab::Startup),
            Span::raw(" "),
            tab_btn("3", "Workspace", st.tab == SettingsTab::Workspace),
        ])),
        chunks[0],
    );

    let items: Vec<ListItem> = match st.tab {
        SettingsTab::Tools => {
            let ide_lbl = find_ide_option(&app.settings.ide).label;
            let br_lbl = find_browser_option(&app.settings.browser).label;
            let term_lbl = TERMINAL_OPTIONS
                .iter()
                .find(|t| t.value == app.settings.terminal)
                .map(|t| t.label)
                .unwrap_or("Auto-detect");
            fn val_or(s: &str) -> &str {
                if s.is_empty() { "(empty)" } else { s }
            }
            vec![
                ListItem::new(Line::from(vec![
                    Span::styled("Default IDE:             ", theme::heading()),
                    Span::styled(format!("◂ {ide_lbl} ▸"), theme::cyan()),
                ])),
                ListItem::new(Line::from(vec![
                    Span::styled("Custom IDE Command:      ", theme::muted()),
                    Span::raw(val_or(&app.settings.ide_custom_command)),
                ])),
                ListItem::new(Line::from(vec![
                    Span::styled("Default Browser:         ", theme::heading()),
                    Span::styled(format!("◂ {br_lbl} ▸"), theme::cyan()),
                ])),
                ListItem::new(Line::from(vec![
                    Span::styled("Custom Browser Command:  ", theme::muted()),
                    Span::raw(val_or(&app.settings.browser_custom_command)),
                ])),
                ListItem::new(Line::from(vec![
                    Span::styled("Terminal Emulator:       ", theme::heading()),
                    Span::styled(format!("◂ {term_lbl} ▸"), theme::cyan()),
                ])),
                ListItem::new(Line::from(vec![
                    Span::styled("Custom Terminal Command: ", theme::muted()),
                    Span::raw(val_or(&app.settings.terminal_custom_command)),
                ])),
            ]
        }
        SettingsTab::Startup => {
            let ds = &app.settings.default_startup;
            let mk = |on: bool, text: &str| {
                let c = if on {
                    Span::styled("[✓] ", theme::running())
                } else {
                    Span::styled("[ ] ", theme::muted())
                };
                ListItem::new(Line::from(vec![c, Span::raw(text.to_string())]))
            };
            vec![
                mk(ds.stop_others_on_switch, "Stop other running Docker projects first"),
                mk(ds.start_docker_on_switch, "Start Docker Compose stack"),
                mk(ds.open_ide_on_switch, "Open project in IDE on Activate"),
                mk(ds.open_browser_on_switch, "Open project URLs in Browser on Activate"),
            ]
        }
        SettingsTab::Workspace => vec![ListItem::new(Line::from(vec![
            Span::styled("Root Projects Directory: ", theme::heading()),
            Span::styled(app.settings.projects_root.clone(), theme::cyan()),
        ]))],
    };

    let list = List::new(items)
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");
    let mut ls = ListState::default().with_selected(Some(st.selected_row));
    f.render_stateful_widget(list, chunks[1], &mut ls);

    let hint = match st.tab {
        SettingsTab::Tools => " ↑/↓ navigate • ←/→ cycle • Enter pick/edit • Auto-saves to settings.json",
        SettingsTab::Startup => " ↑/↓ navigate • Space/Enter toggle • Auto-saves to settings.json",
        SettingsTab::Workspace => " Enter to edit workspace folder path • Rescans projects on save",
    };
    f.render_widget(Paragraph::new(Span::styled(hint, theme::muted())), chunks[2]);
}

fn render_text_input_modal(f: &mut Frame, modal: &TextInputModal, area: Rect) {
    let popup = centered_rect(64, 7, area);
    f.render_widget(Clear, popup);

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(theme::border_active())
        .title(format!(" {} ", modal.title));
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let before: String = modal.value.chars().take(modal.cursor).collect();
    let after: String = modal.value.chars().skip(modal.cursor).collect();

    let input_line = if modal.value.is_empty() {
        Line::from(vec![
            Span::styled("▌", theme::accent()),
            Span::styled(&modal.label, theme::muted()),
        ])
    } else {
        Line::from(vec![
            Span::raw(before),
            Span::styled("▌", theme::accent()),
            Span::raw(after),
        ])
    };

    let lines = vec![
        Line::from(Span::styled(&modal.label, theme::muted())),
        Line::raw(""),
        input_line,
        Line::raw(""),
        Line::from(Span::styled(
            "[Enter] Save    [Esc] Cancel",
            theme::muted(),
        )),
    ];
    f.render_widget(Paragraph::new(lines), inner);
}

fn render_picker_modal(f: &mut Frame, modal: &PickerModal, area: Rect) {
    let height = (modal.items.len() as u16 + 4).min(18).max(7);
    let popup = centered_rect(54, height, area);
    f.render_widget(Clear, popup);

    let items: Vec<ListItem> = modal
        .items
        .iter()
        .map(|(_, label)| ListItem::new(Line::from(Span::raw(label.clone()))))
        .collect();

    let list = List::new(items)
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border_active())
                .title(format!(" {}  ([Enter] select • [Esc] cancel) ", modal.title)),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(modal.selected));
    f.render_stateful_widget(list, popup, &mut st);
}

fn render_add_ssh_modal(f: &mut Frame, modal: &AddSshModal, area: Rect) {
    let popup = centered_rect(66, 13, area);
    f.render_widget(Clear, popup);

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(theme::border_active())
        .title(" Add SSH Session ");
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let render_field = |idx: usize, title: &str, val: &str, masked: bool| -> Line {
        let active = modal.active_field == idx;
        let prefix = if active { "▸ " } else { "  " };
        let shown = if masked && !val.is_empty() {
            "•".repeat(val.chars().count())
        } else {
            val.to_string()
        };
        let label_style = if active { theme::accent() } else { theme::muted() };
        let val_span = if val.is_empty() && !active {
            Span::styled(title.to_string(), theme::muted())
        } else if active {
            Span::styled(format!("{shown}▌"), theme::heading())
        } else {
            Span::raw(shown)
        };
        Line::from(vec![
            Span::styled(format!("{prefix}{title:<14} "), label_style),
            val_span,
        ])
    };

    let pwd_hint = if modal.show_password { "visible" } else { "hidden" };
    let lines = vec![
        Line::raw(""),
        render_field(0, "Label", &modal.label, false),
        Line::raw(""),
        render_field(1, "SSH Command", &modal.command, false),
        Line::raw(""),
        render_field(2, "Password", &modal.password, !modal.show_password),
        Line::raw(""),
        Line::from(Span::styled(
            format!("  [Tab/↑/↓] Next field  [Ctrl+R] Password ({pwd_hint})"),
            theme::muted(),
        )),
        Line::from(Span::styled(
            "  [Enter / Ctrl+S] Save    [Esc] Cancel",
            theme::muted(),
        )),
    ];
    f.render_widget(Paragraph::new(lines), inner);
}

fn render_notes_modal(f: &mut Frame, modal: &NotesModal, area: Rect) {
    let popup = centered_rect(76, 18, area);
    f.render_widget(Clear, popup);

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(theme::border_active())
        .title(format!(
            " Notes: {}  ([Ctrl+S] Save • [Ctrl+E] Open in $EDITOR • [Esc] Cancel) ",
            modal.project
        ));
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let lines: Vec<Line> = modal
        .lines
        .iter()
        .enumerate()
        .map(|(i, l)| {
            if i == modal.row {
                let before: String = l.chars().take(modal.col).collect();
                let after: String = l.chars().skip(modal.col).collect();
                Line::from(vec![
                    Span::raw(before),
                    Span::styled("▌", theme::accent()),
                    Span::raw(after),
                ])
            } else {
                Line::raw(l.clone())
            }
        })
        .collect();

    f.render_widget(Paragraph::new(lines).wrap(Wrap { trim: false }), inner);
}

fn render_confirm_stop_modal(f: &mut Frame, target: Option<&str>, area: Rect) {
    let popup = centered_rect(54, 7, area);
    f.render_widget(Clear, popup);

    let msg = match target {
        Some(name) => format!("Stop Docker containers and local servers for '{name}'?"),
        None => "Stop ALL running Docker Compose projects and local servers?".to_string(),
    };

    let block = Block::default()
        .borders(Borders::ALL)
        .border_style(Style::default().fg(Color::Red).add_modifier(Modifier::BOLD))
        .title(" Confirm Stop ");
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let lines = vec![
        Line::raw(""),
        Line::from(Span::raw(format!(" {msg}"))),
        Line::raw(""),
        Line::from(vec![
            Span::styled(" [y / Enter]", theme::danger()),
            Span::raw(" Stop    "),
            Span::styled("[n / Esc]", theme::muted()),
            Span::raw(" Cancel"),
        ]),
    ];
    f.render_widget(Paragraph::new(lines).wrap(Wrap { trim: true }), inner);
}

fn render_help_modal(f: &mut Frame, scroll: u16, area: Rect) {
    let popup = centered_rect(80, area.height.saturating_sub(4).min(28), area);
    f.render_widget(Clear, popup);

    let lines = vec![
        Line::from(Span::styled("PROJECT LIST", theme::accent())),
        Line::raw("  ↑/↓ or j/k       Move selection  (mouse click & scroll also supported)"),
        Line::raw("  Enter            Open Manage Project view  (or click selected row twice)"),
        Line::raw("  /                Search projects by name, URL, or git remote (Esc clears)"),
        Line::raw("  1 / 2 / 3 / 4    Filter: Favorites / All / Running / Docker  (Tab cycles)"),
        Line::raw("  a                Activate project (or Stop if already running)"),
        Line::raw("  X                Stop ALL running projects (with confirmation)"),
        Line::raw("  f                Toggle Favorite star"),
        Line::raw("  i / b / t / n    Open IDE / Open Browser / Host Terminal / Project Notes"),
        Line::raw("  l                Toggle Live Log Drawer  (c clears logs when open)"),
        Line::raw("  s                Open Global Settings"),
        Line::raw("  r                Refresh projects and Docker/server status"),
        Line::raw("  q                Quit Orchestrator"),
        Line::raw(""),
        Line::from(Span::styled("MANAGE PROJECT", theme::accent())),
        Line::raw("  Esc / Backspace  Return to Project List"),
        Line::raw("  1-5 or Tab       Switch tabs: Startup / IDE / Browser & URLs / Docker / SSH"),
        Line::raw("  ↑/↓ or j/k       Select setting / service / URL / SSH session"),
        Line::raw("  Space / Enter    Toggle checkbox, open picker, edit field, or connect"),
        Line::raw("  ← / →            Cycle IDE, Browser, or Chrome Profile quickly"),
        Line::raw("  + / u            Add new URL (Browser tab) or Add SSH Session (SSH tab)"),
        Line::raw("  d                Delete selected URL or SSH session"),
        Line::raw("  o                Open selected URL in browser (Browser tab)"),
        Line::raw("  c / Enter        Open Docker container shell or SSH session in new terminal"),
        Line::raw("  w                Run Docker/WP-CLI command in selected service (Docker tab)"),
        Line::raw("  T                Test selected SSH connection (SSH tab)"),
        Line::raw(""),
        Line::from(Span::styled("GLOBAL SETTINGS (s) & NOTES (n)", theme::accent())),
        Line::raw("  Settings saves immediately to ~/.config/orchestrator/settings.json"),
        Line::raw("  (100% shared and compatible with the desktop version on main)"),
        Line::raw("  Notes: Ctrl+S saves inline, Ctrl+E opens in your $EDITOR (vim/nano)"),
        Line::raw("  SSH Add Modal: Tab moves fields, Ctrl+R toggles password visibility"),
    ];

    let p = Paragraph::new(lines)
        .scroll((scroll, 0))
        .block(
            Block::default()
                .borders(Borders::ALL)
                .border_style(theme::border_active())
                .title(" Help & Keyboard Shortcuts  (↑/↓ scroll • [Esc/?/q] close) "),
        );
    f.render_widget(p, popup);
}
