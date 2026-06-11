/**
 * apiClient.js
 * ------------
 * Installs a global fetch interceptor for the CyberGuard backend.
 *
 * Why a global interceptor instead of editing every call site?
 *  - There are ~90 fetch() calls spread across the app. Wrapping window.fetch
 *    once guarantees EVERY request to the backend carries the auth token,
 *    with no risk of missing a call site.
 *
 * Behaviour:
 *  1. For any request to the backend API, attach `Authorization: Bearer <token>`
 *     (from localStorage) — unless the caller already set an Authorization header.
 *  2. If the backend replies 401 (missing/expired/invalid token), clear the
 *     stored session and bounce the user to /login. Auth endpoints and the
 *     login page itself are exempted so we never loop.
 *
 * Import this ONCE, at the top of src/index.js, before the app renders.
 */

const API_ORIGIN = 'http://localhost:5000';

// Endpoints that must work WITHOUT a token (login / signup / OTP).
const AUTH_EXEMPT = [
  '/api/auth/login',
  '/api/auth/signup-request',
  '/api/auth/verify-otp',
];

function isBackendUrl(url) {
  return typeof url === 'string' && url.startsWith(API_ORIGIN);
}

function isAuthExempt(url) {
  return AUTH_EXEMPT.some((path) => url.includes(path));
}

function hasAuthHeader(headers) {
  if (!headers) return false;
  if (headers instanceof Headers) return headers.has('Authorization');
  return Object.keys(headers).some((k) => k.toLowerCase() === 'authorization');
}

export function installApiClient() {
  const nativeFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    // Resolve the URL string whether called with a string or a Request object.
    const url = typeof input === 'string' ? input : (input && input.url) || '';

    // Only touch requests aimed at our backend.
    if (!isBackendUrl(url)) {
      return nativeFetch(input, init);
    }

    const token = localStorage.getItem('token');

    // Attach the bearer token unless the caller already set one.
    if (token && !isAuthExempt(url) && !hasAuthHeader(init.headers)) {
      init = {
        ...init,
        headers: {
          ...(init.headers || {}),
          Authorization: `Bearer ${token}`,
        },
      };
    }

    const response = await nativeFetch(input, init);

    // Central session-expiry handling: a 401 from a protected endpoint means
    // the token is missing or no longer valid — clear it and return to login.
    if (
      response.status === 401 &&
      !isAuthExempt(url) &&
      window.location.pathname !== '/login'
    ) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.assign('/login');
    }

    return response;
  };
}
