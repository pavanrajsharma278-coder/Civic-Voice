function sanitizePdfText(input: string): string {
  return input
    .replace(/[^\x20-\x7E]/g, " ")
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function wrapText(text: string, maxChars = 84): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

export type ComplaintPdfPayload = {
  complaintCode: string;
  title: string;
  description: string;
  categoryName: string;
  departmentName: string;
  officialPortal: string;
  status: string;
  areaName: string;
  landmark?: string | null;
  latitude: number;
  longitude: number;
  createdAt: string;
  govtReferenceId?: string | null;
  history?: Array<{ status: string; createdAt: string; note?: string | null }>;
};

export function generateComplaintPdfBytes(data: ComplaintPdfPayload): Uint8Array {
  const lines: Array<{ text: string; bold?: boolean; size?: number }> = [
    { text: "CIVIC VOICE - OFFICIAL BENGALURU GRIEVANCE RECORD", bold: true, size: 13 },
    { text: "Your City. Your Voice. Your Future.", size: 9 },
    { text: "--------------------------------------------------------------------------------", size: 9 },
    { text: `Tracking ID: ${data.complaintCode}`, bold: true, size: 11 },
    { text: `Submitted: ${new Date(data.createdAt).toLocaleString("en-IN")}`, size: 10 },
    { text: `Current Status: ${data.status.replaceAll("_", " ")}`, size: 10 },
    { text: `Category: ${data.categoryName}`, size: 10 },
    { text: `Responsible Department: ${data.departmentName}`, size: 10 },
    { text: `Official Portal Channel: ${data.officialPortal}`, size: 10 },
    ...(data.govtReferenceId
      ? [{ text: `Official Govt Docket Ref: ${data.govtReferenceId}`, bold: true, size: 10 }]
      : []),
    {
      text: `Location: ${data.areaName}${data.landmark ? ` (${data.landmark})` : ""} | GPS: ${data.latitude.toFixed(6)}, ${data.longitude.toFixed(6)}`,
      size: 10,
    },
    { text: " ", size: 8 },
    { text: "Grievance Title:", bold: true, size: 10 },
    ...wrapText(data.title, 84).map((t) => ({ text: t, size: 10 })),
    { text: " ", size: 8 },
    { text: "Detailed Description:", bold: true, size: 10 },
    ...wrapText(data.description, 84).slice(0, 14).map((t) => ({ text: t, size: 10 })),
    { text: " ", size: 8 },
    { text: "Status Audit History:", bold: true, size: 10 },
    ...(data.history ?? []).slice(0, 10).map((h) => ({
      text: `- ${new Date(h.createdAt).toLocaleDateString("en-IN")} | ${h.status.replaceAll("_", " ")}${h.note ? `: ${h.note.slice(0, 55)}` : ""}`,
      size: 9,
    })),
    { text: " ", size: 8 },
    {
      text: "Disclaimer: Civic Voice is an independent civic accountability platform and is not an official government portal unless explicitly authorized.",
      size: 8,
    },
  ];

  // Build single-page PDF 1.4 content stream
  const ops: string[] = ["BT"];
  let y = 760;
  for (const line of lines) {
    if (y < 48) break;
    const font = line.bold ? "/F2" : "/F1";
    const size = line.size ?? 10;
    ops.push(`${font} ${size} Tf`);
    ops.push(`1 0 0 1 48 ${y} Tm`);
    ops.push(`(${sanitizePdfText(line.text)}) Tj`);
    y -= size + 5;
  }
  ops.push("ET");
  const streamContent = ops.join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "ascii")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

export function downloadComplaintPdf(data: ComplaintPdfPayload) {
  const bytes = generateComplaintPdfBytes(data);
  const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${data.complaintCode}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
