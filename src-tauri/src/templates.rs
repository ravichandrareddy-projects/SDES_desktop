use serde::{Deserialize, Serialize};
use std::path::PathBuf;

/// Focus Template — predefined app/website allowlists the user can pick per block.
/// Stored as editable JSON files in <app-data>/templates so a future AI generator
/// can produce/consume the exact same schema without any backend change.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FocusTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub color: String,
    #[serde(default)]
    pub apps: Vec<String>,
    #[serde(default)]
    pub websites: Vec<String>,
    #[serde(default)]
    pub suggested_blocks: Vec<TemplateBlock>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TemplateBlock {
    pub task_name: String,
    pub start_time: String,
    pub end_time: String,
}

fn seed_aiml() -> FocusTemplate {
    FocusTemplate {
        id: "aiml-learning".into(),
        name: "AI / ML Learning".into(),
        description: "Python, notebooks, datasets & ML docs — everything you need to train models, nothing to distract you.".into(),
        icon: "BrainCircuit".into(),
        color: "#8b5cf6".into(),
        apps: vec![
            "code".into(), "code.exe".into(), "python".into(), "python3".into(), "python.exe".into(),
            "jupyter".into(), "jupyter-lab".into(), "jupyter-notebook".into(), "notebook.exe".into(),
            "pycharm".into(), "pycharm64.exe".into(), "terminal".into(), "windowsterminal.exe".into(),
            "gnome-terminal-server".into(), "konsole".into(), "konsole.exe".into(),
            "chrome".into(), "chrome.exe".into(), "msedge.exe".into(), "microsoft edge".into(),
            "firefox".into(), "firefox.exe".into(), "brave".into(), "brave.exe".into(),
            "chromium".into(), "google-chrome".into(), "anaconda-navigator.exe".into(),
            "spyder.exe".into(), "rstudio.exe".into(), "docker desktop.exe".into(), "docker".into(),
            "calculator.exe".into(), "gnome-calculator".into(), "preview.exe".into(),
            "sumatrapdf.exe".into(), "acrobat.exe".into(), "okular".into(), "evince".into(),
        ],
        websites: vec![
            "colab.research.google.com".into(), "kaggle.com".into(), "github.com".into(),
            "stackoverflow.com".into(), "docs.python.org".into(), "pandas.pydata.org".into(),
            "numpy.org".into(), "scikit-learn.org".into(), "pytorch.org".into(),
            "tensorflow.org".into(), "huggingface.co".into(), "keras.io".into(),
            "arxiv.org".into(), "paperswithcode.com".into(), "coursera.org".into(),
            "khanacademy.org".into(), "w3schools.com".into(), "realpython.com".into(),
            "medium.com".into(), "towardsdatascience.com".into(), "analyticsvidhya.com".into(),
            "jupyter.org".into(), "anaconda.com".into(), "matplotlib.org".into(),
        ],
        suggested_blocks: vec![
            TemplateBlock { task_name: "ML Theory Study".into(), start_time: "09:00".into(), end_time: "11:00".into() },
            TemplateBlock { task_name: "Hands-on Python ML Practice".into(), start_time: "11:15".into(), end_time: "13:00".into() },
            TemplateBlock { task_name: "Lunch Break".into(), start_time: "13:00".into(), end_time: "14:00".into() },
            TemplateBlock { task_name: "Kaggle / Project Work".into(), start_time: "14:00".into(), end_time: "17:00".into() },
        ],
    }
}

fn seed_webdev() -> FocusTemplate {
    FocusTemplate {
        id: "web-development".into(),
        name: "Web Development".into(),
        description: "Editors, browsers, dev servers & MDN — build and ship web projects distraction-free.".into(),
        icon: "Code2".into(),
        color: "#06b6d4".into(),
        apps: vec![
            "code".into(), "code.exe".into(), "node".into(), "node.exe".into(), "npm.exe".into(),
            "git".into(), "git.exe".into(), "terminal".into(), "windowsterminal.exe".into(),
            "gnome-terminal-server".into(), "konsole".into(), "iterm2".into(),
            "chrome".into(), "chrome.exe".into(), "msedge.exe".into(), "firefox".into(),
            "firefox.exe".into(), "brave".into(), "brave.exe".into(), "chromium".into(),
            "google-chrome".into(), "sublime_text.exe".into(), "webstorm64.exe".into(),
            "postman.exe".into(), "insomnia.exe".into(), "docker".into(), "filezilla.exe".into(),
        ],
        websites: vec![
            "github.com".into(), "stackoverflow.com".into(), "developer.mozilla.org".into(),
            "docs.microsoft.com".into(), "learn.microsoft.com".into(), "react.dev".into(),
            "nextjs.org".into(), "vitejs.dev".into(), "tailwindcss.com".into(),
            "typescriptlang.org".into(), "nodejs.org".into(), "npmjs.com".into(),
            "caniuse.com".into(), "css-tricks.com".into(), "web.dev".into(),
            "figma.com".into(), "vercel.com".into(), "netlify.com".into(),
            "w3schools.com".into(), "freecodecamp.org".into(), "theodinproject.com".into(),
        ],
        suggested_blocks: vec![
            TemplateBlock { task_name: "Feature Development".into(), start_time: "09:00".into(), end_time: "12:00".into() },
            TemplateBlock { task_name: "Lunch Break".into(), start_time: "12:00".into(), end_time: "13:00".into() },
            TemplateBlock { task_name: "Debugging & Code Review".into(), start_time: "13:00".into(), end_time: "16:00".into() },
            TemplateBlock { task_name: "Deploy & Documentation".into(), start_time: "16:00".into(), end_time: "17:30".into() },
        ],
    }
}

