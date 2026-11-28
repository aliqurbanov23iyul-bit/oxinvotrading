# Deployment

Vercel successfully installed the committed dependencies with npm ci and built the Vite frontend. Production deployment for commit d180684a8a0517d317b8e927ffb3e0697a3e25ec reached READY. The build fixed the previous missing-lockfile error.

- [Production domain](https://oxinvo.com)
- [Verified deployment and logs](https://vercel.com/sulduzliyev100-2120s-projects/oxinvotrading/J6DppRN8shbYSGjC2e3mbYvjWcKk)
- [API upstream health](https://api.oxinvo.com/api/health)

The custom domain served the login page over HTTPS. The /paper deep link loaded the same application and showed the expected login gate. The sign-in form fit a 390-pixel viewport without horizontal overflow.

The public API upstream closed the connection and the production app displayed Backend Offline. Live admin login, dashboard access and worker integrations remain unverified until a Windows process and Cloudflare tunnel are online. The environment audit found legacy Vercel VITE_API_BASE_URL and Neon variables. This frontend consumes neither. No remote variables were deleted.
