/**
 * Bridge between domain services and the optional online gateway.
 * In local mode the gateway is null and services use IndexedDB as before.
 * In Firebase mode installFirebase() registers the callable-function gateway.
 */
let onlineGateway = null;

export function setOnlineGateway(gateway) {
  onlineGateway = gateway;
}

export function getOnlineGateway() {
  return onlineGateway;
}

export function isOnlineMode() {
  return Boolean(onlineGateway);
}
