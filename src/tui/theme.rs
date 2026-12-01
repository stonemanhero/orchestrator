use ratatui::style::{Color, Modifier, Style};
use ratatui::widgets::{Block, BorderType, Borders};

/// Refined terminal color palette tuned for crisp legibility on both
/// Ubuntu's translucent purple terminal and standard dark/light terminals.
pub const ACCENT: Color = Color::Rgb(198, 138, 255);
pub const ACCENT_ALT: Color = Color::Rgb(110, 214, 245);
pub const SUCCESS: Color = Color::Rgb(86, 211, 100);
pub const WARNING: Color = Color::Rgb(245, 194, 66);
pub const DANGER: Color = Color::Rgb(248, 102, 102);
pub const MUTED: Color = Color::Rgb(154, 148, 176);
pub const BORDER: Color = Color::Rgb(116, 104, 144);
pub const BORDER_ACTIVE: Color = Color::Rgb(198, 138, 255);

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

/// Highlight background only — preserves per-cell semantic foreground colors
/// (green running dot, gold star, cyan URL) on the selected row.
pub fn selected_row() -> Style {
    Style::default()
        .bg(Color::Rgb(66, 44, 102))
        .add_modifier(Modifier::BOLD)
}

pub fn active_tab() -> Style {
    Style::default()
        .bg(Color::Rgb(114, 68, 184))
        .fg(Color::White)
        .add_modifier(Modifier::BOLD)
}

pub fn key_badge() -> Style {
    Style::default().fg(ACCENT).add_modifier(Modifier::BOLD)
}

pub fn ssh_button_key() -> Style {
    Style::default()
        .bg(Color::Rgb(54, 42, 82))
        .fg(ACCENT)
        .add_modifier(Modifier::BOLD)
}

pub fn ssh_button() -> Style {
    Style::default()
        .bg(Color::Rgb(54, 42, 82))
        .fg(ACCENT_ALT)
        .add_modifier(Modifier::BOLD)
}

pub fn ssh_add_button() -> Style {
    Style::default()
        .bg(Color::Rgb(54, 42, 82))
        .fg(MUTED)
}

pub fn border() -> Style {
    Style::default().fg(BORDER)
}

pub fn border_active() -> Style {
    Style::default().fg(BORDER_ACTIVE)
}

pub fn rounded_block<'a>() -> Block<'a> {
    Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(border())
}

pub fn rounded_block_active<'a>() -> Block<'a> {
    Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(border_active())
}
