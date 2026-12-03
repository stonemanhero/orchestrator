use crate::launchers::project_has_web;
use crate::models::{
    find_browser_option, find_ide_option, FilterMode, LogStream, ProjectInfo, TERMINAL_OPTIONS,
};
use crate::tui::app::{
    AddSshModal, App, ConfirmAction, ManageTab, NotesModal, Overlay, PickerModal, Screen,
    SettingsModalState, SettingsTab, TextInputModal,
};
use crate::tui::theme;
use crate::vpn::VpnState;
use ratatui::layout::{Constraint, Direction, Layout, Rect};
use ratatui::style::{Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{
    BorderType, Borders, Cell, Clear, List, ListItem, ListState, Paragraph, Row, Table, TableState,
    Wrap,
};
use ratatui::Frame;

pub fn render(f: &mut Frame, app: &mut App) {
    let area = f.area();

    // Vertical layout: Header (3) | Main Content (fill) | Optional Log Drawer (responsive) | Footer Bar (2)
    let mut constraints = vec![Constraint::Length(3), Constraint::Fill(1)];
    if app.show_logs {
        let avail = area.height.saturating_sub(5);
        let log_height = match app.screen {
            Screen::Manage(_) => {
                // Keep at least 14 rows for Manage (Details + SSH + Settings) when possible
                if avail >= 24 {
                    10
                } else if avail >= 18 {
                    avail.saturating_sub(14).clamp(5, 10)
                } else {
                    (avail / 3).clamp(4, 5)
                }
            }
            Screen::List => (area.height / 3).clamp(5, 10),
        };
        constraints.push(Constraint::Length(log_height));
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
        Overlay::Confirm(action) => render_confirm_modal(f, &action, area),
        Overlay::Help { scroll } => render_help_modal(f, scroll, area),
    }
}

fn shorten_home(path: &str) -> String {
    if let Some(home) = dirs::home_dir() {
        let home_str = home.to_string_lossy();
        if let Some(rest) = path.strip_prefix(home_str.as_ref()) {
            return format!("~{rest}");
        }
    }
    path.to_string()
}

fn format_display_url(raw: &str) -> String {
    if let Some(path) = raw.strip_prefix("file://") {
        let fname = path.rsplit('/').next().unwrap_or("index.html");
        return format!("{fname} (local)");
    }
    raw.to_string()
}

fn render_header(f: &mut Frame, app: &mut App, area: Rect) {
    app.header_vpn_area = Rect::default();

    let active_names: Vec<&str> = app
        .projects
        .iter()
        .filter(|p| p.is_running && !p.is_self_app)
        .map(|p| p.name.as_str())
        .collect();

    let inner_w = area.width.saturating_sub(2) as usize;
    let short_root = shorten_home(&app.settings.projects_root);
    let mut left_spans = vec![Span::styled(" ◈ Orchestrator ", theme::title())];
    let mut left_len = " ◈ Orchestrator ".chars().count();

    if let Screen::Manage(ref name) = app.screen {
        if area.width >= 96 {
            let root_part = format!("│ {short_root} ({}) › ", app.projects.len());
            left_spans.push(Span::styled("│ ", theme::muted()));
            left_spans.push(Span::styled(short_root, theme::cyan()));
            left_spans.push(Span::styled(
                format!(" ({})", app.projects.len()),
                theme::muted(),
            ));
            left_spans.push(Span::styled(" › ", theme::muted()));
            left_len += root_part.chars().count();
        } else {
            left_spans.push(Span::styled("› ", theme::muted()));
            left_len += 2;
        }
        left_spans.push(Span::styled(name.clone(), theme::heading()));
        left_len += name.chars().count();
    } else {
        let count_str = format!(" ({})", app.projects.len());
        left_spans.push(Span::styled("│ ", theme::muted()));
        left_spans.push(Span::styled(short_root.clone(), theme::cyan()));
        left_spans.push(Span::styled(count_str.clone(), theme::muted()));
        left_len += 2 + short_root.chars().count() + count_str.chars().count();
    }

    if app.scanning {
        let txt = format!("  {} Scanning...", app.spinner_char());
        left_len += txt.chars().count();
        left_spans.push(Span::styled(txt, theme::warn()));
    } else if let Some(ref busy) = app.busy_project {
        let txt = format!("  {} {busy}...", app.spinner_char());
        left_len += txt.chars().count();
        left_spans.push(Span::styled(txt, theme::warn()));
    } else if app.stopping_all {
        let txt = format!("  {} Stopping all...", app.spinner_char());
        left_len += txt.chars().count();
        left_spans.push(Span::styled(txt, theme::danger()));
    }

    // Right side: [VPN badge] │ [Active / Idle]
    let mut right_spans: Vec<Span> = Vec::new();
    let mut right_len: usize = 0;
    let mut vpn_badge_len: usize = 0;

    if app.vpn.state != VpnState::Unavailable {
        let (vpn_txt, vpn_style) = if app.vpn_busy.is_some() {
            (format!("{} VPN", app.spinner_char()), theme::warn())
        } else {
            match app.vpn.state {
                VpnState::Connected => {
                    if area.width >= 104 {
                        if let Some(ref gw) = app.vpn.gateway {
                            (format!("● VPN: {gw}"), theme::running())
                        } else {
                            ("● VPN".to_string(), theme::running())
                        }
                    } else {
                        ("● VPN".to_string(), theme::running())
                    }
                }
                VpnState::Connecting => (format!("{} VPN", app.spinner_char()), theme::warn()),
                VpnState::Disconnected => ("○ VPN".to_string(), theme::muted()),
                VpnState::Unavailable => unreachable!(),
            }
        };
        vpn_badge_len = vpn_txt.chars().count();
        right_spans.push(Span::styled(vpn_txt, vpn_style));
        right_spans.push(Span::styled(" │ ", theme::muted()));
        right_len += vpn_badge_len + 3;
    }

    if !active_names.is_empty() {
        let joined = active_names.join(", ");
        let txt = format!("● Active: {joined} ");
        right_len += txt.chars().count();
        right_spans.push(Span::styled(txt, theme::running()));
    } else {
        let txt = "○ Idle ".to_string();
        right_len += txt.chars().count();
        right_spans.push(Span::styled(txt, theme::muted()));
    }

    let gap = inner_w.saturating_sub(left_len + right_len);
    let spacer = if gap > 0 { gap } else { 2 };
    let vpn_start_col = left_len + spacer;
    if vpn_badge_len > 0 && area.height >= 3 && vpn_start_col < inner_w {
        app.header_vpn_area = Rect {
            x: area.x + 1 + vpn_start_col as u16,
            y: area.y + 1,
            width: vpn_badge_len.min(inner_w - vpn_start_col) as u16,
            height: 1,
        };
    }

    left_spans.push(Span::raw(" ".repeat(spacer)));
    left_spans.extend(right_spans);

    let header = Paragraph::new(Line::from(left_spans)).block(theme::rounded_block());
    f.render_widget(header, area);
}

// =============================================================================
// PROJECT LIST SCREEN
// =============================================================================

fn render_project_list(f: &mut Frame, app: &mut App, area: Rect) {
    let show_preview = !app.show_logs && area.height >= 15;
    let chunks = if show_preview {
        Layout::default()
            .direction(Direction::Vertical)
            .constraints([
                Constraint::Length(3), // Search + Filters
                Constraint::Min(6),    // Project table
                Constraint::Length(4), // Selected project preview
            ])
            .split(area)
    } else {
        Layout::default()
            .direction(Direction::Vertical)
            .constraints([Constraint::Length(3), Constraint::Min(5)])
            .split(area)
    };

    // Dynamically size Filter bar so pills NEVER clip even at 80 columns
    let fav_n = app
        .projects
        .iter()
        .filter(|p| p.config.favorite.unwrap_or(false))
        .count();
    let all_n = app.projects.len();
    let run_n = app.projects.iter().filter(|p| p.is_running).count();
    let doc_n = app.projects.iter().filter(|p| p.has_docker_compose).count();

    let compact = area.width < 92;
    let mk_pill = |key: &str, label: &str, count: usize, active: bool| -> (Span<'static>, usize) {
        let txt = if compact {
            format!(" {key}:{label}({count}) ")
        } else {
            format!(" [{key}] {label}({count}) ")
        };
        let len = txt.chars().count();
        let span = if active {
            Span::styled(txt, theme::active_tab())
        } else {
            Span::styled(txt, theme::muted())
        };
        (span, len)
    };

    let (p1, l1) = mk_pill("1", "Fav", fav_n, app.filter == FilterMode::Favorites);
    let (p2, l2) = mk_pill("2", "All", all_n, app.filter == FilterMode::All);
    let (p3, l3) = mk_pill("3", "Run", run_n, app.filter == FilterMode::Running);
    let (p4, l4) = mk_pill("4", "Docker", doc_n, app.filter == FilterMode::Docker);

    let filter_box_width = (l1 + l2 + l3 + l4 + 5).min(area.width.saturating_sub(14) as usize) as u16;

    let toolbar_chunks = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Min(14), Constraint::Length(filter_box_width)])
        .split(chunks[0]);

    let search_block = if app.search_focused {
        theme::rounded_block_active()
    } else {
        theme::rounded_block()
    };
    let search_text = if app.search.is_empty() && !app.search_focused {
        Span::styled("Search", theme::muted())
    } else if app.search_focused {
        Span::styled(format!("{}▌", app.search), theme::heading())
    } else {
        Span::styled(app.search.clone(), theme::heading())
    };
    let search_box = Paragraph::new(Line::from(vec![
        Span::styled(" / ", theme::key_badge()),
        search_text,
    ]))
    .block(search_block);
    f.render_widget(search_box, toolbar_chunks[0]);

    let filters = Paragraph::new(Line::from(vec![
        p1,
        Span::raw(" "),
        p2,
        Span::raw(" "),
        p3,
        Span::raw(" "),
        p4,
    ]))
    .block(theme::rounded_block());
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
            " Scanning workspace..."
        } else if !app.search.is_empty() {
            " No projects match your search. Press Esc to clear."
        } else if app.filter == FilterMode::Favorites {
            " No favorites yet. Press [2] for All and [f] to star favorites."
        } else {
            " No projects found. Press [s] to configure your Projects Directory."
        };
        let empty_area = if show_preview {
            Rect {
                x: table_area.x,
                y: table_area.y,
                width: table_area.width,
                height: table_area.height + chunks[2].height,
            }
        } else {
            table_area
        };
        let empty = Paragraph::new(Line::from(vec![Span::styled(msg, theme::muted())]))
            .block(theme::rounded_block().title(" Projects "));
        f.render_widget(empty, empty_area);
        return;
    }

    let header = Row::new(vec![
        Cell::from(""),
        Cell::from("PROJECT"),
        Cell::from("STATUS"),
        Cell::from("URL"),
    ])
    .style(theme::muted().add_modifier(Modifier::BOLD));

    let rows: Vec<Row> = list
        .iter()
        .map(|p| {
            let fav = if p.config.favorite.unwrap_or(false) {
                Span::styled("★", theme::warn())
            } else {
                Span::styled("·", theme::muted())
            };

            let status = if p.is_running {
                Span::styled("● RUNNING", theme::running())
            } else {
                Span::styled("○ Stopped", theme::muted())
            };

            let url_cell = if p.config.browser.as_deref() == Some("none") {
                Span::raw("")
            } else {
                p.config
                    .urls
                    .as_ref()
                    .and_then(|u| u.first())
                    .or_else(|| p.detected_urls.first())
                    .map(|u| Span::styled(format_display_url(u), theme::cyan()))
                    .unwrap_or_else(|| Span::raw(""))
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
                Cell::from(url_cell),
            ])
        })
        .collect();

    let widths = [
        Constraint::Length(2),  // ★
        Constraint::Min(22),    // PROJECT
        Constraint::Length(10), // STATUS
        Constraint::Min(24),    // URL
    ];

    let table = Table::new(rows, widths)
        .header(header)
        .block(theme::rounded_block().title(format!(" Projects ({}) ", list.len())))
        .row_highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut state = TableState::default().with_selected(Some(app.list_selected));
    *state.offset_mut() = app.list_scroll;
    f.render_stateful_widget(table, table_area, &mut state);

    if show_preview {
        let selected_proj = list.get(app.list_selected).copied().cloned();
        render_selected_preview(f, app, selected_proj.as_ref(), chunks[2]);
    }
}

