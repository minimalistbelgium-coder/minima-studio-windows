//! Outils du studio côté Windows : vitesse des disques et reconnexion des disques USB.
//! (Le débit internet se mesure directement dans la page, sans passer par ici.)

use serde::Serialize;
use tauri::Emitter;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

const NO_WINDOW: u32 = 0x0800_0000;

/// Lance un script PowerShell sans fenêtre et renvoie sa sortie.
fn powershell(script: &str) -> Result<String, String> {
    let mut cmd = std::process::Command::new("powershell");
    cmd.args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script]);
    #[cfg(windows)]
    cmd.creation_flags(NO_WINDOW);
    let out = cmd.output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { "PowerShell a échoué".into() } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).to_string())
}

/// Volumes avec une lettre de lecteur (C:, D:, E:…).
#[tauri::command]
pub fn disk_list() -> Result<serde_json::Value, String> {
    let out = powershell(
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; \
         @(Get-Volume | Where-Object { $_.DriveLetter -and $_.Size -gt 0 } | Sort-Object DriveLetter | ForEach-Object { \
           [pscustomobject]@{ letter=[string]$_.DriveLetter; label=[string]$_.FileSystemLabel; size=[int64]$_.Size; free=[int64]$_.SizeRemaining; kind=[string]$_.DriveType } \
         }) | ConvertTo-Json -Compress",
    )?;
    let t = out.trim();
    if t.is_empty() { return Ok(serde_json::json!([])); }
    let v: serde_json::Value = serde_json::from_str(t).map_err(|e| e.to_string())?;
    Ok(if v.is_array() { v } else { serde_json::json!([v]) })
}

#[derive(Clone, Serialize)]
struct BenchTick {
    phase: &'static str, // "write" | "read"
    pct: f64,
    mbps: f64,
}

#[derive(Serialize)]
pub struct BenchResult {
    write: f64,
    read: f64,
}

/// Écrit puis relit un fichier de test sur le lecteur choisi, sans cache Windows. Résultat en Mo/s.
#[tauri::command]
pub async fn disk_bench(app: tauri::AppHandle, letter: String, size_mb: u64) -> Result<BenchResult, String> {
    let l = letter.chars().next().filter(|c| c.is_ascii_alphabetic()).ok_or("Lecteur invalide")?;
    let size_mb = size_mb.clamp(256, 10_240);
    tauri::async_runtime::spawn_blocking(move || bench(&app, l, size_mb))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(windows)]
fn bench(app: &tauri::AppHandle, letter: char, size_mb: u64) -> Result<BenchResult, String> {
    use std::alloc::{alloc, dealloc, Layout};
    use std::fs::OpenOptions;
    use std::io::{Read, Write};
    use std::os::windows::fs::OpenOptionsExt;
    use std::time::Instant;

    const NO_BUFFERING: u32 = 0x2000_0000;
    const WRITE_THROUGH: u32 = 0x8000_0000;
    const CHUNK: usize = 8 * 1024 * 1024; // multiple de la taille des secteurs

    let path = format!("{}:\\.MinimaStudio-speedtest.tmp", letter.to_ascii_uppercase());
    let count = ((size_mb * 1024 * 1024) as usize / CHUNK).max(1);
    let layout = Layout::from_size_align(CHUNK, 4096).map_err(|e| e.to_string())?;
    let ptr = unsafe { alloc(layout) };
    if ptr.is_null() { return Err("Mémoire insuffisante".into()); }
    let buf = unsafe { std::slice::from_raw_parts_mut(ptr, CHUNK) };
    // Données non compressibles
    let mut x: u64 = 0x9E37_79B9_7F4A_7C15;
    for b in buf.iter_mut() { x ^= x << 13; x ^= x >> 7; x ^= x << 17; *b = x as u8; }

    let result = (|| -> Result<BenchResult, String> {
        let mut f = OpenOptions::new().write(true).create(true).truncate(true)
            .custom_flags(NO_BUFFERING | WRITE_THROUGH)
            .open(&path).map_err(|e| format!("Écriture impossible sur ce lecteur : {e}"))?;
        let t0 = Instant::now();
        for i in 0..count {
            f.write_all(buf).map_err(|e| format!("Écriture interrompue : {e}"))?;
            let dt = t0.elapsed().as_secs_f64();
            if dt > 0.0 {
                let _ = app.emit("disk-bench", BenchTick { phase: "write", pct: (i + 1) as f64 / count as f64, mbps: ((i + 1) * CHUNK) as f64 / dt / 1e6 });
            }
        }
        let _ = f.sync_all();
        drop(f);
        let write = (count * CHUNK) as f64 / t0.elapsed().as_secs_f64() / 1e6;

        let mut f = OpenOptions::new().read(true).custom_flags(NO_BUFFERING)
            .open(&path).map_err(|e| format!("Lecture impossible : {e}"))?;
        let t0 = Instant::now();
        let mut total = 0usize;
        for i in 0..count {
            let mut done = 0;
            while done < CHUNK {
                let n = f.read(&mut buf[done..]).map_err(|e| format!("Lecture interrompue : {e}"))?;
                if n == 0 { break; }
                done += n;
            }
            total += done;
            let dt = t0.elapsed().as_secs_f64();
            if dt > 0.0 {
                let _ = app.emit("disk-bench", BenchTick { phase: "read", pct: (i + 1) as f64 / count as f64, mbps: total as f64 / dt / 1e6 });
            }
        }
        let read = total as f64 / t0.elapsed().as_secs_f64() / 1e6;
        Ok(BenchResult { write, read })
    })();

    let _ = std::fs::remove_file(&path);
    unsafe { dealloc(ptr, layout) };
    result
}

