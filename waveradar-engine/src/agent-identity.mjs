/** Map canonical display role names to stable trust-store role IDs. */
export function roleId(roleName) {
  return String(roleName ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** A trusted worker key may be dedicated to one role or explicitly scoped to several. */
export function trustedWorkerCanPerform(identity, requestedRole) {
  if (!identity || !requestedRole) return false;
  const id = roleId(requestedRole);
  if (identity.role === id) return true;
  if (identity.role === 'implementation_builder' && id === 'implementation_builder') return true;
  return identity.role === 'agent_worker' &&
    Array.isArray(identity.worker_roles) &&
    identity.worker_roles.includes(id);
}
