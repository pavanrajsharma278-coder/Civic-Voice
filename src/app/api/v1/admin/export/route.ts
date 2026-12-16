import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/server/db/prisma";
import { getClientIp, requireRole } from "@/server/security/session";
import { hashIp } from "@/server/security/crypto";
import { handleApiError } from "@/server/security/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const admin = await requireRole(["PLATFORM_ADMIN", "DEPARTMENT_ADMIN"]);
    const format = req.nextUrl.searchParams.get("format") ?? "csv";
    const ip = await getClientIp(req);

    await prisma.auditLog.create({
      data: {
        actorId: admin.id,
        actorRole: admin.role,
        action: "ADMIN_EXPORT_DOWNLOADED",
        entityType: "Complaint",
        entityId: "export",
        metadata: { format },
        ipHash: hashIp(ip),
      },
    });

    const complaints = await prisma.complaint.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { name: true } },
        ward: { select: { name: true, wardNumber: true } },
        department: { select: { name: true, code: true } },
      },
    });

    if (format === "json") {
      return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), complaints }, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": 'attachment; filename="civic-voice-export.json"',
        },
      });
    }

    const escapeCsv = (v: unknown) => {
      const s = String(v ?? "");
      return `"${s.replace(/"/g, '""')}"`;
    };

    const header = [
      "ComplaintCode",
      "Title",
      "Category",
      "Area",
      "Ward",
      "Department",
      "Status",
      "SupportCount",
      "VoiceIndex",
      "Overdue",
      "IsDemo",
      "Latitude",
      "Longitude",
      "CreatedAt",
    ].join(",");

    const lines = complaints.map((c) =>
      [
        c.complaintCode,
        c.title,
        c.category.name,
        c.areaName,
        c.ward ? `${c.ward.wardNumber} - ${c.ward.name}` : "",
        c.department?.name ?? "",
        c.status,
        c.supportCount,
        c.voiceIndexScore,
        c.isOverdue,
        c.isDemo,
        c.latitude,
        c.longitude,
        c.createdAt.toISOString(),
      ]
        .map(escapeCsv)
        .join(",")
    );

    return new NextResponse([header, ...lines].join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="civic-voice-complaints.csv"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
