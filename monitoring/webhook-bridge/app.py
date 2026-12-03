import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from datetime import datetime, timezone

MAX_BODY_SIZE = 1_000_000


class AlertHandler(BaseHTTPRequestHandler):

    def log_message(self, format, *args):
        return

    def send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self.send_json(200, {"status": "ok"})
            return

        self.send_json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/alert":
            self.send_json(404, {"error": "not found"})
            return

        try:
            length = int(self.headers.get("Content-Length", "0"))

            if length <= 0 or length > MAX_BODY_SIZE:
                self.send_json(413, {"error": "invalid payload size"})
                return

            payload = json.loads(self.rfile.read(length))

            for alert in payload.get("alerts", []):
                labels = alert.get("labels", {})
                annotations = alert.get("annotations", {})

                event = {
                    "timestamp": datetime.now(timezone.utc).isoformat(),
                    "service": "kasir-monitoring",
                    "event": "prometheus_alert",
                    "alert_status": alert.get("status", "unknown"),
                    "alert_name": labels.get("alertname", "unknown"),
                    "severity": labels.get("severity", "unknown"),
                    "container": labels.get("container", "unknown"),
                    "component": labels.get("component", "unknown"),
                    "summary": annotations.get("summary", ""),
                    "description": annotations.get("description", ""),
                    "starts_at": alert.get("startsAt", ""),
                    "ends_at": alert.get("endsAt", "")
                }

                print(json.dumps(event, separators=(",", ":")), flush=True)

            self.send_json(200, {"status": "accepted"})

        except (ValueError, TypeError, json.JSONDecodeError):
            self.send_json(400, {"error": "invalid JSON payload"})
        except Exception:
            self.send_json(500, {"error": "internal error"})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 9876), AlertHandler)
    print("Kasir Alert Webhook listening on port 9876", flush=True)
    server.serve_forever()
