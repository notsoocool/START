import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { requestHasValidE2EBypass } from "@/lib/auth/e2eBypass";

// List of paths that should be accessible without authentication
const publicPaths = ["/sign-in", "/sign-up", "/api/", "/_next", "/favicon.ico"];

// Content freeze while relation names are bulk-renamed and re-checked: reading works, every content write is
// refused for everyone. To reopen editing, set this to false and deploy.
const EDIT_LOCK = false;
// Takes the whole site (pages and APIs) down to the maintenance page. To bring it back, set this to false and deploy.
const MAINTENANCE = false;
const LOCKED_APIS = /^\/api\/(analysis|ahShloka|shlokas|books|uploadJson|deleteShlokaAnalysis|admin)(\/|$)/;

export default clerkMiddleware((auth, request) => {
	if (EDIT_LOCK && !["GET", "HEAD", "OPTIONS"].includes(request.method) && LOCKED_APIS.test(request.nextUrl.pathname)) {
		const message = "Editing is locked while the database is being updated.";
		return NextResponse.json({ message, error: message }, { status: 423 });
	}

	// Check maintenance mode
	if (MAINTENANCE || process.env.NEXT_PUBLIC_MAINTENANCE_MODE === "true") {
		if (request.nextUrl.pathname !== "/maintenance") {
			return NextResponse.redirect(new URL("/maintenance", request.url));
		}
		// Serve it without the sign-in check below, which would bounce signed-out visitors in a redirect loop.
		return NextResponse.next();
	} else if (request.nextUrl.pathname === "/maintenance") {
		return NextResponse.redirect(new URL("/", request.url));
	}

	// Check if path is public
	if (publicPaths.some((path) => request.nextUrl.pathname.startsWith(path))) {
		return NextResponse.next();
	}

	// Allow access to home page without authentication
	if (request.nextUrl.pathname === "/") {
		return NextResponse.next();
	}

	// LOCAL ONLY: optional E2E bypass cookie (see lib/auth/e2eBypass.ts).
	// Hard-refuses outside development; never a substitute for Clerk in prod.
	if (requestHasValidE2EBypass(request)) {
		return NextResponse.next();
	}

	// Check authentication for all other paths
	if (!auth().userId) {
		return NextResponse.redirect(new URL("/sign-up", request.url));
	}

	return NextResponse.next();
});

export const config = {
	matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
