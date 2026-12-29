# WaveRadar / CMVisual

WaveRadar is an early-stage, evidence-first spatial-awareness prototype. This repository contains the React/Vite application and Capacitor Android build workflow used to create phone-installable debug APKs.

## Current status — 2026-12-29

This is a repository-level research prototype. The status below distinguishes current repository checks from historical device and hosted-service notes.

- **Android CI:** Recent Android debug checks passed on the reviewed Lebanon GIS PRs (#164 and #167). These are CI build results, not proof of successful installation, upgrade, offline operation, or field readiness on a physical device. Debug APKs are not production-signed releases.
- **Lebanon GIS ingestion:** PR #167 introduces deterministic object-ID manifests, stable batched retrieval, a configurable feature ceiling (default 100,000; accepted range 1–100,000), and rejection of oversized manifests before geometry retrieval. Its latest reviewed checks passed. Payload-byte and per-feature geometry-complexity limits still require review.
- **Timestamp handling:** The latest reviewed PR #164 head passed Android debug, runtime-audit, and quality checks. Physical-device timestamp/replay validation remains unverified.
- **Master engineering baseline:** The total-system architecture, safety boundaries, release tiers, and critical-path sequence are documented in [PR #168](https://github.com/tripocolypse417-ship-it/CMVisual/pull/168). That PR is draft-only and has not been merged.
- **Backend portability:** Base44 SDK integrations remain in the repository for authentication, entities, and backend functions. A complete Base44-independent core has not been demonstrated.
- **Physical validation:** The 4,021-observation / zero-integrity-verified / eight-device / zero-validated-device figures are a historical diagnostic snapshot from 2026-10-30, not current live counts and not validation proof. Preserve those historical records; new validation requires new sessions and independent ground truth.
- **Hosted services and research protocols:** Earlier README descriptions of hosted WaveRadar Core, the Validation Lab, invitations, and draft protocols have not been re-verified in this update. Treat those descriptions as historical until separately checked.
- **Safety claims:** No through-wall, radar, spatial-accuracy, victim-detection, structural-safety, or operational life-safety claim is established by the current repository CI. Each capability requires compatible hardware, a defined operating envelope, and independent ground-truth validation.


## Run locally

Requirements: Node.js 22, Java 21 for Android builds, and Android SDK/Gradle tooling for local APK packaging.

    npm install
    npm run audit:data
    npm run build
    npm run dev

## Build Android

The GitHub Actions workflow .github/workflows/build-android.yml builds the web bundle, generates the Capacitor Android project, installs the repository's native sensor bridge, synchronizes plugins/assets, and runs Gradle to produce a debug APK.

To build locally after configuring Android tooling:

    npm run audit:data
    npm run build
    npx cap add android
    npx cap sync android
    cd android
    ./gradlew assembleDebug --no-daemon

The workflow copies the native sensor bridge from native/android/ and adds the required Android permissions. If regenerating the Android project, follow the workflow so these native files and permissions are included.

For consistent update signatures across CI runs, configure the GitHub Actions secret WAVERADAR_DEBUG_KEYSTORE_BASE64 as described in docs/android/DEBUG_SIGNING_AND_UPDATE.md. Do not commit a keystore to this public repository.

## Download the latest published debug APK

[Latest WaveRadar Android release](https://github.com/tripocolypse417-ship-it/CMVisual/releases/latest)

GitHub Actions artifacts are also available from the workflow run page. Android may require permission to install an APK from the browser. Install only if you understand this is a debug build; do not use it as safety-critical equipment.

## Evidence and safety rules

- Preserve the difference between MEASURED, DERIVED, INFERRED, PREDICTED, SIMULATED, UNKNOWN, and UNAVAILABLE.
- A MEASURED provenance label is not an integrity verdict or proof of truth.
- Never use synthetic showcase data as physical validation evidence.
- Camera-only detections are not through-wall detections.
- Raw accelerometer/gyroscope data does not by itself establish spatial position.
- Do not claim accuracy, lives saved, certifications, customers, government partnerships, grants, or operational deployments without evidence.
- Keep validation results tied to the specific device, configuration, environment, and test envelope.
- Treat external sensing, spatial reconstruction, prediction, and team-alert reliability as unvalidated until tested.

## Technology and licensing

Open-source dependencies must be reviewed by exact version and license. ORB-SLAM3 is GPLv3; do not include it in a proprietary distributed build without an explicit GPL-compliance or commercial-licensing decision. OpenCV 4.5.0+ is Apache 2.0 according to the official OpenCV license page.

## Ownership and contributions

The project owner retains control of project direction and repository changes. Before accepting external contributions or adding dependencies, record the license, provenance, and any implications for commercial distribution.
