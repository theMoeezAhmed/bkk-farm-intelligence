import AppShell from '@/components/layout/AppShell'

interface ChatSessionPageProps {
  params: { locale: string; sessionId: string }
}

export default function ChatSessionPage({ params }: ChatSessionPageProps) {
  return <AppShell locale={params.locale} sessionId={params.sessionId} />
}