fn render_selected_preview(
    f: &mut Frame,
    app: &App,
    proj: Option<&ProjectInfo>,
    area: Rect,
) {
    let Some(p) = proj else {
        f.render_widget(theme::rounded_block().title(" Details "), area);
        return;
    };

    let short_path = shorten_home(&p.path);
    let mut line1 = vec![
        Span::styled(" Path: ", theme::muted()),
        Span::raw(short_path),
    ];
    if let Some(ref git) = p.git_remote {
        line1.push(Span::styled("  │  Git: ", theme::muted()));
        line1.push(Span::styled(git.clone(), theme::cyan()));
    }

    let ssh_n = p.config.ssh_sessions.as_ref().map(|v| v.len()).unwrap_or(0);
    let has_notes = p
        .config
        .notes
        .as_deref()
        .map(|s| !s.trim().is_empty())
        .unwrap_or(false);

    let mut line2 = vec![
        Span::styled(" Activate: ", theme::muted()),
        Span::styled(app.get_switch_summary(p), theme::accent()),
    ];
    if ssh_n > 0 {
        line2.push(Span::styled(format!("  │  SSH: {ssh_n}"), theme::cyan()));
    }
    if has_notes {
        line2.push(Span::styled("  │  Notes ●", theme::warn()));
    }

    let preview = Paragraph::new(vec![Line::from(line1), Line::from(line2)])
        .block(theme::rounded_block().title(format!(" {} ", p.name)));
    f.render_widget(preview, area);
}

