/*
 * Public browser configuration only.
 * Set apiBaseUrl to the HTTPS address of the deployed JVR Telegram bot service.
 * Never place the Telegram bot token, password, or server secret in this file.
 */
window.JVR_ACCOUNT_CONFIG = Object.freeze({
  apiBaseUrl: "https://jvr-platform-backend-production.up.railway.app",
  clientDeliveryBaseUrl: "https://resource-delivery-production.up.railway.app"
});
