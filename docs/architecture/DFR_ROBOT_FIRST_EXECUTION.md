# Robot-first reconnaissance — research plan
No operational or live aircraft control capability. Do not use to make entry or rescue decisions.
Existing #116/#117 covers evidence authorization, provenance, synchronized replay contract and bounded analysis planning; it does not run inference or control vehicles.

## Integration sequence
1. Simulator-only operator contract (this branch): aerial/ground inspection request, hold, return request, abort, revision checks and explicit operator confirmation. No transport.
2. Evaluate PX4 SITL/Gazebo and MAVSDK against https://docs.px4.io/main/en/simulation/ with separately reviewed license/version, isolated test network and no aircraft credentials.
3. Independently authenticate each authorized vendor telemetry/video feed; keep source timestamps, calibration, uncertainty and coverage gaps; never promote robot position to person position.
4. Evaluate ground robots for indoor smoke, heat, debris, stairs, poor connectivity and GPS-denied scenes. Compare thermal, RGB, lidar, depth, acoustic and environmental sensors only where actual hardware exists.
5. Compare staged robot reconnaissance to conventional practice using independently timed controlled trials, missed detections, false alarms, incomplete coverage, recovery, communication loss and human factors. No robot result establishes that a room is clear.
6. Any live control path requires separate authorization, secure transport, operator training, vendor-supported failsafes, incident-command procedures, FAA compliance where applicable and independent review. See https://www.faa.gov/uas/public_safety_gov/drone_program and https://www.faa.gov/uas/advanced_operations/emergency_situations.
7. Incident commander retains decisions on human entry. Do not delay urgent rescue to await an unavailable or unsuitable robot. No automatic dispatch or live commands in this branch.
