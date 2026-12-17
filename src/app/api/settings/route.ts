import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { jsonError, parseJsonBody, withAuthenticatedSession } from '@/lib/routeHelpers';
import { buildSettingsSchema } from '@/lib/validators';
import { ensureSettingsRow, getMaxBillNo, mapSettings } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET() {
  return withAuthenticatedSession(async () => {
    const row = await ensureSettingsRow();
    return NextResponse.json({ settings: mapSettings(row) });
  });
}

export async function PUT(req: Request) {
  return withAuthenticatedSession(async () => {
    const raw = await parseJsonBody(req);
    const maxBillNo = await getMaxBillNo();
    const minNext = Math.max(1, maxBillNo + 1);
    const schema = buildSettingsSchema(minNext);
    const parsed = schema.safeParse(raw);

    if (!parsed.success) {
      return jsonError(parsed.error.issues[0]?.message || 'Invalid settings payload.', 400);
    }

    const data = parsed.data;
    await ensureSettingsRow();

    const updated = await prisma.settings.update({
      where: { id: 1 },
      data: {
        companyName: data.name,
        address: data.address,
        phones: data.phones,
        email: data.email,
        gstin: data.gstin,
        pan: data.pan,
        bankName: data.bank,
        accountNo: data.account,
        ifsc: data.ifsc,
        noteText: data.note,
        nextBillNo: data.next,
        showGst: data.showGst,
        signatureImage: data.signature
      }
    });

    return NextResponse.json({ settings: mapSettings(updated) });
  });
}
