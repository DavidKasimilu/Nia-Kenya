// Nia: the gateway address and public edge key live here and nowhere else.
const GATEWAY_URL = "https://nia-gateway.davidkasimilu71.workers.dev";
const EDGE_KEY = "cf-worker-edge-managed";
// Opening the home page ends the sample-data demo (see /demo/).
if (location.pathname === "/" || location.pathname === "/index.html") { try { sessionStorage.removeItem("niaDemo"); sessionStorage.removeItem("niaDemoData"); } catch (e) {} }
