import { NextRequest } from "next/server";
import { prisma } from "@/server/db/prisma";
import { handleApiError, ok } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const q = req.nextUrl.searchParams.get("q")?.trim();
    const wardId = req.nextUrl.searchParams.get("wardId")?.trim();

    const [wards, departments, officers, contractors, projects] = await Promise.all([
      prisma.ward.findMany({
        where: q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { zone: { contains: q, mode: "insensitive" } },
              ],
            }
          : undefined,
        orderBy: { wardNumber: "asc" },
      }),
      prisma.department.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          code: true,
          name: true,
          description: true,
          officialEmail: true,
          officialPhone: true,
          verificationStatus: true,
          isDemo: true,
        },
      }),
      prisma.officerProfile.findMany({
        where: wardId ? { wardId } : undefined,
        include: {
          user: { select: { fullName: true, displayName: true } },
          department: { select: { name: true, code: true } },
          ward: { select: { name: true, wardNumber: true } },
        },
      }),
      prisma.contractorProfile.findMany({
        orderBy: { companyName: "asc" },
        select: {
          id: true,
          companyName: true,
          registrationNo: true,
          contactPerson: true,
          officialEmail: true,
          officialPhone: true,
          specialties: true,
          verificationStatus: true,
          isDemo: true,
        },
      }),
      prisma.infrastructureProject.findMany({
        where: wardId ? { wardId } : undefined,
        include: {
          ward: { select: { name: true, wardNumber: true } },
          department: { select: { name: true, code: true } },
          contractor: { select: { companyName: true } },
        },
      }),
    ]);

    return ok({
      wards,
      departments,
      officers,
      contractors,
      projects,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
