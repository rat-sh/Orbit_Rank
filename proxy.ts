import { clerkMiddleware } from '@clerk/nextjs/server';

// Resource-level protection remains in layouts and Route Handlers; this Proxy
// initializes Clerk for requests without making every route private by default.
export default clerkMiddleware();

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/(.*)',
  ],
};