// =============================================================================
// MANAGE PROJECT SCREEN
// =============================================================================

fn render_project_manage(f: &mut Frame, app: &mut App, pname: &str, area: Rect) {
    let Some(proj) = app.projects.iter().find(|p| p.name == pname).cloned() else {
        app.manage_ssh_buttons.clear();
        let missing = Paragraph::new(" Project not found. Press Esc to return.")
            .block(theme::rounded_block());
        f.render_widget(missing, area);
        return;
    };

    let primary_url = if proj.config.browser.as_deref() == Some("none") {
        None
    } else {
        proj.config
            .urls
            .as_ref()
            .and_then(|u| u.first())
            .or_else(|| proj.detected_urls.first())
            .map(|u| format_display_url(u))
    };
    let has_extra_line = proj.git_remote.is_some() || primary_url.is_some();

    let details_height: u16 = if area.height >= 16 {
        if has_extra_line { 6 } else { 5 }
    } else if area.height >= 13 {
        4
    } else {
        3
    };

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(details_height), // Details box
            Constraint::Length(3),              // SSH buttons box
            Constraint::Fill(1),                // Settings box (tabs + active panel)
        ])
        .split(area);

    render_manage_details(f, app, &proj, primary_url.as_deref(), chunks[0]);
    render_manage_ssh(f, app, &proj, chunks[1]);
    render_manage_settings(f, app, &proj, chunks[2]);
}

