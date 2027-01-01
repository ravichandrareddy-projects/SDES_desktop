use crate::db::{self, DbPool};
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiProvider {
    Groq,
    OpenAi,
    Gemini,
    Anthropic,
    OpenRouter,
    Custom,
}

impl AiProvider {
    pub fn default_model(self) -> &'static str {
        match self {
            AiProvider::Groq => "llama-3.1-8b-instant",
            AiProvider::OpenAi => "gpt-4o-mini",
            AiProvider::Gemini => "gemini-2.5-flash",
            AiProvider::Anthropic => "claude-3-5-haiku-latest",
            AiProvider::OpenRouter => "openai/gpt-4o-mini",
            AiProvider::Custom => "llama3.1",
        }
    }

    pub fn display_name(self) -> &'static str {
        match self {
            AiProvider::Groq => "Groq",
            AiProvider::OpenAi => "OpenAI",
            AiProvider::Gemini => "Google Gemini",
            AiProvider::Anthropic => "Anthropic Claude",
            AiProvider::OpenRouter => "OpenRouter",
            AiProvider::Custom => "Custom OpenAI-Compatible",
        }
    }
}

pub fn detect_provider(explicit: Option<&str>, api_key: &str, base_url: Option<&str>) -> AiProvider {
    let exp = explicit.unwrap_or("").trim().to_ascii_lowercase();
    match exp.as_str() {
        "groq" => return AiProvider::Groq,
        "openai" => return AiProvider::OpenAi,
        "gemini" | "google" => return AiProvider::Gemini,
        "anthropic" | "claude" => return AiProvider::Anthropic,
        "openrouter" => return AiProvider::OpenRouter,
        "custom" | "ollama" | "lmstudio" => return AiProvider::Custom,
        _ => {}
    }

    if base_url.map(|u| !u.trim().is_empty()).unwrap_or(false) {
        return AiProvider::Custom;
    }

    let k = api_key.trim();
    if k.starts_with("gsk_") {
        AiProvider::Groq
    } else if k.starts_with("AIza") {
        AiProvider::Gemini
    } else if k.starts_with("sk-ant-") {
        AiProvider::Anthropic
    } else if k.starts_with("sk-or-") {
        AiProvider::OpenRouter
    } else {
        AiProvider::OpenAi
    }
}

/// Strips ```json ... ``` markdown fences or surrounding text so any LLM's JSON parses cleanly.
pub fn extract_json_object(raw: &str) -> String {
    let trimmed = raw.trim();
    if let Some(start_fence) = trimmed.find("```") {
        let after = &trimmed[start_fence + 3..];
        let after_lang = after.strip_prefix("json").unwrap_or(after).trim_start();
        if let Some(end_fence) = after_lang.rfind("```") {
            return after_lang[..end_fence].trim().to_string();
        }
    }
    if let (Some(first), Some(last)) = (trimmed.find('{'), trimmed.rfind('}')) {
        if last > first {
            return trimmed[first..=last].to_string();
        }
    }
    trimmed.to_string()
}

fn is_loopback_endpoint(url: &str) -> bool {
    let Ok(parsed) = url::Url::parse(url.trim()) else {
        return false;
    };
    matches!(
        parsed.host_str().map(|h| h.to_ascii_lowercase()).as_deref(),
        Some("127.0.0.1") | Some("localhost") | Some("::1") | Some("[::1]")
    )
}

fn normalize_openai_chat_url(base_url: &str) -> Result<String, String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let parsed = url::Url::parse(trimmed).map_err(|e| format!("Invalid custom AI endpoint URL: {e}"))?;
    if !matches!(parsed.scheme(), "https" | "http") {
        return Err("Custom AI base URL must use https:// or http://".to_string());
    }
    if parsed.scheme() == "http" && !is_loopback_endpoint(trimmed) {
        return Err("Insecure http:// custom AI URLs are only permitted for localhost/127.0.0.1; use https:// for remote endpoints.".to_string());
    }
    if trimmed.ends_with("/chat/completions") {
        Ok(trimmed.to_string())
    } else if trimmed.ends_with("/v1") {
        Ok(format!("{trimmed}/chat/completions"))
    } else {
        Ok(format!("{trimmed}/v1/chat/completions"))
    }
}

