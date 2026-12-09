import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { GenerateFlow } from "@/components/GenerateFlow";
import { getCreditPackages, getTemplate } from "@/lib/queries";
import { getUserById } from "@/lib/users";
import { ZODIAC_PAGE, ZODIAC_TEMPLATE_ID } from "@/lib/zodiac";

export const dynamic = "force-dynamic";

export default async function TemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ g?: string }>;
}) {
  const [{ id }, { g }] = await Promise.all([params, searchParams]);
  // The 2027 Zodiac Vision is listed as an image template but has its own page.
  if (id === ZODIAC_TEMPLATE_ID) redirect(ZODIAC_PAGE);
  const [template, session, packages] = await Promise.all([getTemplate(id), auth(), getCreditPackages()]);
  if (!template) notFound();
  const user = session?.user?.id ? await getUserById(session.user.id) : null;

  return (
    <GenerateFlow
      template={template}
      isAuthenticated={Boolean(session?.user?.id)}
      resumeId={g}
      credits={user ? Number(user.credits) : null}
      packages={packages}
    />
  );
}
