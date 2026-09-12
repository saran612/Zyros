use std::process::Stdio;
use tokio::process::Command;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::sync::mpsc::Sender;
use std::sync::Arc;
use tokio::sync::Mutex;
use tokio::sync::oneshot;
use crate::onboard::domain::ProgressEvent;

pub type ActiveProcess = Arc<Mutex<Option<oneshot::Sender<()>>>>;

const CATALOG_MAPPINGS: &[(&str, &str)] = &[
    ("deepseek r1 1.5b", "deepseek-r1:1.5b"),
    ("deepseek r1 7b", "deepseek-r1:7b"),
    ("deepseek r1 8b", "deepseek-r1:8b"),
    ("deepseek r1 14b", "deepseek-r1:14b"),
    ("deepseek r1 32b", "deepseek-r1:32b"),
    ("phi-4 14b", "phi4:14b"),
    ("phi 4 14b", "phi4:14b"),
    ("qwen 2.5 coder 1.5b", "qwen2.5-coder:1.5b"),
    ("qwen 2.5 coder 3b", "qwen2.5-coder:3b"),
    ("qwen 2.5 coder 7b", "qwen2.5-coder:7b"),
    ("qwen 2.5 coder 14b", "qwen2.5-coder:14b"),
    ("qwen 2.5 coder 32b", "qwen2.5-coder:32b"),
    ("codestral 22b", "codestral:22b"),
    ("code llama 7b", "codellama:7b"),
    ("starcoder2 7b", "starcoder2:7b"),
    ("qwen 2.5 0.5b", "qwen2.5:0.5b"),
    ("qwen 2.5 1.5b", "qwen2.5:1.5b"),
    ("qwen 2.5 3b", "qwen2.5:3b"),
    ("qwen 2.5 7b", "qwen2.5:7b"),
    ("qwen 2.5 14b", "qwen2.5:14b"),
    ("qwen 2.5 32b", "qwen2.5:32b"),
    ("qwen 2.5 72b", "qwen2.5:72b"),
    ("llama 3.2 1b", "llama3.2:1b"),
    ("llama 3.2 3b", "llama3.2:3b"),
    ("llama 3.1 8b", "llama3.1:8b"),
    ("llama 3.3 70b", "llama3.3:70b"),
    ("llama 3 8b", "llama3:8b"),
    ("gemma 2 2b", "gemma2:2b"),
    ("gemma 2 9b", "gemma2:9b"),
    ("gemma 2 27b", "gemma2:27b"),
    ("phi 3.5 mini", "phi3.5"),
    ("mistral 7b", "mistral:7b"),
    ("mistral nemo 12b", "mistral-nemo"),
    ("command r 35b", "command-r"),
    ("command r+ 104b", "command-r-plus"),
    ("mixtral 8x7b", "mixtral"),
    ("smollm2 1.7b", "smollm2:1.7b"),
    ("llava 7b", "llava:7b"),
    ("moondream2 1.4b", "moondream"),
    ("bakllava 7b", "bakllava"),
];

async fn get_installed_ollama_models() -> Vec<String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(1500))
        .build()
        .unwrap_or_default();
    if let Ok(res) = client.get("http://localhost:11434/api/tags").send().await {
        if let Ok(tags) = res.json::<serde_json::Value>().await {
            if let Some(models) = tags.get("models").and_then(|m| m.as_array()) {
                return models
                    .iter()
                    .filter_map(|m| m.get("name").and_then(|v| v.as_str()).map(|s| s.to_string()))
                    .collect();
            }
        }
    }
    Vec::new()
}

fn resolve_tag_from_name(input: &str) -> String {
    let trimmed = input.trim();
    let lower = trimmed.to_lowercase();

    for (pattern, tag) in CATALOG_MAPPINGS {
        if lower.contains(pattern) {
            return (*tag).to_string();
        }
    }

    if trimmed.contains(':') || (!trimmed.contains(' ') && !trimmed.is_empty()) {
        return lower;
    }

    let cleaned: String = lower
        .chars()
        .map(|c| if c.is_alphanumeric() || c == '.' || c == ':' || c == '-' || c == '_' { c } else { ' ' })
        .collect();
    let parts: Vec<&str> = cleaned.split_whitespace().collect();
    if parts.len() >= 2 {
        format!("{}:{}", parts[0], parts[1..].join("-"))
    } else if !parts.is_empty() {
        parts[0].to_string()
    } else {
        lower
    }
}