fn render_manage_details(
    f: &mut Frame,
    app: &App,
    proj: &ProjectInfo,
    primary_url: Option<&str>,
    area: Rect,
) {
    let fav = if proj.config.favorite.unwrap_or(false) {
        Span::styled("★ ", theme::warn())
    } else {
        Span::styled("☆ ", theme::muted())
    };
    let status = if proj.is_running {
        Span::styled("● RUNNING", theme::running())
    } else {
        Span::styled("○ Stopped", theme::muted())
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
        Span::styled("  │ ", theme::muted()),
        Span::styled(ide_lbl, theme::cyan()),
        Span::styled(" · ", theme::muted()),
        Span::styled(br_lbl, theme::cyan()),
    ];
    if proj.has_docker_compose {
        line1.push(Span::styled(" · ", theme::muted()));
        line1.push(Span::styled(
            format!("{} svc", proj.compose_services.len()),
            theme::cyan(),
        ));
    }

    let inner_rows = area.height.saturating_sub(2);
    let mut lines = vec![Line::from(line1)];

    if inner_rows == 2 {
        // Compact 2-line Details (e.g. 24x80 with Live Logs open)
        lines.push(Line::from(vec![
            Span::styled(" Dir: ", theme::muted()),
            Span::raw(shorten_home(&proj.path)),
            Span::styled("  │  Activate: ", theme::muted()),
            Span::styled(app.get_switch_summary(proj), theme::accent()),
        ]));
    } else if inner_rows >= 3 {
        lines.push(Line::from(vec![
            Span::styled(" Directory:   ", theme::muted()),
            Span::raw(shorten_home(&proj.path)),
        ]));
        if inner_rows >= 4 {
            if let Some(ref git) = proj.git_remote {
                lines.push(Line::from(vec![
                    Span::styled(" Repository:  ", theme::muted()),
                    Span::raw(git.as_str()),
                ]));
            } else if let Some(url) = primary_url {
                lines.push(Line::from(vec![
                    Span::styled(" URL:         ", theme::muted()),
                    Span::styled(url.to_string(), theme::cyan()),
                ]));
            }
        }
        lines.push(Line::from(vec![
            Span::styled(" On Activate: ", theme::muted()),
            Span::styled(app.get_switch_summary(proj), theme::accent()),
        ]));
    }

    let p = Paragraph::new(lines).block(theme::rounded_block().title(" Details "));
    f.render_widget(p, area);
}

fn render_manage_ssh(f: &mut Frame, app: &mut App, proj: &ProjectInfo, area: Rect) {
    app.manage_ssh_buttons.clear();

    let sessions = proj.config.ssh_sessions.as_deref().unwrap_or(&[]);
    let title = if sessions.is_empty() {
        " SSH ".to_string()
    } else {
        format!(" SSH ({}) ", sessions.len())
    };

    let block = theme::rounded_block().title(title);
    let inner = block.inner(area);
    f.render_widget(block, area);

    if inner.width == 0 || inner.height == 0 {
        return;
    }

    let mut spans: Vec<Span> = vec![Span::raw(" ")];
    let mut col: u16 = 1;

    if sessions.is_empty() {
        let empty_msg = "No SSH sessions  ";
        spans.push(Span::styled(empty_msg, theme::muted()));
        col = col.saturating_add(empty_msg.chars().count() as u16);

        let add_key = " [S]";
        let add_lbl = " + Add SSH ";
        let add_w = (add_key.chars().count() + add_lbl.chars().count()) as u16;
        if col + add_w <= inner.width {
            app.manage_ssh_buttons.push((
                Rect {
                    x: inner.x + col,
                    y: inner.y,
                    width: add_w,
                    height: 1,
                },
                None,
            ));
            spans.push(Span::styled(add_key, theme::ssh_button_key()));
            spans.push(Span::styled(add_lbl, theme::ssh_add_button()));
        }
    } else {
        let hotkeys = ['6', '7', '8', '9', '0'];
        let add_key = " [S]";
        let add_lbl = " + Add ";
        let add_w = (add_key.chars().count() + add_lbl.chars().count()) as u16;
        let max_sessions_x = inner.width.saturating_sub(add_w + 2);

        let mut shown = 0usize;
        for (idx, sess) in sessions.iter().enumerate() {
            let raw_name = sess
                .label
                .as_deref()
                .filter(|l| !l.trim().is_empty())
                .unwrap_or(&sess.command);
            let short_name: String = if raw_name.chars().count() > 18 {
                let mut s: String = raw_name.chars().take(17).collect();
                s.push('…');
                s
            } else {
                raw_name.to_string()
            };

            let key_part = if let Some(&k) = hotkeys.get(idx) {
                format!(" [{k}]")
            } else {
                String::from(" ")
            };
            let lbl_part = format!(" {short_name} ");
            let btn_w = (key_part.chars().count() + lbl_part.chars().count()) as u16;

            if shown > 0 && col + 2 + btn_w > max_sessions_x {
                break;
            }
            if shown > 0 {
                spans.push(Span::raw("  "));
                col = col.saturating_add(2);
            }

            app.manage_ssh_buttons.push((
                Rect {
                    x: inner.x + col,
                    y: inner.y,
                    width: btn_w,
                    height: 1,
                },
                Some(sess.id.clone()),
            ));
            spans.push(Span::styled(key_part, theme::ssh_button_key()));
            spans.push(Span::styled(lbl_part, theme::ssh_button()));
            col = col.saturating_add(btn_w);
            shown += 1;
        }

        let remaining = sessions.len().saturating_sub(shown);
        if remaining > 0 {
            let more = format!("  +{remaining}");
            let more_w = more.chars().count() as u16;
            if col + more_w + add_w + 2 <= inner.width {
                spans.push(Span::styled(more, theme::muted()));
                col = col.saturating_add(more_w);
            }
        }

        if col + 2 + add_w <= inner.width {
            spans.push(Span::raw("  "));
            col = col.saturating_add(2);
            app.manage_ssh_buttons.push((
                Rect {
                    x: inner.x + col,
                    y: inner.y,
                    width: add_w,
                    height: 1,
                },
                None,
            ));
            spans.push(Span::styled(add_key, theme::ssh_button_key()));
            spans.push(Span::styled(add_lbl, theme::ssh_add_button()));
        }
    }

    f.render_widget(Paragraph::new(Line::from(spans)), inner);
}