fn seed_exam_study() -> FocusTemplate {
    FocusTemplate {
        id: "exam-study".into(),
        name: "Exam Study".into(),
        description: "PDF readers, note apps and reference sites only — pure revision mode.".into(),
        icon: "GraduationCap".into(),
        color: "#eab308".into(),
        apps: vec![
            "acrobat.exe".into(), "acrotray.exe".into(), "sumatrapdf.exe".into(),
            "foxitpdfreader.exe".into(), "onenote.exe".into(), "notion.exe".into(),
            "obsidian.exe".into(), "notepad.exe".into(), "gedit".into(), "kate".into(),
            "textedit.exe".into(), "word.exe".into(), "winword.exe".into(),
            "chrome".into(), "chrome.exe".into(), "msedge.exe".into(), "firefox".into(),
            "firefox.exe".into(), "brave".into(), "brave.exe".into(),
            "microsoft edge".into(), "evince".into(), "okular".into(), "xreader".into(),
            "anki.exe".into(), "libreoffice".into(), "soffice.exe".into(),
        ],
        websites: vec![
            "quizlet.com".into(), "khanacademy.org".into(), "coursera.org".into(),
            "edx.org".into(), "ankiweb.net".into(), "scholar.google.com".into(),
            "wikipedia.org".into(), "docs.google.com".into(), "drive.google.com".into(),
            "onedrive.live.com".into(), "notion.so".into(),
        ],
        suggested_blocks: vec![
            TemplateBlock { task_name: "Deep Revision Session 1".into(), start_time: "09:00".into(), end_time: "10:30".into() },
            TemplateBlock { task_name: "Short Break".into(), start_time: "10:30".into(), end_time: "10:45".into() },
            TemplateBlock { task_name: "Practice Problems".into(), start_time: "10:45".into(), end_time: "12:30".into() },
            TemplateBlock { task_name: "Lunch Break".into(), start_time: "12:30".into(), end_time: "13:30".into() },
            TemplateBlock { task_name: "Mock Test".into(), start_time: "13:30".into(), end_time: "15:30".into() },
            TemplateBlock { task_name: "Weak Topics Review".into(), start_time: "15:45".into(), end_time: "17:00".into() },
        ],
    }
}

fn seed_deep_work() -> FocusTemplate {
    FocusTemplate {
        id: "deep-work".into(),
        name: "Deep Work".into(),
        description: "Maximum lock-down: editor + browser search only. For the hardest tasks of your day.".into(),
        icon: "Target".into(),
        color: "#22c55e".into(),
        apps: vec![
            "code".into(), "code.exe".into(), "notepad.exe".into(), "obsidian.exe".into(),
            "chrome".into(), "chrome.exe".into(), "msedge.exe".into(), "firefox".into(),
            "firefox.exe".into(), "brave".into(), "brave.exe".into(),
            "terminal".into(), "windowsterminal.exe".into(), "gnome-terminal-server".into(),
        ],
        websites: vec![
            "stackoverflow.com".into(), "github.com".into(), "google.com".into(),
            "duckduckgo.com".into(), "bing.com".into(), "chatgpt.com".into(),
            "claude.ai".into(), "gemini.google.com".into(),
        ],
        suggested_blocks: vec![
            TemplateBlock { task_name: "Deep Work Block 1".into(), start_time: "09:00".into(), end_time: "11:30".into() },
            TemplateBlock { task_name: "Recharge Break".into(), start_time: "11:30".into(), end_time: "12:00".into() },
            TemplateBlock { task_name: "Deep Work Block 2".into(), start_time: "12:00".into(), end_time: "14:30".into() },
        ],
    }
}

const SEEDS: fn() -> Vec<FocusTemplate> = || {
    vec![seed_aiml(), seed_webdev(), seed_exam_study(), seed_deep_work()]
};

pub fn templates_dir() -> Result<PathBuf, String> {
    let base = crate::db::app_data_dir()?;
    let dir = base.join("templates");
    std::fs::create_dir_all(&dir).map_err(|e| format!("create templates dir: {e}"))?;
    Ok(dir)
}

/// Write bundled seeds once; user-edited files are never overwritten.
pub fn ensure_seeded() -> Result<(), String> {
    let dir = templates_dir()?;
    for tpl in SEEDS() {
        let path = dir.join(format!("{}.json", tpl.id));
        if !path.exists() {
            let json = serde_json::to_string_pretty(&tpl)
                .map_err(|e| format!("serialize template {}: {e}", tpl.id))?;
            std::fs::write(&path, json)
                .map_err(|e| format!("write template {}: {e}", tpl.id))?;
        }
    }
    Ok(())
}

pub fn list_templates() -> Result<Vec<FocusTemplate>, String> {
    ensure_seeded()?;
    let dir = templates_dir()?;
    let mut out = Vec::new();
    let entries =
        std::fs::read_dir(&dir).map_err(|e| format!("read templates dir: {e}"))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("json") {
            continue;
        }
        if let Ok(text) = std::fs::read_to_string(&path) {
            if let Ok(tpl) = serde_json::from_str::<FocusTemplate>(&text) {
                out.push(tpl);
            }
        }
    }
    Ok(out)
}

pub fn get_template(id: &str) -> Result<FocusTemplate, String> {
    list_templates()?
        .into_iter()
        .find(|t| t.id == id)
        .ok_or_else(|| format!("template '{id}' not found"))
}
