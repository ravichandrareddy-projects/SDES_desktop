//! Lightweight Windows SAPI speech output for EGO AI.
//! Zero microphone permission, zero extra Rust crates, non-blocking playback.
//! Stops stale speech immediately when a new line is spoken or speech is muted/disabled.

use serde::{Deserialize, Serialize};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use crate::db;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EgoVoiceInfo {
    pub name: String,
    pub culture: String,
    pub gender: String,
}

#[derive(Default)]
struct SpeechState {
    active_child: Option<Child>,
    last_block_spoken_at: Option<Instant>,
}

fn speech_state() -> &'static Mutex<SpeechState> {
    static STATE: OnceLock<Mutex<SpeechState>> = OnceLock::new();
    STATE.get_or_init(|| Mutex::new(SpeechState::default()))
}

static SPEECH_GEN: AtomicU64 = AtomicU64::new(0);

#[cfg(windows)]
fn hidden_powershell_cmd() -> Command {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let mut cmd = Command::new("powershell.exe");
    cmd.args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command"]);
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

pub fn stop_speech_internal() {
    SPEECH_GEN.fetch_add(1, Ordering::SeqCst);
    if let Ok(mut guard) = speech_state().lock() {
        if let Some(mut child) = guard.active_child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

fn sanitize_for_ps_single_quote(input: &str) -> String {
    input
        .chars()
        .filter(|c| !c.is_control() || *c == ' ')
        .take(260)
        .collect::<String>()
        .replace('\'', "''")
}

#[tauri::command]
pub async fn ego_list_voices() -> Result<Vec<EgoVoiceInfo>, String> {
    #[cfg(not(windows))]
    {
        return Ok(Vec::new());
    }
    #[cfg(windows)]
    {
        tauri::async_runtime::spawn_blocking(|| {
            let script = r#"
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$out = @()
foreach ($v in $s.GetInstalledVoices()) {
  if ($v.Enabled) {
    $out += [PSCustomObject]@{
      name = [string]$v.VoiceInfo.Name
      culture = [string]$v.VoiceInfo.Culture.Name
      gender = [string]$v.VoiceInfo.Gender
    }
  }
}
$s.Dispose()
$out | ConvertTo-Json -Compress
"#;
            let output = hidden_powershell_cmd()
                .arg(script)
                .stdout(Stdio::piped())
                .stderr(Stdio::null())
                .output()
                .map_err(|e| format!("enumerate voices failed: {e}"))?;
            let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if raw.is_empty() {
                return Ok(Vec::new());
            }
            if raw.starts_with('[') {
                serde_json::from_str::<Vec<EgoVoiceInfo>>(&raw)
                    .map_err(|e| format!("parse voices json: {e}"))
            } else {
                let single: EgoVoiceInfo = serde_json::from_str(&raw)
                    .map_err(|e| format!("parse voice json: {e}"))?;
                Ok(vec![single])
            }
        })
        .await
        .map_err(|e| format!("voice task failed: {e}"))?
    }
}

pub fn speak_internal(text: &str, voice_name: Option<&str>, is_block_event: bool) {
    #[cfg(not(windows))]
    {
        let _ = (text, voice_name, is_block_event);
        return;
    }
    #[cfg(windows)]
    {
        let cleaned = text.trim();
        if cleaned.is_empty() {
            return;
        }

        // Debounce repeated block lines so rapid tab/app violations never spam audio.
        if is_block_event {
            if let Ok(mut guard) = speech_state().lock() {
                if let Some(last) = guard.last_block_spoken_at {
                    if last.elapsed() < Duration::from_secs(6) {
                        return;
                    }
                }
                guard.last_block_spoken_at = Some(Instant::now());
            }
        }

        stop_speech_internal();
        let my_gen = SPEECH_GEN.load(Ordering::SeqCst);
        let safe_text = sanitize_for_ps_single_quote(cleaned);
        let voice_block = match voice_name.map(str::trim).filter(|s| !s.is_empty()) {
            Some(v) => {
                let sv = sanitize_for_ps_single_quote(v);
                format!("try {{ $s.SelectVoice('{sv}') }} catch {{}}")
            }
            None => String::new(),
        };

        let script = format!(
            "Add-Type -AssemblyName System.Speech; \
             $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; \
             $s.Rate = 0; $s.Volume = 90; {voice_block}; \
             $s.Speak('{safe_text}'); $s.Dispose()"
        );

        let child = hidden_powershell_cmd()
            .arg(script)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn();

        if let Ok(c) = child {
            if SPEECH_GEN.load(Ordering::SeqCst) != my_gen {
                let mut stale = c;
                let _ = stale.kill();
                let _ = stale.wait();
                return;
            }
            if let Ok(mut guard) = speech_state().lock() {
                guard.active_child = Some(c);
            }
        }
    }
}

#[tauri::command]
pub async fn ego_speak(
    state: tauri::State<'_, crate::commands::AppState>,
    text: String,
    voice_name: Option<String>,
    event_kind: Option<String>,
) -> Result<bool, String> {
    let pool = state.db.clone();
    let kind = event_kind.unwrap_or_default();
    let force_preview = kind == "preview";

    let (enabled, saved_voice) = tauri::async_runtime::spawn_blocking(move || {
        let on = db::read_setting_flag(&pool, "ego_voice_enabled", false);
        let v = db::read_system_setting(&pool, "ego_voice_name").ok().flatten();
        (on, v)
    })
    .await
    .map_err(|e| format!("read voice setting: {e}"))?;

    if !enabled && !force_preview {
        return Ok(false);
    }

    let chosen = voice_name
        .filter(|s| !s.trim().is_empty())
        .or(saved_voice);
    let is_block = kind == "block";
    speak_internal(&text, chosen.as_deref(), is_block);
    Ok(true)
}

#[tauri::command]
pub async fn ego_stop_speech() -> Result<(), String> {
    stop_speech_internal();
    Ok(())
}

/// Built-in non-blocking event phrases (never waits on LLM inference).
#[allow(dead_code)]
pub fn builtin_phrase(event_kind: &str, target: &str) -> String {
    let clean = target.trim();
    match event_kind {
        "block" => {
            if clean.is_empty() {
                "Stay focused. That distraction is paused until your session ends.".to_string()
            } else {
                format!("{clean} is paused until your focus session ends.")
            }
        }
        "complete" => "Good job. Focus session complete.".to_string(),
        _ => String::new(),
    }
}
