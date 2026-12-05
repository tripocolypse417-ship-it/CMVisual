# Guardian X resilient communications — research requirements

All suit tiers shall target the same essential emergency communications and local operation baseline. This document specifies requirements, not implemented hardware or certified performance.

## On-suit baseline
- Independent approved public-safety voice radio path, including direct/talkaround where agency policy and equipment permit; preserve manual push-to-talk and distress controls. Do not replace existing certified radios with experimental software.
- Authorized local peer networking and a compatible responder mesh interface; cellular LTE/5G where available; Wi-Fi for local links; encrypted incident-scoped telemetry.
- Local sensor acquisition, bounded storage, prioritized queues, visible link/freshness state and offline operation without WAN. Never show stale remote tracks as live. Communications loss must not disable standalone protective or emergency functions.
- Modular replaceable radio/antenna architecture, accessible controls, independent energy reserve for essential communication, thermal and power budgets. No claim that any specific band penetrates all structures.
- Suit connects to an authorized vehicle or portable gateway for satellite, wired Ethernet/fiber and optional power-line communication (PLC). Do not connect wearable equipment directly to energized building wiring. Satellite usually needs an adequate sky view; utility PLC requires approved couplers and provider cooperation. Do not rely on either for interior voice or emergency traffic.
- No unauthorized network access or interception. Preserve agency spectrum licensing, access permissions, encryption/key lifecycle and minimum necessary incident data.

## Incident topology
Suit -> available direct peer / approved radio / local access point -> portable or truck gateway -> available cellular / satellite / authorized wired or PLC transport -> WIS. The suit continues local operation if every path is unavailable; this is not a guarantee of remote connectivity.

## Acceptance plan
Test loss of cellular, WAN, utility power, gateway, peer nodes and simultaneous path failures; evaluate packet delivery, latency, age, reconnection, queue persistence, priority inversion, battery endurance, heat, RF coexistence, and direct voice continuity separately. Exercise rural terrain, multistory buildings and basements with independent ground truth and approved test procedures. Include degraded status, offline recovery, authenticated peer admission, duplicate/replay rejection and no false delivery confirmation. Validate against existing certified equipment and agency requirements, with qualified RF, PPE/SCBA, electrical and safety review before physical integration. Preserve fail-closed operational gates; no merge/deploy or certification is authorized by this scope.
