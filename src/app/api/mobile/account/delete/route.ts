import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getMobileSessionFromBearer } from '@/lib/mobile-auth';
import { mobileJson } from '@/lib/mobile-auth-http';
import { prisma } from '@/lib/prisma';

const schema = z.object({ confirmEmail: z.email() });

export async function POST(request: NextRequest) {
  const session = await getMobileSessionFromBearer(request.headers.get('authorization'));
  if (!session) return mobileJson({ error: 'Sign in again to delete your account.' }, 401);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.confirmEmail.toLowerCase() !== session.user.email.toLowerCase()) {
    return mobileJson({ error: 'Email confirmation does not match your account.' }, 400);
  }

  try {
    // All account-owned study records and mobile sessions are cascaded by the
    // existing User relations. A deleted bearer token cannot be used again.
    await prisma.user.delete({ where: { id: session.user.id } });
    return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('[mobile-account-delete]', error);
    return mobileJson({ error: 'We could not delete your account. Please contact support.' }, 500);
  }
}
