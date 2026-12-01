use crate::models::{ActiveProcessInfo, LogEntry, LogStream};
use chrono::Local;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

const MAX_LOGS: usize = 500;

#[derive(Default)]
struct InnerState {
    logs: Vec<LogEntry>,
    next_log_id: u64,
    processes: HashMap<String, ActiveProcessInfo>,
    logs_version: u64,
}

#[derive(Clone, Default)]
pub struct SharedState {
    inner: Arc<Mutex<InnerState>>,
}

impl SharedState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn add_log(&self, project: &str, stream: LogStream, text: &str) {
        let mut guard = self.inner.lock().unwrap();
        let ts = Local::now().format("%H:%M:%S").to_string();
        for raw in text.lines() {
            let line = raw.trim_end_matches('\r');
            if line.is_empty() {
                continue;
            }
            guard.next_log_id += 1;
            let id = guard.next_log_id;
            guard.logs.push(LogEntry {
                id,
                timestamp: ts.clone(),
                project: project.to_string(),
                stream,
                line: line.to_string(),
            });
        }
        if guard.logs.len() > MAX_LOGS {
            let drain = guard.logs.len() - MAX_LOGS;
            guard.logs.drain(0..drain);
        }
        guard.logs_version += 1;
    }

    pub fn clear_logs(&self) {
        let mut guard = self.inner.lock().unwrap();
        guard.logs.clear();
        guard.logs_version += 1;
    }

    pub fn logs_snapshot(&self) -> (u64, Vec<LogEntry>) {
        let guard = self.inner.lock().unwrap();
        (guard.logs_version, guard.logs.clone())
    }

    #[allow(dead_code)]
    pub fn logs_version(&self) -> u64 {
        self.inner.lock().unwrap().logs_version
    }

    pub fn register_process(&self, info: ActiveProcessInfo) {
        let mut guard = self.inner.lock().unwrap();
        guard.processes.insert(info.id.clone(), info);
        guard.logs_version += 1;
    }

    pub fn mark_process_exited(&self, id: &str) {
        let mut guard = self.inner.lock().unwrap();
        if let Some(p) = guard.processes.get_mut(id) {
            p.running = false;
            guard.logs_version += 1;
        }
    }

    pub fn running_processes(&self) -> Vec<ActiveProcessInfo> {
        let guard = self.inner.lock().unwrap();
        guard
            .processes
            .values()
            .filter(|p| p.running)
            .cloned()
            .collect()
    }

    pub fn kill_process_by_id(&self, process_id: &str) -> bool {
        let target = {
            let mut guard = self.inner.lock().unwrap();
            let info = if let Some(p) = guard.processes.get_mut(process_id) {
                if p.running {
                    p.running = false;
                    Some((p.project.clone(), p.label.clone(), p.pid))
                } else {
                    None
                }
            } else {
                None
            };
            if info.is_some() {
                guard.logs_version += 1;
            }
            info
        };

        if let Some((project, label, pid_opt)) = target {
            if let Some(pid) = pid_opt {
                crate::servers::kill_pid_safely(pid);
            }
            self.add_log(&project, LogStream::System, &format!("Stopped [{label}]"));
            true
        } else {
            false
        }
    }
}
