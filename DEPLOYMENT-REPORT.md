# Deployment

The previous Vercel production build failed at npm ci because the replaced source lacked package-lock.json. This revision restores the lockfile and configures Vercel to run npm ci and publish the Vite dist directory.

- Vercel project: oxinvotrading
- Frontend domain: https://oxinvo.com
- API upstream: https://api.oxinvo.com
- Deployment status and build logs: [Vercel project](https://vercel.com/sulduzliyev100-2120s-projects/oxinvotrading)
- Health endpoint: /api/health

Deploy and verify the Vite frontend separately from the local Windows worker. Production administrator login depends on a running local worker, a valid Cloudflare route and successful cookie forwarding through Vercel. Confirm all three before marking production login healthy.
