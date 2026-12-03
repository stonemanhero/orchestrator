use crate::models::LogStream;
use crate::state::SharedState;
use std::io::ErrorKind;
use std::process::Command;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum VpnState {
    Connected,
    Connecting,
    #[default]
    Disconnected,
    Unavailable,
}

#[derive(Debug, Clone, Default)]
pub struct VpnStatus {
    pub state: VpnState,
    pub gateway: Option<String>,
    pub server_ip: Option<String>,
    pub raw: String,
}

impl VpnStatus {
    pub fn short_summary(&self) -> String {
        match self.state {
            VpnState::Connected => {
                if let Some(ref gw) = self.gateway {
                    if let Some(ref ip) = self.server_ip {
                        format!("Connected ({gw} • {ip})")
                    } else {
                        format!("Connected ({gw})")
                    }
                } else {
                    "Connected".to_string()
                }
            }
            VpnState::Connecting => "Connecting...".to_string(),
            VpnState::Disconnected => "Disconnected".to_string(),
            VpnState::Unavailable => "Unavailable (nordlayer not found)".to_string(),
        }
    }
}

fn strip_ansi(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\x1b' && chars.peek() == Some(&'[') {
            chars.next();
            for nc in chars.by_ref() {
                if ('@'..='~').contains(&nc) {
                    break;
                }
            }
        } else {
            out.push(c);
        }
    }
    out
}

fn clean_cli_lines(raw: &str) -> Vec<String> {
    let stripped = strip_ansi(raw);
    let mut lines = Vec::new();
    for chunk in stripped.replace('\r', "\n").lines() {
        let trimmed = chunk.trim();
        if trimmed.is_empty() {
            continue;
        }
        // Skip nordlayer's interactive spinner frames like "[-] Getting status..." or "[|] Connecting..."
        if trimmed.starts_with('[')
            && trimmed.len() >= 4
            && trimmed.as_bytes().get(2) == Some(&b']')
            && matches!(trimmed.as_bytes().get(1), Some(b'-' | b'\\' | b'|' | b'/'))
        {
            continue;
        }
        lines.push(trimmed.to_string());
    }
    lines
}

pub fn parse_nordlayer_status(output: &str) -> VpnStatus {
    let lines = clean_cli_lines(output);
    let mut status = VpnStatus {
        state: VpnState::Disconnected,
        raw: lines.join("\n"),
        ..Default::default()
    };

    for line in &lines {
        if let Some((k, v)) = line.split_once(':') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim();
            if val.is_empty() {
                continue;
            }
            match key.as_str() {
                "vpn" | "status" => {
                    let lower = val.to_ascii_lowercase();
                    if lower.starts_with("connected") {
                        status.state = VpnState::Connected;
                    } else if lower.contains("connecting") || lower.contains("reconnecting") {
                        status.state = VpnState::Connecting;
                    } else {
                        status.state = VpnState::Disconnected;
                    }
                }
                "gateway" => {
                    status.gateway = Some(val.to_string());
                }
                "server address" | "ip" | "server ip" => {
                    status.server_ip = Some(val.to_string());
                }
                _ => {}
            }
        }
    }

    status
}

pub fn get_nordlayer_status() -> VpnStatus {
    let out = match Command::new("nordlayer").arg("status").output() {
        Ok(o) => o,
        Err(e) if e.kind() == ErrorKind::NotFound => {
            return VpnStatus {
                state: VpnState::Unavailable,
                ..Default::default()
            };
        }
        Err(e) => {
            return VpnStatus {
                state: VpnState::Disconnected,
                raw: format!("nordlayer status failed: {e}"),
                ..Default::default()
            };
        }
    };

    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    parse_nordlayer_status(&combined)
}

pub fn connect_nordlayer(shared: &SharedState, gateway: &str) -> Result<VpnStatus, String> {
    let gw = gateway.trim();
    if gw.is_empty() {
        return Err("NordLayer gateway is not configured (set in Settings -> Tools)".to_string());
    }

    shared.add_log(
        "nordlayer",
        LogStream::System,
        &format!("Running: nordlayer connect {gw}"),
    );

    let out = Command::new("nordlayer")
        .args(["connect", gw])
        .output()
        .map_err(|e| {
            let msg = format!("Failed to run nordlayer connect: {e}");
            shared.add_log("nordlayer", LogStream::Stderr, &msg);
            msg
        })?;

    let stdout_lines = clean_cli_lines(&String::from_utf8_lossy(&out.stdout));
    let stderr_lines = clean_cli_lines(&String::from_utf8_lossy(&out.stderr));
    for line in &stdout_lines {
        shared.add_log("nordlayer", LogStream::Stdout, line);
    }
    for line in &stderr_lines {
        shared.add_log("nordlayer", LogStream::Stderr, line);
    }

    let status = get_nordlayer_status();
    if out.status.success() || status.state == VpnState::Connected {
        Ok(status)
    } else {
        let detail = stderr_lines
            .last()
            .or_else(|| stdout_lines.last())
            .cloned()
            .unwrap_or_else(|| format!("nordlayer connect exited with {}", out.status));
        Err(detail)
    }
}

pub fn disconnect_nordlayer(shared: &SharedState) -> Result<VpnStatus, String> {
    shared.add_log("nordlayer", LogStream::System, "Running: nordlayer d");

    let out = Command::new("nordlayer")
        .arg("d")
        .output()
        .map_err(|e| {
            let msg = format!("Failed to run nordlayer d: {e}");
            shared.add_log("nordlayer", LogStream::Stderr, &msg);
            msg
        })?;

    let stdout_lines = clean_cli_lines(&String::from_utf8_lossy(&out.stdout));
    let stderr_lines = clean_cli_lines(&String::from_utf8_lossy(&out.stderr));
    for line in &stdout_lines {
        shared.add_log("nordlayer", LogStream::Stdout, line);
    }
    for line in &stderr_lines {
        shared.add_log("nordlayer", LogStream::Stderr, line);
    }

    let status = get_nordlayer_status();
    if out.status.success() || status.state == VpnState::Disconnected {
        Ok(status)
    } else {
        let detail = stderr_lines
            .last()
            .or_else(|| stdout_lines.last())
            .cloned()
            .unwrap_or_else(|| format!("nordlayer d exited with {}", out.status));
        Err(detail)
    }
}
