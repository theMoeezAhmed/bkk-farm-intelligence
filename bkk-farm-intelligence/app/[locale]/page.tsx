import { redirect } from 'next/navigation'
import { randomUUID } from 'crypto'

interface ChatPageProps {
  params: { locale: string }
}

export default function ChatPage({ params }: ChatPageProps) {
  const newSessionId = randomUUID()
  redirect(`/${params.locale}/chat/${newSessionId}`)
}
