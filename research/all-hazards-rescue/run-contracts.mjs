// Single dependency-free regression entrypoint; synthetic only.
for (const file of ['./lifecycle.test.mjs','./view.test.mjs','./incident.test.mjs','./shared-snapshot.test.mjs','./consumer-projections.test.mjs','./motion-admission.test.mjs','./conflict.test.mjs']) await import(file);
console.log('Rescue research contracts completed; no physical or operational validation implied.');
