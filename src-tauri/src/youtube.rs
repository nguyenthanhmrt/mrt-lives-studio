use serde::Serialize;
use serde_json::Value;
use std::collections::HashSet;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YouTubeSearchResult {
    pub video_id: String,
    pub title: String,
    pub channel: String,
    pub duration: String,
    pub thumbnail: String,
}

fn collect_videos(node: &Value, out: &mut Vec<YouTubeSearchResult>, seen: &mut HashSet<String>) {
    if out.len() >= 12 {
        return;
    }
    match node {
        Value::Array(arr) => {
            for item in arr {
                collect_videos(item, out, seen);
            }
        }
        Value::Object(map) => {
            if let Some(Value::Object(vr)) = map.get("videoRenderer") {
                if let Some(video_id) = vr.get("videoId").and_then(|v| v.as_str()) {
                    if !video_id.is_empty() && seen.insert(video_id.to_string()) {
                        let title = vr
                            .get("title")
                            .and_then(|t| {
                                t.get("runs")
                                    .and_then(|r| r.as_array())
                                    .map(|runs| {
                                        runs.iter()
                                            .filter_map(|x| x.get("text").and_then(|s| s.as_str()))
                                            .collect::<String>()
                                    })
                                    .or_else(|| {
                                        t.get("simpleText")
                                            .and_then(|s| s.as_str())
                                            .map(|s| s.to_string())
                                    })
                            })
                            .unwrap_or_else(|| video_id.to_string());

                        let channel = vr
                            .get("ownerText")
                            .and_then(|o| o.get("runs"))
                            .and_then(|r| r.as_array())
                            .and_then(|arr| arr.first())
                            .and_then(|x| x.get("text"))
                            .and_then(|s| s.as_str())
                            .unwrap_or("YouTube")
                            .to_string();

                        let duration = vr
                            .get("lengthText")
                            .and_then(|l| l.get("simpleText"))
                            .and_then(|s| s.as_str())
                            .unwrap_or("LIVE")
                            .to_string();

                        let thumbnail = vr
                            .get("thumbnail")
                            .and_then(|t| t.get("thumbnails"))
                            .and_then(|arr| arr.as_array())
                            .and_then(|arr| arr.first())
                            .and_then(|x| x.get("url"))
                            .and_then(|s| s.as_str())
                            .map(|s| s.to_string())
                            .unwrap_or_else(|| {
                                format!("https://i.ytimg.com/vi/{video_id}/mqdefault.jpg")
                            });

                        out.push(YouTubeSearchResult {
                            video_id: video_id.to_string(),
                            title,
                            channel,
                            duration,
                            thumbnail,
                        });
                    }
                }
                return;
            }
            for val in map.values() {
                collect_videos(val, out, seen);
            }
        }
        _ => {}
    }
}

pub async fn search_karaoke(raw_query: &str) -> Result<Vec<YouTubeSearchResult>, String> {
    let trimmed = raw_query.trim();
    if trimmed.is_empty() {
        return Ok(vec![]);
    }
    let query = if trimmed.to_lowercase().contains("karaoke") {
        trimmed.to_string()
    } else {
        format!("{trimmed} karaoke")
    };

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get("https://www.youtube.com/results")
        .query(&[("search_query", query.as_str()), ("hl", "vi"), ("gl", "VN")])
        .header("Accept-Language", "vi-VN,vi;q=0.9,en;q=0.8")
        .send()
        .await
        .map_err(|e| format!("Lỗi mạng: {e}"))?;

    let html = resp.text().await.map_err(|e| e.to_string())?;
    let marker = "var ytInitialData = ";
    let Some(start) = html.find(marker) else {
        return Ok(vec![]);
    };
    let after = &html[start + marker.len()..];
    let Some(end) = after.find(";</script>") else {
        return Ok(vec![]);
    };
    let json_str = &after[..end];
    let parsed: Value = serde_json::from_str(json_str).map_err(|e| e.to_string())?;

    let mut results = Vec::new();
    let mut seen = HashSet::new();
    collect_videos(&parsed, &mut results, &mut seen);
    Ok(results)
}
