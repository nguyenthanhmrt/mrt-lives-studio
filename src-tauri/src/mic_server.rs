use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::{Arc, Mutex};
use std::thread;

pub const SIGNALING_PORT: u16 = 5175;

#[derive(Default, Clone)]
struct SignalingRoom {
    offer: Option<Value>,
    answer: Option<Value>,
    phone_candidates: Vec<Value>,
    pc_candidates: Vec<Value>,
}

/// Detects the machine's active LAN IPv4 address using a non-sending UDP connect trick.
pub fn detect_lan_ip() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".to_string()
}

fn send_http(stream: &mut TcpStream, status: &str, content_type: &str, body: &str) {
    let resp = format!(
        "HTTP/1.1 {status}\r\n\
         Content-Type: {content_type}\r\n\
         Content-Length: {}\r\n\
         Access-Control-Allow-Origin: *\r\n\
         Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n\
         Access-Control-Allow-Headers: Content-Type\r\n\
         Connection: close\r\n\r\n\
         {body}",
        body.len()
    );
    let _ = stream.write_all(resp.as_bytes());
    let _ = stream.flush();
}

fn parse_query_room(path_and_query: &str) -> String {
    if let Some((_, query)) = path_and_query.split_once('?') {
        for pair in query.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k == "room" && !v.is_empty() {
                    return v.to_uppercase();
                }
            }
        }
    }
    "MRT1".to_string()
}

fn handle_client(mut stream: TcpStream, rooms: Arc<Mutex<HashMap<String, SignalingRoom>>>) {
    let mut buf = vec![0u8; 65536];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req_str = String::from_utf8_lossy(&buf[..n]);
    let mut lines = req_str.lines();
    let Some(first_line) = lines.next() else {
        return;
    };
    let parts: Vec<&str> = first_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let full_path = parts[1];
    let pathname = full_path.split('?').next().unwrap_or(full_path);

    if method == "OPTIONS" {
        send_http(&mut stream, "204 No Content", "text/plain", "");
        return;
    }

    let body_str = req_str
        .split_once("\r\n\r\n")
        .map(|(_, b)| b.trim())
        .unwrap_or("");
    let body_json: Value = serde_json::from_str(body_str).unwrap_or(Value::Null);
    let room_id = parse_query_room(full_path);

    match (method, pathname) {
        ("GET", "/api/phone-mic/info") => {
            let ip = detect_lan_ip();
            let payload = json!({
                "lanIp": ip,
                "signalingPort": SIGNALING_PORT,
                "baseUrl": format!("http://{ip}:{SIGNALING_PORT}")
            });
            send_http(&mut stream, "200 OK", "application/json; charset=utf-8", &payload.to_string());
        }
        ("POST", "/api/phone-mic/reset") => {
            if let Ok(mut map) = rooms.lock() {
                map.insert(room_id, SignalingRoom::default());
            }
            send_http(&mut stream, "200 OK", "application/json", r#"{"ok":true}"#);
        }
        ("POST", "/api/phone-mic/offer") => {
            if let Ok(mut map) = rooms.lock() {
                let r = map.entry(room_id).or_default();
                r.offer = body_json.get("offer").cloned();
                r.answer = None;
                r.phone_candidates.clear();
                r.pc_candidates.clear();
            }
            send_http(&mut stream, "200 OK", "application/json", r#"{"ok":true}"#);
        }
        ("GET", "/api/phone-mic/pc-poll") => {
            let payload = if let Ok(mut map) = rooms.lock() {
                let r = map.entry(room_id).or_default();
                let cands: Vec<Value> = r.phone_candidates.drain(..).collect();
                json!({ "offer": r.offer, "candidates": cands })
            } else {
                json!({ "offer": null, "candidates": [] })
            };
            send_http(&mut stream, "200 OK", "application/json", &payload.to_string());
        }
        ("POST", "/api/phone-mic/answer") => {
            if let Ok(mut map) = rooms.lock() {
                let r = map.entry(room_id).or_default();
                r.answer = body_json.get("answer").cloned();
            }
            send_http(&mut stream, "200 OK", "application/json", r#"{"ok":true}"#);
        }
        ("GET", "/api/phone-mic/phone-poll") => {
            let payload = if let Ok(mut map) = rooms.lock() {
                let r = map.entry(room_id).or_default();
                let cands: Vec<Value> = r.pc_candidates.drain(..).collect();
                json!({ "answer": r.answer, "candidates": cands })
            } else {
                json!({ "answer": null, "candidates": [] })
            };
            send_http(&mut stream, "200 OK", "application/json", &payload.to_string());
        }
        ("POST", "/api/phone-mic/ice") => {
            if let Ok(mut map) = rooms.lock() {
                let r = map.entry(room_id).or_default();
                let role = body_json.get("role").and_then(|v| v.as_str()).unwrap_or("");
                if let Some(cand) = body_json.get("candidate").cloned() {
                    if role == "phone" {
                        r.phone_candidates.push(cand);
                    } else if role == "pc" {
                        r.pc_candidates.push(cand);
                    }
                }
            }
            send_http(&mut stream, "200 OK", "application/json", r#"{"ok":true}"#);
        }
        _ => {
            send_http(&mut stream, "404 Not Found", "text/plain", "Not Found");
        }
    }
}

/// Spawns a lightweight background LAN HTTP signaling server (port 5175)
/// so the standalone Windows .exe can receive wireless mic audio directly from the Android .apk.
pub fn spawn_signaling_server() {
    let rooms = Arc::new(Mutex::new(HashMap::<String, SignalingRoom>::new()));
    thread::spawn(move || {
        let Ok(listener) = TcpListener::bind(("0.0.0.0", SIGNALING_PORT)) else {
            return;
        };
        for stream in listener.incoming().flatten() {
            let rooms_clone = Arc::clone(&rooms);
            thread::spawn(move || handle_client(stream, rooms_clone));
        }
    });
}
