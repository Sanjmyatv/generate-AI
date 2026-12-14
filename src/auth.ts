import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Facebook from "next-auth/providers/facebook";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import { findOrCreateUser, verifyPasswordLogin, type OAuthProvider } from "@/lib/users";

/**
 * People can sign in with Google, Facebook or an email and password. Email login is on by
 * default; set ENABLE_EMAIL_LOGIN=0 to turn it off. An account made with a password and one
 * made with Google share a user when the (verified) email matches.
 */
export const emailLoginEnabled = process.env.ENABLE_EMAIL_LOGIN !== "0";

// Behind Railway's proxy the request URL's host is the container's own (localhost:8080), and
// Auth.js would send Google that as the redirect_uri. Pin it to the public address instead.
const publicUrl = process.env.APP_URL?.trim();
if (!process.env.AUTH_URL && publicUrl && /^https?:\/\/[^/\s]+/i.test(publicUrl)) {
  process.env.AUTH_URL = publicUrl.replace(/\/+$/, "");
}

// Google and Facebook are only enabled when their credentials exist.
const providers: Provider[] = [];
if (emailLoginEnabled) {
  providers.push(
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(credentials) {
        const user = await verifyPasswordLogin(credentials?.email, credentials?.password);
        return user ? { id: user.id, name: user.name, email: user.email, publicId: user.publicId } : null;
      },
    }),
  );
}
const googleOn = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
const facebookOn = Boolean(process.env.AUTH_FACEBOOK_ID && process.env.AUTH_FACEBOOK_SECRET);
if (googleOn) providers.push(Google);
if (facebookOn) providers.push(Facebook);

export const enabledProviders: OAuthProvider[] = [
  ...(googleOn ? (["google"] as const) : []),
  ...(facebookOn ? (["facebook"] as const) : []),
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  trustHost: true,
  // JWT sessions keep the user logged in across visits until logout/expiry.
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  callbacks: {
    async jwt({ token, account, profile, user }) {
      // `account` is only present on the sign-in request itself.
      if (account && profile && (account.provider === "google" || account.provider === "facebook")) {
        const dbUser = await findOrCreateUser({
          provider: account.provider,
          providerAccountId: account.providerAccountId,
          // Many Facebook accounts are made with a phone number and share no email at all.
          email: profile.email,
          // Facebook only hands out an address its owner has confirmed; Google says so per account.
          emailVerified: account.provider === "facebook" ? Boolean(profile.email) : String(profile.email_verified) === "true",
          name: user?.name ?? profile.name,
        });
        token.uid = dbUser.id;
        token.publicId = dbUser.publicId;
      }
      if (account?.provider === "credentials" && user?.id) {
        token.uid = user.id;
        token.publicId = (user as { publicId?: string }).publicId;
      }
      return token;
    },
    async session({ session, token }) {
      if (token.uid) session.user.id = token.uid;
      if (token.publicId) session.user.publicId = token.publicId;
      return session;
    },
  },
});