fn render_manage_settings(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let hint = match app.manage_tab {
        ManageTab::Startup => " ↑/↓ select • Space/Enter toggle or edit ",
        ManageTab::Ide => " ←/→ cycle • Enter pick/edit ",
        ManageTab::Browser => " ←/→ cycle • [+] add URL • [o] open • [d] del ",
        ManageTab::Docker => " Enter/[c] shell • [w] run cmd • [a] up/down ",
        ManageTab::Ssh => {
            if proj.config.ssh_sessions.as_ref().map(|v| v.is_empty()).unwrap_or(true) {
                " [+] / Enter add SSH session "
            } else {
                " Enter/[e] edit • [c] connect • [T] test • [+] add • [d] del "
            }
        }
    };

    let block = theme::rounded_block()
        .title(" Settings ")
        .title_bottom(Line::from(Span::styled(hint, theme::muted())));
    let inner = block.inner(area);
    f.render_widget(block, area);

    let inner_chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(1), // Tab bar
            Constraint::Length(1), // Subtle divider
            Constraint::Min(3),    // Active tab content
        ])
        .split(inner);

    render_manage_tabs(f, app, proj, inner_chunks[0]);

    let sep = Paragraph::new(Line::from(Span::styled(
        "─".repeat(inner.width as usize),
        theme::border(),
    )));
    f.render_widget(sep, inner_chunks[1]);

    match app.manage_tab {
        ManageTab::Startup => render_tab_startup(f, app, proj, inner_chunks[2]),
        ManageTab::Ide => render_tab_ide(f, app, proj, inner_chunks[2]),
        ManageTab::Browser => render_tab_browser(f, app, proj, inner_chunks[2]),
        ManageTab::Docker => render_tab_docker(f, app, proj, inner_chunks[2]),
        ManageTab::Ssh => render_tab_ssh(f, app, proj, inner_chunks[2]),
    }
}

fn render_manage_tabs(f: &mut Frame, app: &App, proj: &ProjectInfo, area: Rect) {
    let tabs = app.available_manage_tabs(proj);
    let mut spans = vec![Span::raw(" ")];
    for (idx, t) in tabs.iter().enumerate() {
        let num = idx + 1;
        let label = match t {
            ManageTab::Startup => format!(" {num}:Startup "),
            ManageTab::Ide => format!(" {num}:IDE "),
            ManageTab::Browser => format!(" {num}:Browser & URLs "),
            ManageTab::Docker => format!(" {num}:Docker({}) ", proj.compose_services.len()),
            ManageTab::Ssh => {
                let n = proj.config.ssh_sessions.as_ref().map(|v| v.len()).unwrap_or(0);
                if n > 0 {
                    format!(" {num}:SSH({n}) ")
                } else {
                    format!(" {num}:SSH ")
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
                Span::styled("(none — Enter to set)", theme::muted())
            }
        });

    items.push(ListItem::new(Line::from(vec![
        Span::styled("Server Command: ", theme::heading()),
        srv_val,
    ])));

    let list = List::new(items)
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
            Span::styled("URL: ", theme::muted()),
            Span::styled(format_display_url(u), theme::cyan()),
            Span::styled("   [o] open  [d] delete", theme::muted()),
        ])));
    }

    if urls.is_empty() && !proj.detected_urls.is_empty() {
        let formatted: Vec<String> = proj
            .detected_urls
            .iter()
            .map(|u| format_display_url(u))
            .collect();
        items.push(ListItem::new(Line::from(vec![
            Span::styled("Detected URLs: ", theme::muted()),
            Span::styled(formatted.join(", "), theme::muted()),
        ])));
    }

    let list = List::new(items)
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
                    format!("  {}", rc.ports)
                };
                Span::styled(format!("● {}{ports}", rc.status), theme::running())
            } else {
                Span::styled("○ Stopped", theme::muted())
            };
            ListItem::new(Line::from(vec![
                Span::styled(format!("{svc:<20}"), theme::heading()),
                status,
            ]))
        })
        .collect();

    let list = List::new(items)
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
                "  No SSH sessions configured yet.",
                theme::muted(),
            )]),
            Line::from(vec![
                Span::styled("  Press ", theme::muted()),
                Span::styled("[+]", theme::key_badge()),
                Span::styled(" or ", theme::muted()),
                Span::styled("[Enter]", theme::key_badge()),
                Span::styled(" to add a new SSH session.", theme::muted()),
            ]),
        ]);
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
                Span::styled(format!("{name:<16}"), theme::heading()),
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
            " Live Logs ({} active)  ([l] hide • [c] clear) ",
            procs.len()
        )
    };

    let p = Paragraph::new(lines).block(theme::rounded_block().title(title));
    f.render_widget(p, area);
}

