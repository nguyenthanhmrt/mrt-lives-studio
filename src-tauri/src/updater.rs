pub async fn fetch_latest_release_json(repo: &str) -> Result<String, String> {
    let clean = repo.trim().trim_matches('/');
    if !clean.contains('/') || clean.contains(' ') {
        return Err("Định dạng GitHub Repo không hợp lệ (cần owner/repo).".to_string());
    }
    let url = format!("https://api.github.com/repos/{clean}/releases/latest");
    let client = reqwest::Client::builder()
        .user_agent("MRT-LIVES-STUDIO-Updater/1.0")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Lỗi kết nối GitHub: {e}"))?;

    if resp.status().as_u16() == 404 {
        return Err(format!(
            "Chưa có bản Release nào trên github.com/{clean}. Hãy đẩy tag (vd: git tag v1.0.0 && git push --tags)."
        ));
    }
    if !resp.status().is_success() {
        return Err(format!("GitHub API lỗi HTTP {}.", resp.status().as_u16()));
    }
    resp.text().await.map_err(|e| e.to_string())
}
