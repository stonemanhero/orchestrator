use ratatui::style::{Color, Modifier, Style};

/// Terminal-native color palette that inherits the user's terminal background
/// so it looks crisp in both dark and light terminal themes.
pub const ACCENT: Color = Color::LightMagenta;
pub const ACCENT_ALT: Color = Color::Cyan;
pub const SUCCESS: Color = Color::Green;
pub const WARNING: Color = Color::Yellow;
pub const DANGER: Color = Color::Red;
pub const MUTED: Color = Color::DarkGray;
pub const BORDER: Color = Color::DarkGray;
pub const BORDER_ACTIVE: Color = Color::LightMagenta;

pub fn title() -> Style {
    Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)
}

pub fn heading() -> Style {
    Style::default().add_modifier(Modifier::BOLD)
}

pub fn muted() -> Style {
    Style::default().fg(MUTED)
}

pub fn accent() -> Style {
    Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)
}

pub fn cyan() -> Style {
    Style::default().fg(ACCENT_ALT)
}

pub fn running() -> Style {
    Style::default().fg(SUCCESS).add_modifier(Modifier::BOLD)
}

pub fn warn() -> Style {
    Style::default().fg(WARNING).add_modifier(Modifier::BOLD)
}

pub fn danger() -> Style {
    Style::default().fg(DANGER).add_modifier(Modifier::BOLD)
}

pub fn selected_row() -> Style {
    Style::default()
        .bg(Color::Rgb(58, 42, 82))
        .fg(Color::White)
        .add_modifier(Modifier::BOLD)
}

pub fn active_tab() -> Style {
    Style::default()
        .bg(Color::Rgb(92, 58, 138))
        .fg(Color::White)
        .add_modifier(Modifier::BOLD)
}

pub fn key_badge() -> Style {
    Style::default()
        .fg(Color::LightMagenta)
        .add_modifier(Modifier::BOLD)
}

pub fn border() -> Style {
    Style::default().fg(BORDER)
}

pub fn border_active() -> Style {
    Style::default().fg(BORDER_ACTIVE)
}
