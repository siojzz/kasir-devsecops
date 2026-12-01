"""Verify a local Wazuh Compose installation using disposable staging resources."""

import argparse
import json
import os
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


def verify(images):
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
            capture(base + [images["wazuh.manager"], "-ec", "touch /staging-log/eve.json"], check=True)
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
            capture(
                base[:2] + ["-i"] + base[2:] + [images["wazuh.manager"], "-ec",
                                               "cat >> /staging-log/eve.json"],
                input=json.dumps(event) + "\n", check=True
            )
            wait_for("Synthetic Suricata event indexed through Manager and Filebeat",
                     lambda: marker in indexer_read(
                         "/wazuh-alerts-*/_search?size=25&sort=timestamp:desc"
                     ).stdout)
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
    args = parser.parse_args()
    images = IMAGES
    if args.image_tag:
        images = {service: f"kasir-wazuh-{service.split('.')[1]}:{args.image_tag}" for service in IMAGES}
    verify(images)
