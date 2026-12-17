import { NextResponse } from 'next/server';
import { withAuthenticatedSession } from '@/lib/routeHelpers';
import { getWorkspaceSnapshot } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

export async function GET() {
  return withAuthenticatedSession(async () => {
    const snapshot = await getWorkspaceSnapshot();
    return NextResponse.json(snapshot);
  });
}
