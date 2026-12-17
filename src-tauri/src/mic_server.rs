use serde_json::json;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use tungstenite::handshake::server::{Request, Response};
use tungstenite::{accept_hdr, Message};

pub const SIGNALING_PORT: u16 = 5175;

type RoomMap = Arc<Mutex<HashMap<String, mpsc::Sender<Message>>>>;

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

fn parse_query_param(uri: &str, key: &str) -> Option<String> {
    let (_, query) = uri.split_once('?')?;
    for pair in query.split('&') {
        if let Some((k, v)) = pair.split_once('=') {
            if k == key && !v.is_empty() {
                return Some(v.to_string());
            }
        }
    }
    None
}

fn handle_ws_connection(stream: TcpStream, pc_receivers: RoomMap) {
    let _ = stream.set_nodelay(true);
    let mut room_id = "MRT1".to_string();
    let mut role = "phone".to_string();

    let Ok(mut ws) = accept_hdr(stream, |req: &Request, resp: Response| {
        let uri = req.uri().to_string();
        if let Some(r) = parse_query_param(&uri, "room") {
            room_id = r.to_uppercase();
        }
        if let Some(rl) = parse_query_param(&uri, "role") {
            role = rl.to_lowercase();
        }
        Ok(resp)
    }) else {
        return;
    };

    if role == "pc" {
        let (tx, rx) = mpsc::channel::<Message>();
        if let Ok(mut map) = pc_receivers.lock() {
            map.insert(room_id.clone(), tx);
        }

        // Pump incoming audio/status messages from phone straight to PC WebSocket
        let _ = ws.send(Message::Text(json!({ "type": "pc-listening", "room": room_id }).to_string()));
        while let Ok(msg) = rx.recv() {
            if ws.send(msg).is_err() {
                break;
            }
        }

        if let Ok(mut map) = pc_receivers.lock() {
            map.remove(&room_id);
        }
    } else {
        // Role: Phone wireless mic sender
        let notify_pc = |msg: Message| {
            if let Ok(map) = pc_receivers.lock() {
                if let Some(tx) = map.get(&room_id) {
                    let _ = tx.send(msg);
                }
            }
        };

        notify_pc(Message::Text(json!({ "type": "phone-connected", "room": room_id }).to_string()));
        let _ = ws.send(Message::Text(json!({ "type": "connected", "room": room_id }).to_string()));

        loop {
            match ws.read() {
                Ok(Message::Binary(bin)) => {
                    notify_pc(Message::Binary(bin));
                }
                Ok(Message::Text(txt)) => {
                    if txt == "ping" {
                        let _ = ws.send(Message::Text("pong".to_string()));
                    }
                }
                Ok(Message::Close(_)) | Err(_) => break,
                _ => {}
            }
        }

        notify_pc(Message::Text(json!({ "type": "phone-disconnected", "room": room_id }).to_string()));
    }
}

fn handle_connection(mut stream: TcpStream, pc_receivers: RoomMap) {
    let mut peek_buf = [0u8; 1024];
    let n = match stream.peek(&mut peek_buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let head = String::from_utf8_lossy(&peek_buf[..n]);
    let lower = head.to_lowercase();

    // WebSocket upgrade for /ws-mic
    if lower.contains("upgrade: websocket") {
        handle_ws_connection(stream, pc_receivers);
        return;
    }

    // Standard lightweight HTTP health/info endpoints
    let mut req_buf = [0u8; 4096];
    let rn = match stream.read(&mut req_buf) {
        Ok(rn) if rn > 0 => rn,
        _ => return,
    };
    let req_str = String::from_utf8_lossy(&req_buf[..rn]);
    let first_line = req_str.lines().next().unwrap_or("");
    let parts: Vec<&str> = first_line.split_whitespace().collect();
    if parts.len() < 2 {
        return;
    }
    let method = parts[0];
    let pathname = parts[1].split('?').next().unwrap_or(parts[1]);

    if method == "OPTIONS" {
        send_http(&mut stream, "204 No Content", "text/plain", "");
        return;
    }

    if pathname == "/api/phone-mic/ping" {
        send_http(
            &mut stream,
            "200 OK",
            "application/json; charset=utf-8",
            r#"{"ok":true,"app":"MRT LIVES STUDIO","protocol":"ws-pcm"}"#,
        );
        return;
    }

    if pathname == "/api/phone-mic/info" {
        let ip = detect_lan_ip();
        let payload = json!({
            "lanIp": ip,
            "signalingPort": SIGNALING_PORT,
            "wsUrl": format!("ws://{ip}:{SIGNALING_PORT}/ws-mic")
        });
        send_http(&mut stream, "200 OK", "application/json; charset=utf-8", &payload.to_string());
        return;
    }

    send_http(&mut stream, "404 Not Found", "text/plain", "Not Found");
}

/// Spawns the standalone Rust WebSocket PCM Audio Relay + Ping server on port 5175.
pub fn spawn_signaling_server() {
    let pc_receivers: RoomMap = Arc::new(Mutex::new(HashMap::new()));
    thread::spawn(move || {
        let Ok(listener) = TcpListener::bind(("0.0.0.0", SIGNALING_PORT)) else {
            return;
        };
        for stream in listener.incoming().flatten() {
            let map_clone = Arc::clone(&pc_receivers);
            thread::spawn(move || handle_connection(stream, map_clone));
        }
    });
}
