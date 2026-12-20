use serde::Serialize;
use std::io::Write;
use std::process::Command;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PrintResult {
    ok: bool,
    exit_code: Option<i32>,
    output: String,
}

/// Writes the PDF to a temporary file and runs the user's raw print command,
/// with `$FILE` replaced by the path of that file. The command is executed
/// through `sh -c`, so quoting is up to the user (quote `"$FILE"` if needed).
#[tauri::command]
fn print_pdf(bytes: Vec<u8>, command: String) -> Result<PrintResult, String> {
    if !command.contains("$FILE") {
        return Err("The print command must contain the $FILE placeholder.".to_string());
    }

    let mut tmp = tempfile::Builder::new()
        .suffix(".pdf")
        .tempfile()
        .map_err(|e| format!("Failed to create temp file: {e}"))?;
    tmp.write_all(&bytes)
        .map_err(|e| format!("Failed to write PDF: {e}"))?;
    tmp.flush()
        .map_err(|e| format!("Failed to write PDF: {e}"))?;

    // The temp file path only contains safe characters, so a plain
    // substitution into the command string is fine.
    let full_command = command.replace("$FILE", &tmp.path().to_string_lossy());

    let output = Command::new("sh")
        .arg("-c")
        .arg(&full_command)
        .output()
        .map_err(|e| format!("Failed to run print command: {e}"))?;

    // `lp` copies the file into the CUPS spool before returning, so the temp
    // file can be removed as soon as the command has finished.
    drop(tmp);

    let mut text = String::new();
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    if !stdout.trim().is_empty() {
        text.push_str(stdout.trim());
    }
    if !stderr.trim().is_empty() {
        if !text.is_empty() {
            text.push('\n');
        }
        text.push_str(stderr.trim());
    }

    Ok(PrintResult {
        ok: output.status.success(),
        exit_code: output.status.code(),
        output: text,
    })
}

/// Lists the configured CUPS printers by parsing `lpstat -v` output
/// (lines of the form `device for <name>: <uri>`).
#[tauri::command]
fn detect_printers() -> Result<Vec<String>, String> {
    let output = Command::new("lpstat")
        .arg("-v")
        .output()
        .map_err(|e| format!("Failed to run lpstat: {e}"))?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        return Err(if stderr.trim().is_empty() {
            "lpstat returned an error".to_string()
        } else {
            stderr.trim().to_string()
        });
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut printers: Vec<String> = stdout
        .lines()
        .filter_map(|line| line.strip_prefix("device for "))
        .filter_map(|rest| rest.split(':').next())
        .map(|name| name.trim().to_string())
        .filter(|name| !name.is_empty())
        .collect();
    printers.sort();
    printers.dedup();
    Ok(printers)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_store::Builder::new().build())
        .invoke_handler(tauri::generate_handler![print_pdf, detect_printers])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
