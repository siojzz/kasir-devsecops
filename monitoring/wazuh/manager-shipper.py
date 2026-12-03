import base64
import json
import os
from pathlib import Path
import ssl
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, ProxyHandler, Request, build_opener

ROOT = Path("/etc/wazuh-shipper")
environment = os.environ
endpoint = urlsplit(environment["INDEXER_URL"])
if endpoint.scheme != "https" or not endpoint.hostname or endpoint.username or endpoint.password or endpoint.path not in ("", "/") or endpoint.query or endpoint.fragment:
    raise ValueError("INDEXER_URL must be a single HTTPS origin")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


context = ssl.create_default_context(cafile=environment["SSL_CERTIFICATE_AUTHORITIES"])
context.load_cert_chain(environment["SSL_CERTIFICATE"], environment["SSL_KEY"])
opener = build_opener(ProxyHandler({}), HTTPSHandler(context=context), NoRedirect())
token = base64.b64encode(
    (environment["INDEXER_USERNAME"] + ":" + environment["INDEXER_PASSWORD"]).encode()
).decode()
headers = {"Authorization": "Basic " + token, "Content-Type": "application/json"}


def call(method, path, data=None):
    url = f"https://{endpoint.netloc}{path}"
    with opener.open(Request(url, data=data, headers=headers, method=method), timeout=10) as response:
        return json.load(response)


try:
    call("GET", "/_template/wazuh")
except HTTPError as error:
    if error.code != 404:
        raise
    call("PUT", "/_template/wazuh", (ROOT / "wazuh-template.json").read_bytes())

for event_type in ("alerts", "archives"):
    pipeline = (ROOT / f"{event_type}.json").read_text(encoding="utf-8")
    original_prefix = "{{fields.index_prefix}}"
    if pipeline.count(original_prefix) != 1:
        raise ValueError(f"Unexpected Wazuh {event_type} pipeline")
    body = pipeline.replace(original_prefix, f"wazuh-{event_type}-4.x-").encode()
    call("PUT", f"/_ingest/pipeline/kasir-wazuh-{event_type}", body)

os.environ["KASIR_INDEXER_HOST"] = endpoint.hostname
os.environ["KASIR_INDEXER_PORT"] = str(endpoint.port or 443)
Path("/var/lib/filebeat/fluent-bit").mkdir(mode=0o700, parents=True, exist_ok=True)
os.execv("/usr/local/bin/fluent-bit", ["/usr/local/bin/fluent-bit", "-c", str(ROOT / "fluent-bit.conf")])
