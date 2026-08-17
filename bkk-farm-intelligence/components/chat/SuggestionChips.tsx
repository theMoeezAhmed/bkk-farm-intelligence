'use client'

import { cn } from '@/lib/utils'

interface SuggestionChipsProps {
  onSelect: (message: string) => void
}

const SUGGESTIONS = [
  'What are the best crops for clay soil?',
  'How do I treat wheat rust disease?',
  'What fertilizer is best for rice?',
  'Signs of foot and mouth disease in cattle?',
]

export default function SuggestionChips({ onSelect }: SuggestionChipsProps) {
  return (
    <div className="flex flex-wrap justify-center gap-2 mt-4">
      {SUGGESTIONS.map((suggestion, index) => (
        <button
          key={index}
          onClick={() => onSelect(suggestion)}
          className={cn(
            'px-3 py-2 rounded-xl border border-gray-200',
            'bg-white hover:bg-gray-50',
            'text-xs text-gray-600',
            'transition-colors duration-150 text-start',
            'max-w-[220px]'
          )}
        >
          {suggestion}
        </button>
      ))}
    </div>
  )
}