#[cfg(not(windows))]
fn bench(_app: &tauri::AppHandle, _letter: char, _size_mb: u64) -> Result<BenchResult, String> {
    Err("Réservé à Windows".into())
}

/// Disques branchés en USB (numéro de disque, nom, taille, lettres).
#[tauri::command]
pub fn usb_list() -> Result<serde_json::Value, String> {
    let out = powershell(
        "[Console]::OutputEncoding=[Text.Encoding]::UTF8; \
         @(Get-Disk | Where-Object { $_.BusType -eq 'USB' } | Sort-Object Number | ForEach-Object { \
           $n=$_.Number; \
           [pscustomobject]@{ number=[int]$n; name=[string]$_.FriendlyName; size=[int64]$_.Size; status=[string]$_.OperationalStatus; \
             letters=((Get-Partition -DiskNumber $n -ErrorAction SilentlyContinue | Where-Object DriveLetter | ForEach-Object { [string]$_.DriveLetter }) -join ', ') } \
         }) | ConvertTo-Json -Compress",
    )?;
    let t = out.trim();
    if t.is_empty() { return Ok(serde_json::json!([])); }
    let v: serde_json::Value = serde_json::from_str(t).map_err(|e| e.to_string())?;
    Ok(if v.is_array() { v } else { serde_json::json!([v]) })
}

/// Redémarre les disques USB choisis (comme un débranchement) puis relance la détection du matériel.
/// Windows demande l'autorisation administrateur : c'est obligatoire pour toucher aux périphériques.
#[tauri::command]
pub async fn usb_reconnect(numbers: Vec<u32>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || usb_reconnect_blocking(numbers))
        .await
        .map_err(|e| e.to_string())?
}

fn usb_reconnect_blocking(numbers: Vec<u32>) -> Result<String, String> {
    let dir = std::env::temp_dir();
    let tag = std::process::id();
    let script = dir.join(format!("minima-usb-{tag}.ps1"));
    let log = dir.join(format!("minima-usb-{tag}.log"));
    let _ = std::fs::remove_file(&log);
    let list = numbers.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(",");
    let log_ps = log.to_string_lossy().replace('\'', "''");
    let body = format!(
        "$ErrorActionPreference='Continue'\r\n\
         $log='{log_ps}'\r\n\
         function W($m) {{ Add-Content -LiteralPath $log -Value $m -Encoding UTF8 }}\r\n\
         foreach ($n in @({list})) {{\r\n\
           $d = Get-CimInstance Win32_DiskDrive -Filter \"Index=$n\"\r\n\
           if (-not $d) {{ W \"Disque $n introuvable.\"; continue }}\r\n\
           W \"Reconnexion de $($d.Model)…\"\r\n\
           $r = pnputil /restart-device \"$($d.PNPDeviceID)\" 2>&1\r\n\
           if ($LASTEXITCODE -ne 0) {{\r\n\
             try {{ Set-Disk -Number $n -IsOffline $true -ErrorAction Stop; Start-Sleep -Seconds 2; Set-Disk -Number $n -IsOffline $false -ErrorAction Stop; W \"$($d.Model) : remis en ligne.\" }}\r\n\
             catch {{ W \"$($d.Model) : échec ($($_.Exception.Message)).\" }}\r\n\
           }} else {{ W \"$($d.Model) : redémarré.\" }}\r\n\
         }}\r\n\
         pnputil /scan-devices | Out-Null\r\n\
         W 'Détection du matériel relancée.'\r\n"
    );
    std::fs::write(&script, format!("\u{feff}{body}")).map_err(|e| e.to_string())?;
    let script_ps = script.to_string_lossy().replace('\'', "''");
    let launch = format!(
        "try {{ Start-Process powershell -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-File','\"{script_ps}\"' -ErrorAction Stop; 'ok' }} catch {{ 'refus' }}"
    );
    let res = powershell(&launch);
    let _ = std::fs::remove_file(&script);
    let text = std::fs::read_to_string(&log).unwrap_or_default().trim_start_matches('\u{feff}').trim().to_string();
    let _ = std::fs::remove_file(&log);
    match res {
        Ok(s) if s.trim() == "refus" => Err("Autorisation refusée : Windows demande l'accord administrateur pour reconnecter les disques.".into()),
        Ok(_) => Ok(if text.is_empty() { "Détection du matériel relancée.".into() } else { text }),
        Err(e) => Err(e),
    }
}