pub async fn run_install_and_pull(
    model_name: String,
    tx: Sender<ProgressEvent>,
    active_proc: ActiveProcess,
) {
    let resolved_tag = resolve_tag_from_name(&model_name);

    // 1. Check if Ollama is installed
    let _ = tx.send(ProgressEvent {
        status: "checking".to_string(),
        percentage: 0,
        message: "Checking if Ollama is installed...".to_string(),
    }).await;

    let has_ollama = Command::new("which")
        .arg("ollama")
        .output()
        .await
        .map(|o| o.status.success())
        .unwrap_or(false);

    if !has_ollama {
        let _ = tx.send(ProgressEvent {
            status: "installing".to_string(),
            percentage: 5,
            message: "Ollama not found. Running installer...".to_string(),
        }).await;

        // Setup oneshot cancel channel for installation step
        let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
        {
            let mut guard = active_proc.lock().await;
            *guard = Some(cancel_tx);
        }

        let install_cmd = Command::new("sh")
            .arg("-c")
            .arg("curl -fsSL https://ollama.com/install.sh | sh")
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn();

        match install_cmd {
            Ok(mut child) => {
                let stdout = child.stdout.take();
                let mut reader = stdout.map(|s| BufReader::new(s).lines());
                let mut progress = 5;
                let mut cancelled = false;

                if let Some(ref mut lines_reader) = reader {
                    loop {
                        tokio::select! {
                            line_res = lines_reader.next_line() => {
                                match line_res {
                                    Ok(Some(line)) => {
                                        progress = std::cmp::min(progress + 3, 90);
                                        let _ = tx.send(ProgressEvent {
                                            status: "installing".to_string(),
                                            percentage: progress,
                                            message: format!("Installing Ollama: {}", line),
                                        }).await;
                                    }
                                    _ => break,
                                }
                            }
                            _ = &mut cancel_rx => {
                                let _ = child.kill().await;
                                cancelled = true;
                                break;
                            }
                        }
                    }
                }

                if cancelled {
                    let _ = tx.send(ProgressEvent {
                        status: "failed".to_string(),
                        percentage: 0,
                        message: "Installation cancelled by user.".to_string(),
                    }).await;
                    return;
                }

                // Wait for exit
                let success = tokio::select! {
                    status_res = child.wait() => {
                        status_res.map(|s| s.success()).unwrap_or(false)
                    }
                    _ = &mut cancel_rx => {
                        let _ = child.kill().await;
                        false
                    }
                };

                if !success {
                    let _ = tx.send(ProgressEvent {
                        status: "failed".to_string(),
                        percentage: 0,
                        message: "Failed to install Ollama. You may need manual sudo installation.".to_string(),
                    }).await;
                    return;
                }
            }
            Err(e) => {
                let _ = tx.send(ProgressEvent {
                    status: "failed".to_string(),
                    percentage: 0,
                    message: format!("Failed to start installation command: {}", e),
                }).await;
                return;
            }
        }
    }

    // Check if cancellation happened between steps
    {
        let guard = active_proc.lock().await;
        if guard.is_none() && !has_ollama {
            // Cancelled in step 1
            return;
        }
    }

    // 2. Check if model is ALREADY installed locally on this machine
    let installed_models = get_installed_ollama_models().await;
    let exact_match = installed_models.iter().find(|m| {
        m.eq_ignore_ascii_case(&model_name)
            || m.eq_ignore_ascii_case(&resolved_tag)
            || m.split(':').next().unwrap_or("").eq_ignore_ascii_case(&model_name)
            || m.split(':').next().unwrap_or("").eq_ignore_ascii_case(&resolved_tag)
    });

    if let Some(installed_tag) = exact_match {
        let active_tag = installed_tag.clone();
        let _ = tx.send(ProgressEvent {
            status: "checking".to_string(),
            percentage: 50,
            message: format!("Model '{}' verified on local workstation.", active_tag),
        }).await;

        tokio::time::sleep(tokio::time::Duration::from_millis(300)).await;

        let _ = tx.send(ProgressEvent {
            status: "completed".to_string(),
            percentage: 100,
            message: format!("Model '{}' activated successfully and ready for inference.", active_tag),
        }).await;

        // Save model to user profile
        let mut data = super::storage::read_user_data();
        data.active_model = Some(active_tag);
        let _ = super::storage::write_user_data(&data);

        let mut guard = active_proc.lock().await;
        *guard = None;
        return;
    }

    // 3. Start the model download/pull for uninstalled models
    let _ = tx.send(ProgressEvent {
        status: "downloading".to_string(),
        percentage: 0,
        message: format!("Starting download of {}...", resolved_tag),
    }).await;

    // Setup oneshot cancel channel for download step
    let (cancel_tx, mut cancel_rx) = oneshot::channel::<()>();
    {
        let mut guard = active_proc.lock().await;
        *guard = Some(cancel_tx);
    }

    let pull_cmd = Command::new("ollama")
        .arg("pull")
        .arg(&resolved_tag)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn();

    match pull_cmd {
        Ok(mut child) => {
            let stderr = child.stderr.take();
            let mut reader = stderr.map(|s| BufReader::new(s).lines());
            let mut cancelled = false;

            if let Some(ref mut lines_reader) = reader {
                loop {
                    tokio::select! {
                        line_res = lines_reader.next_line() => {
                            match line_res {
                                Ok(Some(line)) => {
                                    let clean_line = line.trim();
                                    if clean_line.is_empty() {
                                        continue;
                                    }

                                    let mut pct = 0;
                                    let mut found_pct = false;

                                    if let Some(pct_idx) = clean_line.find('%') {
                                        let mut start = pct_idx;
                                        while start > 0 {
                                            let prev_char = clean_line.chars().nth(start - 1).unwrap_or(' ');
                                            if prev_char.is_ascii_digit() {
                                                start -= 1;
                                            } else {
                                                break;
                                            }
                                        }
                                        if start < pct_idx {
                                            if let Ok(val) = clean_line[start..pct_idx].parse::<u32>() {
                                                pct = val;
                                                found_pct = true;
                                            }
                                        }
                                    }

                                    let _ = tx.send(ProgressEvent {
                                        status: "downloading".to_string(),
                                        percentage: if found_pct { pct } else { 0 },
                                        message: clean_line.to_string(),
                                    }).await;
                                }
                                _ => break,
                            }
                        }
                        _ = &mut cancel_rx => {
                            let _ = child.kill().await;
                            cancelled = true;
                            break;
                        }
                    }
                }
            }

            if cancelled {
                let _ = tx.send(ProgressEvent {
                    status: "failed".to_string(),
                    percentage: 0,
                    message: "Download cancelled by user.".to_string(),
                }).await;
                return;
            }

            let success = tokio::select! {
                status_res = child.wait() => {
                    status_res.map(|s| s.success()).unwrap_or(false)
                }
                _ = &mut cancel_rx => {
                    let _ = child.kill().await;
                    false
                }
            };

            if success {
                let _ = tx.send(ProgressEvent {
                    status: "completed".to_string(),
                    percentage: 100,
                    message: format!("Successfully pulled and initialized model {}!", resolved_tag),
                }).await;

                // Save model to user profile
                let mut data = super::storage::read_user_data();
                data.active_model = Some(resolved_tag);
                let _ = super::storage::write_user_data(&data);
            } else {
                let _ = tx.send(ProgressEvent {
                    status: "failed".to_string(),
                    percentage: 0,
                    message: "Download process returned an error status.".to_string(),
                }).await;
            }
        }
        Err(e) => {
            let _ = tx.send(ProgressEvent {
                status: "failed".to_string(),
                percentage: 0,
                message: format!("Failed to spawn download process: {}", e),
            }).await;
        }
    }

    // Reset process state
    {
        let mut guard = active_proc.lock().await;
        *guard = None;
    }
}

pub async fn cancel_active_process(active_proc: ActiveProcess) -> Result<(), String> {
    let mut guard = active_proc.lock().await;
    if let Some(cancel_tx) = guard.take() {
        let _ = cancel_tx.send(());
        Ok(())
    } else {
        Err("No active download or installation process to cancel.".to_string())
    }
}
