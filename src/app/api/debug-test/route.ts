import { NextResponse } from 'next/server';
import { getCambridgeTest } from '@/data/cambridge/queries';

export async function GET() {
  try {
    const envCheck = {
      hasProjectId: !!process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      hasClientEmail: !!process.env.FIREBASE_CLIENT_EMAIL,
      hasPrivateKey: !!process.env.FIREBASE_PRIVATE_KEY,
    };

    const data = await getCambridgeTest('cambridge-16', 3);

    return NextResponse.json({
      success: true,
      env: envCheck,
      hasData: !!data,
      hasReading: Array.isArray(data?.reading),
      readingLength: data?.reading?.length,
      testNumber: data?.testNumber,
      bookId: data?.bookId,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    }, { status: 500 });
  }
}
