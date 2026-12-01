"""Verify a local Wazuh Compose installation using disposable staging resources."""

import argparse
import json
import os
import shlex
import shutil
import subprocess
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path


IMAGES = {
    "wazuh.manager": "kasir-wazuh-manager:runtime-candidate",
    "wazuh.indexer": "kasir-wazuh-indexer:java-high-candidate",
    "wazuh.dashboard": "kasir-wazuh-dashboard:zero-high-candidate",
}
SURICATA_LOG = "/var/log/suricata"


def capture(args, **kwargs):
    return subprocess.run(args, capture_output=True, text=True, **kwargs)


def wait_for(description, check, timeout=120):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if check():
            print(description, flush=True)
            return
        time.sleep(3)
    raise RuntimeError(f"Timed out: {description}")


def verify(images, audit_event=None, require_archives=False):
    original = capture(["docker", "compose", "config", "--format", "json"], check=True)
    config = json.loads(original.stdout)
    if set(config["services"]) != set(images):
        raise RuntimeError("Run this command from the Wazuh single-node Compose directory")

    project = "kasir-wazuh-check-" + uuid.uuid4().hex[:8]
    with tempfile.TemporaryDirectory(prefix=project + "-") as directory:
        root = Path(directory)
        config = {"services": config["services"], "networks": {"default": {"internal": True}}}
        volumes = {}
        image_ids = {}
        suricata_volume = None
        for name, service in config["services"].items():
            image = images[name]
            image_ids[name] = capture(
                ["docker", "image", "inspect", "--format", "{{.Id}}", image], check=True
            ).stdout.strip()
            for setting in ("ports", "container_name", "network_mode"):
                service.pop(setting, None)
            service.update(
                image=image, pull_policy="never", networks={"default": {}}, restart="no"
            )
            if name == "wazuh.indexer":
                service["environment"]["OPENSEARCH_JAVA_OPTS"] = "-Xms512m -Xmx512m"
            for index, mount in enumerate(service.get("volumes", [])):
                if mount["type"] == "volume":
                    volumes[mount["source"]] = {}
                    if mount["target"] == SURICATA_LOG:
                        suricata_volume = mount["source"]
                    continue
                if mount["type"] != "bind" or not Path(mount["source"]).is_file():
                    raise RuntimeError(f"Unsupported staging mount for {name}: {mount['target']}")
                copy = root / f"{name}-{index}"
                source = Path(mount["source"])
                shutil.copy2(source, copy)
                source_stat = source.stat()
                os.chown(copy, source_stat.st_uid, source_stat.st_gid)
                mount["source"] = str(copy)
        config["volumes"] = volumes
        if suricata_volume is None:
            raise RuntimeError("Suricata log volume is missing")
        if audit_event is not None:
            manager_mounts = config["services"]["wazuh.manager"]["volumes"]
            manager_conf = Path(next(
                mount["source"] for mount in manager_mounts
                if mount["target"] == "/wazuh-config-mount/etc/ossec.conf"
            ))
            content, end, tail = manager_conf.read_text(encoding="utf-8").rpartition("</ossec_config>")
            if not end:
                raise RuntimeError("Manager configuration is missing ossec_config")
            manager_conf.write_text(
                content + "<localfile><log_format>json</log_format>"
                "<location>/var/log/suricata/kasir-audit.json</location></localfile>\n" + end + tail,
                encoding="utf-8",
            )
            rules = root / "kasir-audit-test.xml"
            rules.write_text(
                '<group name="kasir,audit,"><rule id="100391" level="5">'
                '<decoded_as>json</decoded_as><field name="integration">^kasir_audit$</field>'
                '<description>Audit Kasir staging</description></rule></group>\n',
                encoding="utf-8",
            )
            os.chmod(rules, 0o644)
            manager_mounts.append({
                "type": "bind", "source": str(rules),
                "target": "/var/ossec/etc/rules/kasir-audit-test.xml", "read_only": True,
            })
        compose_file = root / "compose.json"
        compose_file.write_text(json.dumps(config), encoding="utf-8")
        os.chmod(compose_file, 0o600)
        compose = ["docker", "compose", "-p", project, "-f", str(compose_file)]

        def manager_run(script):
            return capture(compose + ["exec", "-T", "wazuh.manager", "sh", "-ec", script])

        def indexer_read(path):
            return manager_run(
                'curl -fsS --max-time 4 --cacert "$SSL_CERTIFICATE_AUTHORITIES" '
                f'-u "$INDEXER_USERNAME:$INDEXER_PASSWORD" "https://wazuh.indexer:9200{path}"'
            )

        try:
            setup = capture(
                ["docker", "volume", "create", "--label", f"com.docker.compose.project={project}",
                 "--label", f"com.docker.compose.volume={suricata_volume}",
                 f"{project}_{suricata_volume}"], check=True
            )
            volume = setup.stdout.strip()
            base = ["docker", "run", "--rm", "--network", "none", "--user", "0",
                    "-v", f"{volume}:/staging-log", "--entrypoint", "/bin/sh"]
            capture(base + [images["wazuh.manager"], "-ec",
                            "touch /staging-log/eve.json /staging-log/kasir-audit.json"], check=True)
            started = capture(compose + ["up", "-d", "--pull", "never"])
            if started.returncode:
                raise RuntimeError("Docker Compose could not start staging")

            for name, expected in image_ids.items():
                container = capture(compose + ["ps", "-q", name], check=True).stdout.strip()
                actual = capture(
                    ["docker", "inspect", "--format", "{{.Image}}", container], check=True
                ).stdout.strip()
                if actual != expected:
                    raise RuntimeError(f"Unexpected image for {name}")
                print(f"{name}: {actual}", flush=True)

            wait_for("Indexer accepted an authenticated TLS request",
                     lambda: indexer_read("/_cluster/health").returncode == 0)
            wait_for("Manager analysisd is running",
                     lambda: "wazuh-analysisd is running" in
                     manager_run("/var/ossec/bin/wazuh-control status").stdout)
            wait_for("Dashboard status and Wazuh app responded over authenticated TLS",
                     lambda: manager_run(
                         'curl -fsSL --max-time 8 --cacert "$SSL_CERTIFICATE_AUTHORITIES" '
                         '-u "$INDEXER_USERNAME:$INDEXER_PASSWORD" '
                         'https://wazuh.dashboard:5601/api/status '
                         'https://wazuh.dashboard:5601/app/wazuh'
                     ).returncode == 0)

            marker = "Kasir staging IDS verification " + project
            event = {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "event_type": "alert",
                "src_ip": "192.0.2.10",
                "dest_ip": "198.51.100.20",
                "proto": "TCP",
                "alert": {"action": "allowed", "signature_id": 9900100,
                          "signature": marker, "category": "Synthetic verification", "severity": 3},
            }
            def send_ids_event(payload):
                capture(
                    base[:2] + ["-i"] + base[2:] + [images["wazuh.manager"], "-ec",
                                                   "cat >> /staging-log/eve.json"],
                    input=json.dumps(payload) + "\n", check=True,
                )

            send_ids_event(event)
            wait_for("Synthetic Suricata event indexed through the Manager log shipper",
                     lambda: marker in indexer_read(
                         "/wazuh-alerts-*/_search?size=25&sort=timestamp:desc"
                     ).stdout)
            if require_archives:
                wait_for("Synthetic Suricata event indexed in the Wazuh archives",
                         lambda: marker in indexer_read(
                             "/wazuh-archives-*/_search?size=25&sort=timestamp:desc"
                         ).stdout)
                capture(compose + ["stop", "--timeout", "10", "wazuh.indexer"], check=True)
                recovery_marker = "Kasir staging retry " + project
                event["alert"]["signature"] = recovery_marker
                event["timestamp"] = datetime.now(timezone.utc).isoformat()
                send_ids_event(event)
                wait_for("Manager stored a new alert while the Indexer was offline",
                         lambda: manager_run(
                             f"grep -Fq -- {shlex.quote(recovery_marker)} /var/ossec/logs/alerts/alerts.json"
                         ).returncode == 0)
                capture(compose + ["start", "wazuh.indexer"], check=True)
                for index in ("alerts", "archives"):
                    wait_for(f"Wazuh {index} recovered after the Indexer restarted",
                             lambda: recovery_marker in indexer_read(
                                 f"/wazuh-{index}-*/_search?size=25&sort=timestamp:desc"
                             ).stdout)
            if audit_event is not None:
                audit_marker = project + "-postgres-audit"
                audit_event = dict(audit_event, staging_marker=audit_marker, integration="kasir_audit")
                sent = time.monotonic()
                capture(
                    base[:2] + ["-i"] + base[2:] + [images["wazuh.manager"], "-ec",
                                                   "cat >> /staging-log/kasir-audit.json"],
                    input=json.dumps(audit_event) + "\n", check=True,
                )
                wait_for("PostgreSQL Kasir audit event indexed through Wazuh",
                         lambda: audit_marker in indexer_read(
                             "/wazuh-alerts-*/_search?size=25&sort=timestamp:desc"
                         ).stdout)
                print(f"Audit indexing observed after {time.monotonic() - sent:.1f} seconds", flush=True)
        except Exception:
            print(capture(compose + ["ps", "--all"]).stdout, flush=True)
            raise
        finally:
            stopped = capture(compose + ["down", "--volumes", "--remove-orphans"])
            if stopped.returncode:
                raise RuntimeError(f"Could not remove temporary Compose project {project}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image-tag", help="Use the same local candidate tag for all three Wazuh images.")
    parser.add_argument("--audit-event", type=Path, help="Projected audit JSON from the Kasir staging test.")
    parser.add_argument("--require-archives", action="store_true",
                        help="Verify archived events and delivery after an Indexer restart.")
    args = parser.parse_args()
    images = IMAGES
    if args.image_tag:
        images = {service: f"kasir-wazuh-{service.split('.')[1]}:{args.image_tag}" for service in IMAGES}
    audit_event = None
    if args.audit_event:
        audit_event = json.loads(args.audit_event.read_text(encoding="utf-8"))
        if (audit_event.get("action") != "ACCESS_DENIED" or audit_event.get("result") != "DENIED"
                or not str(audit_event.get("audit_id", "")).isdigit()):
            parser.error("Expected a PostgreSQL ACCESS_DENIED audit row")
        audit_event = {key: audit_event[key] for key in ("audit_id", "action", "object_type", "result")}
    verify(images, audit_event, args.require_archives)
