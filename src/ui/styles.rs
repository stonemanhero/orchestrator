use gtk::prelude::*;

/// Minimal CSS that inherits 100% of Ubuntu's native GTK theme colors (@theme_*),
/// adding only structural polish (cards, status pills, uniform action buttons, monospace).
pub const UBUNTU_CSS: &str = r#"
.mono {
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
}

.section-title {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.6px;
    opacity: 0.72;
}

.table-header {
    background-color: @theme_bg_color;
    border-bottom: 1px solid @borders;
    padding: 8px 16px;
}

.project-row {
    padding: 10px 16px;
    border-bottom: 1px solid alpha(@borders, 0.55);
}

.project-row:hover {
    background-color: alpha(@theme_fg_color, 0.04);
}

.project-row-running {
    background-color: alpha(@theme_selected_bg_color, 0.10);
}

.project-row-running:hover {
    background-color: alpha(@theme_selected_bg_color, 0.15);
}

.row-action-btn {
    min-width: 92px;
    min-height: 28px;
    padding: 2px 8px;
}

.card-box {
    background-color: @theme_base_color;
    border: 1px solid @borders;
    border-radius: 10px;
}

.card-inner {
    background-color: alpha(@theme_bg_color, 0.65);
    border-top: 1px solid @borders;
    border-bottom-left-radius: 9px;
    border-bottom-right-radius: 9px;
}

.service-card {
    background-color: @theme_bg_color;
    border: 1px solid @borders;
    border-radius: 8px;
}

.service-card-header {
    padding: 10px 14px;
    border-bottom: 1px solid alpha(@borders, 0.65);
}

.service-card-body {
    padding: 10px 14px;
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
    background-color: alpha(@theme_selected_bg_color, 0.22);
    border-color: @theme_selected_bg_color;
    color: @theme_selected_bg_color;
}

.pill-warn {
    background-color: alpha(#e3b341, 0.18);
    border-color: alpha(#e3b341, 0.55);
    color: #c69026;
}

.port-badge {
    border-radius: 6px;
    padding: 2px 8px;
    font-size: 11px;
    font-family: "Ubuntu Mono", monospace;
    border: 1px solid @borders;
    background-color: alpha(@theme_fg_color, 0.05);
}

.port-badge-http {
    background-color: alpha(@theme_selected_bg_color, 0.16);
    border-color: alpha(@theme_selected_bg_color, 0.6);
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
}

.fav-inactive {
    opacity: 0.45;
}

.active-banner {
    border-radius: 8px;
    padding: 2px 10px;
    border: 1px solid alpha(@theme_selected_bg_color, 0.7);
    background-color: alpha(@theme_selected_bg_color, 0.14);
}

.log-drawer {
    background-color: @theme_base_color;
    border-top: 1px solid @borders;
}

.log-view text {
    font-family: "Ubuntu Mono", "JetBrains Mono", monospace;
    font-size: 12px;
}

.icon-tile {
    min-width: 40px;
    min-height: 40px;
    border-radius: 8px;
    border: 1px solid @borders;
    background-color: alpha(@theme_fg_color, 0.05);
}

.icon-tile-running {
    border-color: alpha(@theme_selected_bg_color, 0.7);
    background-color: alpha(@theme_selected_bg_color, 0.16);
}

.settings-tabs {
    border-bottom: 1px solid @borders;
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
