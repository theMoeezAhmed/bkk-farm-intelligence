import { NextRequest, NextResponse } from 'next/server'
import { ChatRequest, ChatResponse } from '@/lib/types'

// Stub responses per locale — replace with real RAG pipeline later
const STUB_REPLIES: Record<string, string> = {
  en: "This is a stub response from BKK Farm Intelligence. The RAG pipeline will replace this with real agricultural data.",
  ur: "یہ BKK فارم انٹیلیجنس کا ایک عارضی جواب ہے۔ RAG پائپ لائن اسے حقیقی زرعی ڈیٹا سے بدل دے گی۔",
  'roman-ur': "Yeh BKK Farm Intelligence ka aik aarzi jawab hai. RAG pipeline isey asli zarai data se badal degi.",
}

export async function POST(request: NextRequest) {
  try {
    const body: ChatRequest = await request.json()

    if (!body.message || !body.sessionId) {
      return NextResponse.json(
        { error: 'message and sessionId are required' },
        { status: 400 }
      )
    }

    // Simulate network delay (remove in production)
    await new Promise(resolve => setTimeout(resolve, 500))

    const reply = STUB_REPLIES[body.locale] ?? STUB_REPLIES['en']

    const response: ChatResponse = {
      reply,
      sessionId: body.sessionId,
      sources: ['BKK Crop Database', 'BKK Livestock Registry'],
    }

    return NextResponse.json(response)
  } catch {
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
