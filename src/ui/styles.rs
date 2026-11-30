use gtk::prelude::*;

/// Native Ubuntu GTK3 CSS inheriting 100% of @theme_* colors,
/// tuned for crisp GTK3 box model spacing, alignment, and hierarchy.
pub const UBUNTU_CSS: &str = r#"
.mono {
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
    font-size: 12.5px;
}

.section-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.7px;
    opacity: 0.68;
}

.toolbar-bar {
    background-color: @theme_bg_color;
    border-bottom: 1px solid @borders;
    padding: 10px 20px;
}

.table-header {
    background-color: shade(@theme_bg_color, 0.96);
    border-bottom: 1px solid @borders;
    padding: 9px 20px;
}

.project-row {
    background-color: @theme_base_color;
    border-bottom: 1px solid alpha(@borders, 0.55);
    padding: 11px 20px;
}

.project-row:hover {
    background-color: alpha(@theme_fg_color, 0.035);
}

.project-row-running {
    background-color: alpha(@theme_selected_bg_color, 0.09);
}

.project-row-running:hover {
    background-color: alpha(@theme_selected_bg_color, 0.14);
}

.flat-icon-btn {
    padding: 2px 4px;
    min-width: 24px;
    min-height: 24px;
    border: none;
    background: transparent;
    box-shadow: none;
}

.flat-icon-btn:hover {
    background-color: alpha(@theme_fg_color, 0.08);
    border-radius: 6px;
}

.flat-link-btn {
    padding: 0px 2px;
    min-width: 0px;
    min-height: 0px;
    border: none;
    background: transparent;
    box-shadow: none;
}

.flat-link-btn:hover label {
    text-decoration: underline;
    color: @theme_selected_bg_color;
}

.row-action-btn {
    min-width: 88px;
    min-height: 30px;
    padding: 3px 10px;
    border-radius: 6px;
    font-size: 12.5px;
}

.manage-action-btn {
    min-height: 32px;
    padding: 4px 12px;
    border-radius: 6px;
    font-size: 13px;
}

.card-box {
    background-color: @theme_base_color;
    border: 1px solid @borders;
    border-radius: 10px;
}

.card-top {
    padding: 16px 20px;
}

.card-inner {
    background-color: alpha(@theme_bg_color, 0.72);
    border-top: 1px solid @borders;
    border-bottom-left-radius: 9px;
    border-bottom-right-radius: 9px;
    padding: 12px 20px;
}

.actions-bar {
    background-color: @theme_base_color;
    border: 1px solid @borders;
    border-radius: 10px;
    padding: 10px 16px;
}

.tab-panel {
    background-color: @theme_base_color;
    border: 1px solid @borders;
    border-radius: 10px;
    padding: 18px 20px;
}

.tab-btn {
    min-height: 32px;
    padding: 4px 14px;
    border-radius: 7px;
    font-weight: 500;
}

.service-card {
    background-color: @theme_bg_color;
    border: 1px solid @borders;
    border-radius: 8px;
}

.service-card-header {
    padding: 10px 14px;
    border-bottom: 1px solid alpha(@borders, 0.65);
    min-height: 32px;
}

.service-card-body {
    padding: 12px 14px;
}

.ssh-card {
    background-color: @theme_bg_color;
    border: 1px solid @borders;
    border-radius: 8px;
    padding: 12px 14px;
}

.pill {
    border-radius: 999px;
    padding: 2px 9px;
    font-size: 11px;
    font-weight: 600;
    border: 1px solid @borders;
    background-color: alpha(@theme_fg_color, 0.06);
}

.pill-active {
    background-color: alpha(@theme_selected_bg_color, 0.18);
    border-color: alpha(@theme_selected_bg_color, 0.75);
    color: @theme_selected_bg_color;
}

.pill-warn {
    background-color: alpha(#e3b341, 0.18);
    border-color: alpha(#e3b341, 0.60);
    color: #c69026;
}

.port-badge {
    border-radius: 6px;
    padding: 3px 9px;
    min-height: 22px;
    font-size: 11.5px;
    font-family: "Ubuntu Mono", monospace;
    border: 1px solid @borders;
    background-color: alpha(@theme_fg_color, 0.05);
}

.port-badge-http {
    background-color: alpha(@theme_selected_bg_color, 0.14);
    border-color: alpha(@theme_selected_bg_color, 0.55);
}

.port-badge-http:hover {
    background-color: alpha(@theme_selected_bg_color, 0.24);
}

.status-dot {
    min-width: 9px;
    min-height: 9px;
    border-radius: 999px;
    background-color: alpha(@theme_fg_color, 0.28);
}

.status-dot-running {
    background-color: @theme_selected_bg_color;
}

.status-dot-warn {
    background-color: #e3b341;
}

.fav-active {
    color: #e5a50a;
    font-size: 15px;
}

.fav-inactive {
    opacity: 0.42;
    font-size: 15px;
}

.active-banner {
    border-radius: 7px;
    padding: 2px 6px 2px 10px;
    border: 1px solid alpha(@theme_selected_bg_color, 0.65);
    background-color: alpha(@theme_selected_bg_color, 0.12);
}

.compact-btn {
    min-height: 22px;
    padding: 1px 9px;
    font-size: 12px;
    border-radius: 5px;
}

.log-drawer {
    background-color: @theme_base_color;
    border-top: 1px solid @borders;
}

.log-drawer-header {
    background-color: @theme_bg_color;
    border-bottom: 1px solid @borders;
    padding: 7px 16px;
}

.log-view text {
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
    font-size: 12px;
}

.icon-tile {
    min-width: 44px;
    min-height: 44px;
    border-radius: 9px;
    border: 1px solid @borders;
    background-color: alpha(@theme_fg_color, 0.05);
}

.icon-tile-running {
    border-color: alpha(@theme_selected_bg_color, 0.70);
    background-color: alpha(@theme_selected_bg_color, 0.14);
}

.subtitle-small {
    font-size: 12px;
    opacity: 0.72;
}

.url-text {
    font-size: 12.5px;
}
"#;

pub fn install_css() {
    let provider = gtk::CssProvider::new();
    let _ = provider.load_from_data(UBUNTU_CSS.as_bytes());
    if let Some(screen) = gtk::gdk::Screen::default() {
        gtk::StyleContext::add_provider_for_screen(
            &screen,
            &provider,
            gtk::STYLE_PROVIDER_PRIORITY_APPLICATION,
        );
    }
}
