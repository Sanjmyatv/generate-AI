import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getAdmin } from "@/lib/admin";
import { GenerateFlow } from "@/components/GenerateFlow";
import { getCreditPackages, getTemplate } from "@/lib/queries";
import { getUserById } from "@/lib/users";
import { prisma } from "@/lib/db";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";

export const dynamic = "force-dynamic";

export default async function TemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ g?: string; i?: string }>;
}) {
  const [{ id }, { g, i }] = await Promise.all([params, searchParams]);
  // The 2027 Zodiac Vision is listed as an image template but has its own page.
  if (id === ZODIAC_TEMPLATE_ID) redirect(ZODIAC_PAGE);
  const admin = await getAdmin();
  const [template, session, packages] = await Promise.all([
    getTemplate(id, { includeInactive: Boolean(admin) }),
    auth(),
    getCreditPackages(),
  ]);
  if (!template) notFound();
  const user = session?.user?.id ? await getUserById(session.user.id) : null;
  // Genjutsu videos offer the user's saved character sheet instead of a selfie.
  const sheet =
    user && template.usesCharacterSheet
      ? await prisma.characterSheet.findUnique({ where: { userId: user.id }, select: { updatedAt: true } })
      : null;

  // Opened from the influencer maker: that influencer takes the saved sheet's place. Only the owner's own is found.
  const influencer =
    user && template.usesCharacterSheet && typeof i === "string"
      ? await prisma.influencer.findFirst({ where: { id: i, userId: user.id, contentType: { not: null } }, select: { id: true, name: true } })
      : null;

  return (
    <GenerateFlow
      template={template}
      isAuthenticated={Boolean(session?.user?.id)}
      resumeId={g}
      credits={user ? Number(user.credits) : null}
      packages={packages}
      influencer={influencer}
      savedSheetAt={sheet?.updatedAt.toISOString() ?? null}
    />
  );
}
