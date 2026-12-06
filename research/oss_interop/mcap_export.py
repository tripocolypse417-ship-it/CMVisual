"""Offline research export only. Never modifies evidence or contacts a network."""
import argparse
import hashlib
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from mcap.writer import Writer, CompressionType
from mcap.reader import make_reader

TOPIC = "/waveradar/research/original"
MAX_BYTES = 16 * 1024 * 1024
CLASSES = {"MEASURED", "DERIVED", "INFERRED", "SIMULATED", "UNKNOWN", "UNAVAILABLE"}


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def reject_constant(value):
    raise ValueError("Nonfinite JSON number")


def parse_bundle(raw):
    if len(raw) > MAX_BYTES:
        raise ValueError("Bundle exceeds research limit")
    bundle = json.loads(raw.decode("utf-8"), object_pairs_hook=unique_object,
                        parse_constant=reject_constant)
    if not isinstance(bundle, dict) or bundle.get("kind") != "WAVERADAR_ISOLATED_RESEARCH_EXPORT":
        raise ValueError("Unsupported research export")
    rows = bundle.get("records")
    if not isinstance(rows, list) or len(rows) > 10000:
        raise ValueError("Invalid record list")
    seen = set()
    for row in rows:
        original = row.get("original") if isinstance(row, dict) else None
        if not isinstance(original, dict) or original.get("evidenceClass") not in CLASSES:
            raise ValueError("Unknown evidence class")
        identity = original.get("id")
        digest = row.get("sha256")
        if not isinstance(identity, str) or not identity or row.get("id") != identity or identity in seen:
            raise ValueError("Missing, mismatched or duplicate record identity")
        if not isinstance(digest, str) or len(digest) != 64 or any(c not in "0123456789abcdef" for c in digest):
            raise ValueError("Missing source digest")
        seen.add(identity)
    return bundle


def export_mcap(raw, recorded_ns):
    """Preserve exact source bytes; source record hashes are carried, NOT verified."""
    parse_bundle(raw)
    if type(recorded_ns) is not int or not 0 < recorded_ns < 2**64:
        raise ValueError("Explicit packaging time required")
    output = io.BytesIO()
    writer = Writer(output, compression=CompressionType.NONE, enable_crcs=True)
    writer.start(library="WaveRadar research export v1")
    schema = writer.register_schema("WaveRadarResearchExport", "jsonschema",
                                    b'{"type":"object","required":["kind","records"]}')
    channel = writer.register_channel(TOPIC, "json", schema, {
        "purpose": "research-only",
        "source_sha256": hashlib.sha256(raw).hexdigest(),
        "timestamp_basis": "packaging UTC, not sensor capture",
        "source_record_integrity": "NOT_VERIFIED",
        "physical_validation": "NOT_ESTABLISHED",
    })
    writer.add_message(channel, recorded_ns, raw, 0)
    writer.finish()
    result = output.getvalue()
    messages = list(make_reader(io.BytesIO(result), validate_crcs=True).iter_messages(topics=[TOPIC]))
    if len(messages) != 1 or messages[0][2].data != raw:
        raise ValueError("Round-trip byte mismatch")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    with args.source.open("rb") as stream:
        raw = stream.read(MAX_BYTES + 1)
    now = datetime.now(timezone.utc)
    recorded_ns = int(now.timestamp() * 1000000000)
    result = export_mcap(raw, recorded_ns)
    # Never overwrite existing files, including the original evidence.
    with args.destination.open("xb") as stream:
        stream.write(result)


if __name__ == "__main__":
    main()
