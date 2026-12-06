import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/",
  publicRoutes: ["/", "/gestao", "/termos", "/privacidade", "/privacidade/pedidos", "/aceite", "/api/cron/maintenance"],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icon.png|apple-icon.png|manifest.webmanifest|sw.js|offline.html|icons/|models/).*)"],
};