fn render_footer(f: &mut Frame, app: &App, area: Rect) {
    let (line1, line2_default) = match (&app.overlay, &app.screen) {
        (Overlay::None, Screen::List) => {
            if app.search_focused {
                (
                    Line::from(vec![
                        Span::styled(" [Enter]", theme::key_badge()),
                        Span::raw(" Keep filter   "),
                        Span::styled("[Esc]", theme::key_badge()),
                        Span::raw(" Clear search"),
                    ]),
                    Line::from(Span::styled(
                        " Type to filter by project name, URL, or git remote",
                        theme::muted(),
                    )),
                )
            } else {
                (
                    Line::from(vec![
                        Span::styled(" [ent]", theme::key_badge()),
                        Span::raw(" manage  "),
                        Span::styled("[a]", theme::key_badge()),
                        Span::raw(" act/stop  "),
                        Span::styled("[i]", theme::key_badge()),
                        Span::raw(" ide  "),
                        Span::styled("[b]", theme::key_badge()),
                        Span::raw(" browser  "),
                        Span::styled("[n]", theme::key_badge()),
                        Span::raw(" notes  "),
                        Span::styled("[f]", theme::key_badge()),
                        Span::raw(" fav"),
                    ]),
                    Line::from(vec![
                        Span::styled(" [/]", theme::key_badge()),
                        Span::raw(" search  "),
                        Span::styled("[1-4]", theme::key_badge()),
                        Span::raw(" filter  "),
                        Span::styled("[v]", theme::key_badge()),
                        Span::raw(" vpn  "),
                        Span::styled("[l]", theme::key_badge()),
                        Span::raw(" logs  "),
                        Span::styled("[s]", theme::key_badge()),
                        Span::raw(" settings  "),
                        Span::styled("[h]", theme::key_badge()),
                        Span::raw(" help  "),
                        Span::styled("[q]", theme::key_badge()),
                        Span::raw(" quit"),
                    ]),
                )
            }
        }
        (Overlay::None, Screen::Manage(_)) => (
            Line::from(vec![
                Span::styled(" [esc]", theme::key_badge()),
                Span::raw(" back  "),
                Span::styled("[1-5/tab]", theme::key_badge()),
                Span::raw(" tabs  "),
                Span::styled("[↑/↓]", theme::key_badge()),
                Span::raw(" row  "),
                Span::styled("[ent/spc]", theme::key_badge()),
                Span::raw(" edit  "),
                Span::styled("[←/→]", theme::key_badge()),
                Span::raw(" cycle"),
            ]),
            Line::from(vec![
                Span::styled(" [a]", theme::key_badge()),
                Span::raw(" act/stop  "),
                Span::styled("[i]", theme::key_badge()),
                Span::raw(" ide  "),
                Span::styled("[b]", theme::key_badge()),
                Span::raw(" browser  "),
                Span::styled("[v]", theme::key_badge()),
                Span::raw(" vpn  "),
                Span::styled("[l]", theme::key_badge()),
                Span::raw(" logs  "),
                Span::styled("[s]", theme::key_badge()),
                Span::raw(" settings  "),
                Span::styled("[h]", theme::key_badge()),
                Span::raw(" help"),
            ]),
        ),
        _ => (
            Line::from(vec![
                Span::styled(" [Esc]", theme::key_badge()),
                Span::raw(" Close dialog"),
            ]),
            Line::raw(""),
        ),
    };

    let line2 = if let Some(msg) = app.current_toast() {
        Line::from(vec![
            Span::styled(" ● ", theme::accent()),
            Span::styled(msg, theme::heading()),
        ])
    } else {
        line2_default
    };

    f.render_widget(Paragraph::new(vec![line1, line2]), area);
}

// =============================================================================
// MODALS / OVERLAYS
// =============================================================================

fn centered_rect(percent_x: u16, height: u16, area: Rect) -> Rect {
    let w = (area.width * percent_x / 100)
        .max(46)
        .min(area.width.saturating_sub(2));
    let h = height.min(area.height.saturating_sub(2));
    let x = area.x + (area.width.saturating_sub(w)) / 2;
    let y = area.y + (area.height.saturating_sub(h)) / 2;
    Rect::new(x, y, w, h)
}

