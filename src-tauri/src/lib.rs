pub mod dsp;
pub mod mic_server;
pub mod updater;
pub mod youtube;

use serde::Serialize;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeRuntimeInfo {
    pub platform: &'static str,
    pub arch: &'static str,
    pub engine: &'static str,
    pub app_name: &'static str,
    pub lan_ip: String,
    pub signaling_port: u16,
}

#[tauri::command]
fn get_native_runtime_info() -> NativeRuntimeInfo {
    NativeRuntimeInfo {
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        engine: "MRT Rust Core v1.0",
        app_name: "MRT LIVES STUDIO",
        lan_ip: mic_server::detect_lan_ip(),
        signaling_port: mic_server::SIGNALING_PORT,
    }
}

#[tauri::command]
async fn search_youtube_karaoke(query: String) -> Result<Vec<youtube::YouTubeSearchResult>, String> {
    youtube::search_karaoke(&query).await
}

#[tauri::command]
async fn fetch_github_latest_release(repo: String) -> Result<String, String> {
    updater::fetch_latest_release_json(&repo).await
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(not(mobile))]
    mic_server::spawn_signaling_server();

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_native_runtime_info,
            search_youtube_karaoke,
            fetch_github_latest_release
        ])
        .run(tauri::generate_context!())
        .expect("error while running MRT LIVES STUDIO");
}
