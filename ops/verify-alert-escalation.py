"""Run the KasirBackendDown rule and webhook route on an isolated Docker network."""

import json
import subprocess
import tempfile
import time
import uuid
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
ALERT = "KasirBackendDown"


def docker(*args, check=True):
    return subprocess.run(["docker", *args], capture_output=True, text=True, check=check)


def wait_for(check, description, timeout):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if check():
            return time.monotonic()
        time.sleep(1)
    raise RuntimeError(f"Timed out waiting for {description}")


def verify():
    prefix = "kasir-alert-drill-" + uuid.uuid4().hex[:8]
    fixture, prometheus, alertmanager, webhook = (
        prefix + "-" + role for role in ("fixture", "prometheus", "alertmanager", "webhook")
    )

    def start(name, alias, image, options=(), args=()):
        docker(
            "run", "-d", "--name", name, "--network", prefix, "--network-alias", alias,
            *options, image, *args,
        )

    def api(path):
        response = docker("exec", prometheus, "wget", "-qO-", f"http://127.0.0.1:9090{path}", check=False)
        return json.loads(response.stdout).get("data", {}) if response.returncode == 0 else {}

    def alert_state(state):
        return any(
            alert["labels"].get("alertname") == ALERT and alert["state"] == state
            for alert in api("/api/v1/alerts").get("alerts", [])
        )

    def delivered():
        for line in docker("logs", webhook).stdout.splitlines():
            if line.startswith("{"):
                event = json.loads(line)
                if event.get("alert_name") == ALERT and event.get("alert_status") == "firing":
                    return True
        return False

    with tempfile.TemporaryDirectory(prefix=prefix) as directory:
        scratch = Path(directory)
        server = scratch / "probe.py"
        server.write_text(
            "from http.server import BaseHTTPRequestHandler, HTTPServer\n"
            "from pathlib import Path\n"
            "class Probe(BaseHTTPRequestHandler):\n"
            "    def do_GET(self):\n"
            "        state = 0 if Path('/tmp/probe-failed').exists() else 1\n"
            "        self.send_response(200)\n"
            "        self.send_header('Content-Type', 'text/plain; version=0.0.4')\n"
            "        self.end_headers()\n"
            "        self.wfile.write(f'probe_success {state}\\n'.encode())\n"
            "HTTPServer(('0.0.0.0', 8000), Probe).serve_forever()\n",
            encoding="utf-8",
        )
        config = scratch / "prometheus.yml"
        config.write_text(
            "global:\n  scrape_interval: 2s\n  evaluation_interval: 2s\n"
            "rule_files: [/etc/prometheus/kasir-alerts.yml]\n"
            "alerting:\n  alertmanagers:\n    - static_configs:\n"
            "        - targets: ['alertmanager:9093']\n"
            "scrape_configs:\n"
            "  - job_name: blackbox-backend\n    static_configs:\n        - targets: ['fixture:8000']\n"
            "  - job_name: blackbox-exporter\n    static_configs:\n        - targets: ['fixture:8000']\n",
            encoding="utf-8",
        )
        rules = ROOT / "monitoring/prometheus/rules/kasir-alerts.yml"
        routing = ROOT / "monitoring/alertmanager/alertmanager.yml"
        bridge = "kasir-monitoring-alert-webhook:local"
        docker("network", "create", "--internal", prefix)
        try:
            start(fixture, "fixture", bridge, ("-v", f"{server}:/probe.py:ro"), ("python3", "/probe.py"))
            start(webhook, "alert-webhook", bridge)
            start(
                alertmanager, "alertmanager", "kasir-alertmanager:full-scan-candidate",
                ("-v", f"{routing}:/etc/alertmanager/alertmanager.yml:ro"),
                ("--config.file=/etc/alertmanager/alertmanager.yml", "--cluster.listen-address="),
            )
            start(
                prometheus, "prometheus", "kasir-prometheus:full-scan-candidate",
                ("-v", f"{config}:/etc/prometheus/prometheus.yml:ro",
                 "-v", f"{rules}:/etc/prometheus/kasir-alerts.yml:ro"),
            )
            wait_for(
                lambda: any(t["labels"]["job"] == "blackbox-backend" and t["health"] == "up"
                            for t in api("/api/v1/targets").get("activeTargets", [])),
                "healthy probe scrape", 35,
            )
            failed_at = time.monotonic()
            docker("exec", fixture, "touch", "/tmp/probe-failed")
            pending = wait_for(lambda: alert_state("pending"), "pending alert", 20)
            firing = wait_for(lambda: alert_state("firing"), "firing alert", 85)
            received = wait_for(delivered, "webhook delivery", 35)
            print(json.dumps({
                "alert": ALERT, "pending_seconds": round(pending - failed_at, 1),
                "firing_seconds": round(firing - failed_at, 1),
                "webhook_seconds": round(received - failed_at, 1),
            }))
        finally:
            docker("rm", "-f", prometheus, alertmanager, webhook, fixture, check=False)
            docker("network", "rm", prefix)


if __name__ == "__main__":
    verify()