pub async fn complete_json(
    pool: &DbPool,
    system_prompt: &str,
    user_message: &str,
) -> Result<String, String> {
    let pool_clone = pool.clone();
    let (api_key, provider_setting, model_setting, base_url_setting) =
        tauri::async_runtime::spawn_blocking(move || {
            let key = db::read_ai_api_key(&pool_clone).unwrap_or_default();
            let provider = db::read_system_setting(&pool_clone, "ai_provider").ok().flatten();
            let model = db::read_system_setting(&pool_clone, "ai_model").ok().flatten();
            let base_url = db::read_system_setting(&pool_clone, "ai_base_url").ok().flatten();
            (key, provider, model, base_url)
        })
        .await
        .map_err(|e| format!("read AI configuration task failed: {e}"))?;

    if provider_setting
        .as_deref()
        .map(|s| s.trim().eq_ignore_ascii_case("local_device"))
        .unwrap_or(false)
    {
        return Err(
            "LOCAL_DEVICE_PROVIDER: Local on-device EGO AI is active. Use the EGO AI (Local) button in Schedule or the bottom-right EGO AI launcher (or switch AI Provider in Settings -> Integrations for cloud/Ollama API calls)."
                .to_string(),
        );
    }

    let provider = detect_provider(
        provider_setting.as_deref(),
        &api_key,
        base_url_setting.as_deref(),
    );

    let custom_url = base_url_setting
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let allow_empty_key = provider == AiProvider::Custom
        && custom_url.map(is_loopback_endpoint).unwrap_or(false);

    if api_key.trim().is_empty() && !allow_empty_key {
        return Err(
            "AI_API_KEY_MISSING: No AI API key configured. Open Settings -> Integrations and add your key (Groq, OpenAI, Gemini, Claude, OpenRouter, or Custom LLM)."
                .to_string(),
        );
    }

    let model = model_setting
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| provider.default_model())
        .to_string();

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(45))
        .build()
        .map_err(|e| format!("build HTTP client: {e}"))?;

    match provider {
        AiProvider::Gemini => {
            let endpoint = format!(
                "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            );
            let resp = client
                .post(&endpoint)
                .header("x-goog-api-key", api_key.trim())
                .header("Content-Type", "application/json")
                .json(&serde_json::json!({
                    "systemInstruction": { "parts": [{ "text": system_prompt }] },
                    "contents": [{ "role": "user", "parts": [{ "text": user_message }] }],
                    "generationConfig": {
                        "temperature": 0.2,
                        "responseMimeType": "application/json"
                    }
                }))
                .send()
                .await
                .map_err(|e| format!("Gemini request failed: {e}"))?;

            if !resp.status().is_success() {
                let err_text = resp.text().await.unwrap_or_default();
                return Err(format!("Gemini API returned error: {err_text}"));
            }
            let body: serde_json::Value = resp
                .json()
                .await
                .map_err(|e| format!("parse Gemini response: {e}"))?;
            let text = body["candidates"][0]["content"]["parts"][0]["text"]
                .as_str()
                .ok_or_else(|| "missing content in Gemini response".to_string())?;
            Ok(extract_json_object(text))
        }
        AiProvider::Anthropic => {
            let resp = client
                .post("https://api.anthropic.com/v1/messages")
                .header("x-api-key", api_key.trim())
                .header("anthropic-version", "2023-06-01")
                .header("Content-Type", "application/json")
                .json(&serde_json::json!({
                    "model": model,
                    "max_tokens": 4096,
                    "temperature": 0.2,
                    "system": system_prompt,
                    "messages": [
                        { "role": "user", "content": user_message }
                    ]
                }))
                .send()
                .await
                .map_err(|e| format!("Anthropic request failed: {e}"))?;

            if !resp.status().is_success() {
                let err_text = resp.text().await.unwrap_or_default();
                return Err(format!("Anthropic API returned error: {err_text}"));
            }
            let body: serde_json::Value = resp
                .json()
                .await
                .map_err(|e| format!("parse Anthropic response: {e}"))?;
            let text = body["content"][0]["text"]
                .as_str()
                .ok_or_else(|| "missing content in Anthropic response".to_string())?;
            Ok(extract_json_object(text))
        }
        AiProvider::Groq | AiProvider::OpenAi | AiProvider::OpenRouter | AiProvider::Custom => {
            let endpoint = match provider {
                AiProvider::Groq => {
                    "https://api.groq.com/openai/v1/chat/completions".to_string()
                }
                AiProvider::OpenAi => {
                    "https://api.openai.com/v1/chat/completions".to_string()
                }
                AiProvider::OpenRouter => {
                    "https://openrouter.ai/api/v1/chat/completions".to_string()
                }
                AiProvider::Custom => {
                    let raw = custom_url.ok_or_else(|| {
                        "Custom AI provider selected without a Base URL in Settings -> Integrations."
                            .to_string()
                    })?;
                    normalize_openai_chat_url(raw)?
                }
                _ => unreachable!(),
            };

            let mut req = client
                .post(&endpoint)
                .header("Content-Type", "application/json");
            if !api_key.trim().is_empty() {
                req = req.header("Authorization", format!("Bearer {}", api_key.trim()));
            }
            if provider == AiProvider::OpenRouter {
                req = req
                    .header("HTTP-Referer", "https://sdes.focus")
                    .header("X-Title", "SDOES Focus Engine");
            }

            let mut payload = serde_json::json!({
                "model": model,
                "messages": [
                    { "role": "system", "content": system_prompt },
                    { "role": "user", "content": user_message }
                ],
                "temperature": 0.2
            });
            if provider != AiProvider::Custom {
                payload["response_format"] = serde_json::json!({ "type": "json_object" });
            }

            let resp = req
                .json(&payload)
                .send()
                .await
                .map_err(|e| format!("{} request failed: {e}", provider.display_name()))?;

            if !resp.status().is_success() {
                let err_text = resp.text().await.unwrap_or_default();
                return Err(format!(
                    "{} API returned error: {err_text}",
                    provider.display_name()
                ));
            }

            let body: serde_json::Value = resp
                .json()
                .await
                .map_err(|e| format!("parse AI response body: {e}"))?;
            let text = body["choices"][0]["message"]["content"]
                .as_str()
                .ok_or_else(|| "missing content in AI response".to_string())?;
            Ok(extract_json_object(text))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_provider_from_key_prefixes_and_overrides() {
        assert_eq!(detect_provider(None, "gsk_abc", None), AiProvider::Groq);
        assert_eq!(detect_provider(None, "AIzaSyTestKey", None), AiProvider::Gemini);
        assert_eq!(detect_provider(None, "sk-ant-api03-test", None), AiProvider::Anthropic);
        assert_eq!(detect_provider(None, "sk-or-v1-test", None), AiProvider::OpenRouter);
        assert_eq!(detect_provider(None, "sk-proj-test", None), AiProvider::OpenAi);
        assert_eq!(
            detect_provider(None, "", Some("http://127.0.0.1:11434/v1")),
            AiProvider::Custom
        );
        assert_eq!(
            detect_provider(Some("gemini"), "custom-format", None),
            AiProvider::Gemini
        );
    }

    #[test]
    fn extracts_json_from_fenced_llm_output() {
        let fenced = "Here is your schedule:\n```json\n{\"schedule\": []}\n```\nDone.";
        assert_eq!(extract_json_object(fenced), "{\"schedule\": []}");
        assert_eq!(extract_json_object("{\"ok\":true}"), "{\"ok\":true}");
    }

    #[test]
    fn custom_http_requires_loopback() {
        assert!(normalize_openai_chat_url("http://127.0.0.1:11434/v1").is_ok());
        assert!(normalize_openai_chat_url("https://api.together.xyz/v1").is_ok());
        assert!(normalize_openai_chat_url("http://example.com/v1").is_err());
    }
}