fn render_settings_modal(f: &mut Frame, app: &App, st: &SettingsModalState, area: Rect) {
    let popup = centered_rect(76, 17, area);
    f.render_widget(Clear, popup);

    let outer = theme::rounded_block_active()
        .title(" Global Settings  ([1-3/Tab] tab • [Esc] close) ");
    let inner = outer.inner(popup);
    f.render_widget(outer, popup);

    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(2),
            Constraint::Min(7),
            Constraint::Length(1),
        ])
        .split(inner);

    let tab_btn = |k: &str, name: &str, active: bool| -> Span {
        let s = format!(" {k}:{name} ");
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
                if s.is_empty() {
                    "(empty)"
                } else {
                    s
                }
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
                ListItem::new(Line::from(vec![
                    Span::styled("NordLayer Gateway:       ", theme::heading()),
                    Span::styled(val_or(&app.settings.nordlayer_gateway), theme::cyan()),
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
                mk(
                    ds.stop_others_on_switch,
                    "Stop other running Docker projects first",
                ),
                mk(ds.start_docker_on_switch, "Start Docker Compose stack"),
                mk(ds.open_ide_on_switch, "Open project in IDE on Activate"),
                mk(
                    ds.open_browser_on_switch,
                    "Open project URLs in Browser on Activate",
                ),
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
        SettingsTab::Tools => " ↑/↓ row • ←/→ cycle • Enter pick/edit • Auto-saves",
        SettingsTab::Startup => " ↑/↓ row • Space/Enter toggle • Auto-saves",
        SettingsTab::Workspace => " Enter to edit workspace folder • Rescans on save",
    };
    f.render_widget(Paragraph::new(Span::styled(hint, theme::muted())), chunks[2]);
}

fn render_text_input_modal(f: &mut Frame, modal: &TextInputModal, area: Rect) {
    let popup = centered_rect(64, 7, area);
    f.render_widget(Clear, popup);

    let block = theme::rounded_block_active().title(format!(" {} ", modal.title));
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
        Line::from(Span::styled("[Enter] Save    [Esc] Cancel", theme::muted())),
    ];
    f.render_widget(Paragraph::new(lines), inner);
}

fn render_picker_modal(f: &mut Frame, modal: &PickerModal, area: Rect) {
    let height = (modal.items.len() as u16 + 4).min(18).max(7);
    let popup = centered_rect(56, height, area);
    f.render_widget(Clear, popup);

    let items: Vec<ListItem> = modal
        .items
        .iter()
        .map(|(_, label)| ListItem::new(Line::from(Span::raw(label.clone()))))
        .collect();

    let list = List::new(items)
        .block(
            theme::rounded_block_active()
                .title(format!(" {}  ([Enter] select • [Esc] cancel) ", modal.title)),
        )
        .highlight_style(theme::selected_row())
        .highlight_symbol("▸ ");

    let mut st = ListState::default().with_selected(Some(modal.selected));
    f.render_stateful_widget(list, popup, &mut st);
}

fn render_add_ssh_modal(f: &mut Frame, modal: &AddSshModal, area: Rect) {
    let popup = centered_rect(68, 13, area);
    f.render_widget(Clear, popup);

    let title = if modal.editing_id.is_some() {
        " Edit SSH Session "
    } else {
        " Add SSH Session "
    };
    let block = theme::rounded_block_active().title(title);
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

    let pwd_hint = if modal.show_password {
        "visible"
    } else {
        "hidden"
    };
    let lines = vec![
        Line::raw(""),
        render_field(0, "Label", &modal.label, false),
        Line::raw(""),
        render_field(1, "SSH Command", &modal.command, false),
        Line::raw(""),
        render_field(2, "Password", &modal.password, !modal.show_password),
        Line::raw(""),
        Line::from(Span::styled(
            format!("  [Tab/↑/↓] Field  [Ctrl+U] Clear  [Ctrl+R] Password ({pwd_hint})"),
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
    let popup = centered_rect(78, 18, area);
    f.render_widget(Clear, popup);

    let block = theme::rounded_block_active().title(format!(
        " Notes: {}  ([Ctrl+S] Save • [Ctrl+E] $EDITOR • [Esc] Cancel) ",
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

fn render_confirm_modal(f: &mut Frame, action: &ConfirmAction, area: Rect) {
    let popup = centered_rect(58, 7, area);
    f.render_widget(Clear, popup);

    let (title, msg, confirm_label, border_color, confirm_style) = match action {
        ConfirmAction::StopProject(Some(name)) => (
            " Confirm Stop ",
            format!("Stop Docker containers and local servers for '{name}'?"),
            "Stop",
            theme::DANGER,
            theme::danger(),
        ),
        ConfirmAction::StopProject(None) => (
            " Confirm Stop ",
            "Stop ALL running Docker Compose projects and local servers?".to_string(),
            "Stop All",
            theme::DANGER,
            theme::danger(),
        ),
        ConfirmAction::ToggleVpn {
            disconnect: true, ..
        } => (
            " Confirm VPN Disconnect ",
            "Disconnect NordLayer VPN?".to_string(),
            "Disconnect",
            theme::WARNING,
            theme::warn(),
        ),
        ConfirmAction::ToggleVpn {
            disconnect: false,
            gateway,
        } => (
            " Confirm VPN Connect ",
            format!("Connect NordLayer VPN ({gateway})?"),
            "Connect",
            theme::SUCCESS,
            theme::running(),
        ),
        ConfirmAction::ToggleFavorite { project, next: true } => (
            " Confirm Favorite ",
            format!("Add '{project}' to Favorites?"),
            "Add",
            theme::WARNING,
            theme::warn(),
        ),
        ConfirmAction::ToggleFavorite {
            project,
            next: false,
        } => (
            " Confirm Favorite ",
            format!("Remove '{project}' from Favorites?"),
            "Remove",
            theme::WARNING,
            theme::warn(),
        ),
        ConfirmAction::Quit => (
            " Confirm Quit ",
            "Quit Orchestrator?".to_string(),
            "Quit",
            theme::WARNING,
            theme::warn(),
        ),
    };

    let block = ratatui::widgets::Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::default().fg(border_color).add_modifier(Modifier::BOLD))
        .title(title);
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let lines = vec![
        Line::raw(""),
        Line::from(Span::raw(format!(" {msg}"))),
        Line::raw(""),
        Line::from(vec![
            Span::styled(" [y / Enter]", confirm_style),
            Span::raw(format!(" {confirm_label}    ")),
            Span::styled("[n / Esc]", theme::muted()),
            Span::raw(" Cancel"),
        ]),
    ];
    f.render_widget(Paragraph::new(lines).wrap(Wrap { trim: true }), inner);
}

fn render_help_modal(f: &mut Frame, scroll: u16, area: Rect) {
    let popup = centered_rect(82, area.height.saturating_sub(4).min(28), area);
    f.render_widget(Clear, popup);

    let lines = vec![
        Line::from(Span::styled("PROJECT LIST", theme::accent())),
        Line::raw("  ↑/↓ or j/k       Move selection  (mouse click & scroll supported)"),
        Line::raw("  Enter            Open Manage Project  (or click selected row twice)"),
        Line::raw("  /                Search projects by name, URL, or git remote"),
        Line::raw("  1 / 2 / 3 / 4    Filter: Favorites / All / Running / Docker (Tab)"),
        Line::raw("  a                Activate project (or Stop if already running)"),
        Line::raw("  X                Stop ALL running projects (with confirmation)"),
        Line::raw("  f                Toggle Favorite star"),
        Line::raw("  i / b / t / n    Open IDE / Browser / Host Terminal / Project Notes"),
        Line::raw("  l                Toggle Live Log Drawer (c clears logs when open)"),
        Line::raw("  v                Toggle NordLayer VPN connect / disconnect (or click header)"),
        Line::raw("  s                Open Global Settings"),
        Line::raw("  r                Refresh projects, VPN, and Docker/server status"),
        Line::raw("  h / ?            Open or close this Help overlay"),
        Line::raw("  q                Quit Orchestrator"),
        Line::raw(""),
        Line::from(Span::styled("MANAGE PROJECT", theme::accent())),
        Line::raw("  Esc / Backspace  Return to Project List"),
        Line::raw("  6-9, 0 / S       Quick-launch SSH button / Add new SSH session"),
        Line::raw("  1-5 or Tab       Switch tabs: Docker (if any) / Startup / IDE / Browser / SSH"),
        Line::raw("  ↑/↓ or j/k       Select setting / service / URL / SSH session"),
        Line::raw("  Space / Enter    Toggle checkbox, pick option, or edit (SSH: Enter/e)"),
        Line::raw("  ← / →            Cycle IDE, Browser, or Chrome Profile quickly"),
        Line::raw("  + / u            Add URL (Browser tab) or Add SSH Session (SSH tab)"),
        Line::raw("  d / Delete       Delete selected URL or SSH session"),
        Line::raw("  o                Open selected URL in browser (Browser tab)"),
        Line::raw("  c                Connect to selected SSH session or Docker container shell"),
        Line::raw("  w                Run Docker/WP-CLI command in service (Docker tab)"),
        Line::raw("  T                Test selected SSH connection (SSH tab)"),
        Line::raw(""),
        Line::from(Span::styled("SETTINGS (s) & NOTES (n)", theme::accent())),
        Line::raw("  Settings auto-save to ~/.config/orchestrator/settings.json"),
        Line::raw("  Notes: Ctrl+S saves inline, Ctrl+E opens in $EDITOR (vim/nano)"),
        Line::raw("  SSH Modal: Tab moves fields, Ctrl+U clears field, Ctrl+R toggles pwd"),
    ];

    let p = Paragraph::new(lines).scroll((scroll, 0)).block(
        theme::rounded_block_active()
            .title(" Help & Shortcuts  (↑/↓ scroll • [Esc/h/?/q] close) "),
    );
    f.render_widget(p, popup);
}
