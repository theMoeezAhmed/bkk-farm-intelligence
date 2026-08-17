export default function TypingIndicator() {
  return (
    <div className="flex items-center gap-1 px-4 py-3">
      <span className="text-xs text-gray-400 me-2">BKK</span>
      <span className="h-2 w-2 rounded-full bg-bkk-green-600 animate-bounce [animation-delay:0ms]" />
      <span className="h-2 w-2 rounded-full bg-bkk-green-600 animate-bounce [animation-delay:150ms]" />
      <span className="h-2 w-2 rounded-full bg-bkk-green-600 animate-bounce [animation-delay:300ms]" />
    </div>
  )
}
