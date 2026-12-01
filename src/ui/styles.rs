use gtk4::gdk;

/// Minimal GTK4 + libadwaita CSS inheriting 100% of Ubuntu 26.04's live theme
/// (light/dark + Yaru accent color), adding crisp structural spacing and pills.
pub const ADWAITA_CSS: &str = r#"
.section-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.7px;
    opacity: 0.65;
}

.toolbar-bar {
    background-color: @window_bg_color;
    border-bottom: 1px solid alpha(@window_fg_color, 0.10);
    padding: 10px 20px;
}

.table-header {
    background-color: alpha(@window_fg_color, 0.04);
    border-bottom: 1px solid alpha(@window_fg_color, 0.12);
    padding: 9px 20px;
}

.project-row {
    background-color: @view_bg_color;
    border-bottom: 1px solid alpha(@window_fg_color, 0.08);
    padding: 12px 20px;
    transition: background-color 120ms ease;
}

.project-row:hover {
    background-color: alpha(@window_fg_color, 0.035);
}

.project-row-running {
    background-color: alpha(@accent_bg_color, 0.09);
}

.project-row-running:hover {
    background-color: alpha(@accent_bg_color, 0.14);
}

.flat-icon-btn {
    padding: 2px 4px;
    min-width: 26px;
    min-height: 26px;
}

.flat-link-btn {
    padding: 0px 2px;
    min-width: 0px;
    min-height: 0px;
}

.flat-link-btn:hover label {
    text-decoration: underline;
    color: @accent_color;
}

.row-action-btn {
    min-width: 90px;
    min-height: 32px;
    padding: 4px 10px;
    font-size: 12.5px;
}

.manage-action-btn {
    min-height: 34px;
    padding: 5px 14px;
    font-size: 13px;
}

.compact-btn {
    min-height: 24px;
    padding: 2px 10px;
    font-size: 12px;
}

.overview-top {
    padding: 18px 20px;
}

.overview-meta {
    background-color: alpha(@window_fg_color, 0.035);
    border-top: 1px solid alpha(@window_fg_color, 0.10);
    border-bottom-left-radius: 12px;
    border-bottom-right-radius: 12px;
    padding: 14px 20px;
}

.actions-bar {
    padding: 12px 18px;
}

.tab-panel {
    padding: 20px 22px;
}

.tab-btn {
    min-height: 34px;
    padding: 5px 15px;
    font-weight: 600;
}

.service-card-header {
    padding: 11px 15px;
    border-bottom: 1px solid alpha(@window_fg_color, 0.09);
    min-height: 34px;
}

.service-card-body {
    padding: 13px 15px;
}

.ssh-row {
    padding: 13px 16px;
}

.ssh-empty-row {
    padding: 16px 18px;
}

.ssh-icon-tile {
    min-width: 38px;
    min-height: 38px;
    border-radius: 9px;
    border: 1px solid alpha(@window_fg_color, 0.12);
    background-color: alpha(@window_fg_color, 0.05);
}

.status-pill {
    border-radius: 999px;
    padding: 2px 10px;
    font-size: 11px;
    font-weight: 700;
    border: 1px solid alpha(@window_fg_color, 0.14);
    background-color: alpha(@window_fg_color, 0.05);
}

.status-pill-active {
    background-color: alpha(@accent_bg_color, 0.16);
    border-color: alpha(@accent_bg_color, 0.55);
    color: @accent_color;
}

.status-pill-warn {
    background-color: alpha(#e5a50a, 0.16);
    border-color: alpha(#e5a50a, 0.55);
    color: #b57a00;
}

.port-badge {
    border-radius: 7px;
    padding: 3px 10px;
    min-height: 24px;
    font-size: 11.5px;
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
    border: 1px solid alpha(@window_fg_color, 0.14);
    background-color: alpha(@window_fg_color, 0.04);
}

.port-badge-http {
    background-color: alpha(@accent_bg_color, 0.13);
    border-color: alpha(@accent_bg_color, 0.45);
    color: @accent_color;
}

.port-badge-http:hover {
    background-color: alpha(@accent_bg_color, 0.22);
}

.status-dot {
    min-width: 9px;
    min-height: 9px;
    border-radius: 999px;
    background-color: alpha(@window_fg_color, 0.25);
}

.status-dot-running {
    background-color: @accent_bg_color;
}

.status-dot-warn {
    background-color: #e5a50a;
}

.fav-active {
    color: #e5a50a;
    font-size: 16px;
}

.fav-inactive {
    opacity: 0.40;
    font-size: 16px;
}

.active-banner {
    border-radius: 9px;
    padding: 3px 6px 3px 11px;
    border: 1px solid alpha(@accent_bg_color, 0.50);
    background-color: alpha(@accent_bg_color, 0.12);
}

.icon-tile {
    min-width: 44px;
    min-height: 44px;
    border-radius: 10px;
    border: 1px solid alpha(@window_fg_color, 0.12);
    background-color: alpha(@window_fg_color, 0.05);
}

.icon-tile-running {
    border-color: alpha(@accent_bg_color, 0.55);
    background-color: alpha(@accent_bg_color, 0.14);
}

.log-drawer {
    background-color: @view_bg_color;
    border-top: 1px solid alpha(@window_fg_color, 0.14);
}

.log-drawer-header {
    background-color: @window_bg_color;
    border-bottom: 1px solid alpha(@window_fg_color, 0.10);
    padding: 8px 16px;
}

.log-view {
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
    font-size: 12px;
}

.subtitle-small {
    font-size: 12px;
    opacity: 0.70;
}

.url-text {
    font-size: 12.5px;
}

.urls-frame {
    border: 1px solid alpha(@window_fg_color, 0.16);
    border-radius: 8px;
    background-color: @view_bg_color;
}
"#;

pub fn install_css() {
    let provider = gtk4::CssProvider::new();
    provider.load_from_string(ADWAITA_CSS);
    if let Some(display) = gdk::Display::default() {
        gtk4::style_context_add_provider_for_display(
            &display,
            &provider,
            gtk4::STYLE_PROVIDER_PRIORITY_APPLICATION,
        );
    }
}
