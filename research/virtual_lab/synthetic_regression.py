"""Synthetic-only WaveRadar laboratory regression checks; no operational claims."""
import hashlib
import json
import random
import statistics

SEED = 20261206

def observations(count=120):
    rng = random.Random(SEED)
    return [
        {"source_id": "SIM_TEMP_01", "seq": i, "timestamp_s": 10 * i,
         "temperature_c": round(20 + .04 * i + rng.uniform(-.25, .25), 4),
         "evidence_class": "SIMULATED"}
        for i in range(count)
    ]

def recover(stream):
    unique = {}
    for event in stream:
        key = (event["source_id"], event["seq"])
        if key in unique and unique[key] != event:
            raise ValueError("Conflicting duplicate")
        unique[key] = event
    return sorted(unique.values(), key=lambda e: e["seq"])

def run():
    data = observations()
    rng = random.Random(SEED + 1)
    # Emulate an outage: buffer observations 35..54, then deliver out of order.
    received = data[:35] + data[55:] + data[35:55] + [data[7]]
    rng.shuffle(received)
    restored = recover(received)
    checks = {
        "all_recovered": restored == data,
        "duplicates_removed": len(received) == 121 and len(restored) == 120,
        "offline_queue_recovered": all(any(e["seq"] == i for e in restored) for i in range(35,55)),
        "provenance_preserved": all(e["evidence_class"] == "SIMULATED" for e in restored),
        "timestamps_ordered": all(a["timestamp_s"] < b["timestamp_s"] for a,b in zip(restored,restored[1:])),
    }
    altered = dict(data[0], temperature_c=999)
    try:
        recover([data[0], altered])
        checks["conflicting_duplicate_rejected"] = False
    except ValueError:
        checks["conflicting_duplicate_rejected"] = True
    model_errors, baseline_errors = [], []
    for i in range(10, len(restored)):
        history = restored[i-10:i]
        xs = [e["timestamp_s"] for e in history]
        ys = [e["temperature_c"] for e in history]
        mx, my = statistics.mean(xs), statistics.mean(ys)
        slope = sum((x-mx)*(y-my) for x,y in zip(xs,ys)) / sum((x-mx)**2 for x in xs)
        actual = restored[i]["temperature_c"]
        model_errors.append(abs(my+slope*(restored[i]["timestamp_s"]-mx)-actual))
        baseline_errors.append(abs(ys[-1]-actual))
    report = {
        "status": "SYNTHETIC_ONLY", "seed": SEED, "checks": checks,
        "sample_count": len(data), "forecast_count": len(model_errors),
        "model_mae_c": round(statistics.mean(model_errors),4),
        "baseline_mae_c": round(statistics.mean(baseline_errors),4),
        "dataset_sha256": hashlib.sha256(json.dumps(data,sort_keys=True).encode()).hexdigest(),
        "limitations": ["No Android device", "No physical wireless transport",
                        "No WIS integration", "No independently validated field performance"]
    }
    assert all(checks.values()), report
    return report

if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
