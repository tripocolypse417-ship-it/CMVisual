# WaveRadar PHOENIX — modular firefighter robotic response system
Concept v0.1 | 2026-12-06 | Research only; no aircraft, medical device, fire rating or patient transport capability validated.
Design objective: reduce preventable responder exposure, without delaying urgent rescue or replacing incident command and medical authority.

## Platform architecture
One common WIS operator interface, interchangeable mission modules and a coordinated fleet, rather than one aircraft attempting every task simultaneously.
- PHOENIX Scout: outdoor reconnaissance, RGB/thermal, GNSS/IMU, mapping, radio relay, speaker, searchlight; validated operating envelope and airspace coordination.
- PHOENIX Interior: lightweight enclosed/collision-tolerant craft, local pose/SLAM, thermal/RGB/depth or LiDAR, communication relay and gas sensing where calibrated; no assumption of navigation in dense smoke, high heat or explosive atmosphere.
- PHOENIX Suppression: separate remotely operated platform for approved suppression agents, with professionally engineered tether/hose or limited onboard payload; evaluate reaction forces, downwash, fire growth, electrical hazards and agent compatibility. Prefer tracked ground platform for sustained flow in suitable environments.
- PHOENIX Logistics: cargo platform with positive retention and load verification, approved delivery zone; transport radios, AEDs, first aid supplies and rescue equipment. No uncontrolled drops or routine flights over people.
- PHOENIX Ground: tracked rescue/support robot for debris, inspection, communication and delivery; manipulation, towing or victim extraction only after separate engineering and human safety review.
- PHOENIX Medical: telepresence and medical kit delivery; optional compatible clinician-approved contact instruments. Patient transport by aircraft is a separate future aircraft/certification program, not a cargo-drone accessory. No autonomous invasive treatment, drug delivery, or automated clinical diagnosis.

## WIS shared interface
Incident command view: authorized fleet status, capability/availability, last contact, energy reserve, payload readiness, source pose/uncertainty, map coverage gaps, fire and structural hazards, candidate victim observations, two-way voice and evidence replay. Each observation retains source, timestamp, integrity, evidence class and uncertainty. Thermal imagery, acoustic observations and radar hypotheses remain distinct; aircraft position is not victim position. Unknown areas never turn green simply because a robot finds no person.
Victim workspace: clinician-directed visual/audio assessment, observed responsiveness and respiratory movement, reported symptoms, measured instrument values only when compatible validated sensors actually provide them (with units, timestamp, quality and device provenance), location uncertainty and EMS handoff. Camera/thermal estimates are research-only, not measured pulse, SpO2, core temperature or diagnosis. No mental-state inference. Protect patient information with authorization, minimum necessary disclosure and audit.
Operator controls: explicit asset and payload compatibility, readiness checklist, operator confirmation, human oversight, separate flight controller and link-loss handling; never automatically authorize human entry or launch a real robot from a research result. Separate measured from simulated and inferred data; no new live transport in this branch.

## Engineering budgets and gates
Before selecting motors/batteries or quoting duration/payload, establish mission envelopes: total mass, center of gravity, power/energy reserve, thermal exposure, thrust/handling, communication, wind, endurance, ingress/egress, redundancy, safe recovery, suppression agent and loads. Payload trade-offs are measurable and mission-specific. No numeric design performance asserted.
Stage 0: simulation and hazard analysis (PX4/Gazebo, ROS 2 candidates; licenses and pinned versions to be reviewed). Stage 1: donated/borrowed platform, nonhazardous controlled reconnaissance and inert supply delivery. Stage 2: NIST/ASTM-style mobility, thermal/visual identification, operator proficiency, link loss, mapping/coverage and detection benchmark. Stage 3: separately qualified suppression and medical subsystems under appropriate professional oversight. Stage 4: independent validation and applicable regulatory approvals, including FAA rules for outdoor aircraft and coordination with emergency aircraft. Never fly into an active incident without authorization.
Acceptance: independently measured detection and missed-detection rates, location error, latency, communication reliability, endurance with actual load, recovery success and human factors. Additional suppression tests: effectiveness, adverse effects and safe abort; medical tests: instrument accuracy and clinical usability. No deployment on synthetic-only evidence.

## Benchmark sources
- NIST emergency response robots and repeatable performance tests: https://www.nist.gov/programs-projects/performance-emergency-response-robots
- NIST thermal identification and suppression tests: https://www.nist.gov/publications/adapting-nist-aerial-drone-tests-thermal-identification-inspection-and-suppression
- Flyability collision-tolerant indoor LiDAR example: https://www.flyability.com/news/elios-3-launch
- DJI cargo aircraft example (not suitable evidence of patient transport): https://www.dji.com/flycart-30/specs
- FAA public safety and emergency authorizations: https://www.faa.gov/uas/public_safety_gov/drone_program and https://www.faa.gov/uas/advanced_operations/emergency_situations
- FDA pulse oximeter limitations: https://www.fda.gov/consumers/consumer-updates/pulse-oximeter-basics

First implementation priority: use existing #116/#117 evidence planner and #125 simulated operator contract for a nonhazardous scout/ground demonstration; prepare actual hardware and clinical partner requirements in parallel. No procurement, live commands, deployment or safety certification performed.
