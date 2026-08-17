'use client'

import { Component, ReactNode } from 'react'
import Image from 'next/image'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props) 
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-screen gap-4 px-4 text-center">
          <Image
            src="/bkk-logo.png"
            alt="BKK"
            width={80}
            height={80}
            className="object-contain opacity-50"
          />
          <h2 className="text-lg font-semibold text-gray-700">
            Something went wrong
          </h2>
          <p className="text-sm text-gray-400 max-w-sm">
            An unexpected error occurred. Please refresh the page to continue.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-bkk-green-600 hover:bg-bkk-green-700 text-white text-sm rounded-lg transition-colors"
          >
            Refresh Page
          </button>
          {process.env.NODE_ENV === 'development' && (
            <p className="text-xs text-red-400 max-w-sm break-words">
              {this.state.message}
            </p>
          )}
        </div>
      )
    }

    return this.props.children
  }
}
