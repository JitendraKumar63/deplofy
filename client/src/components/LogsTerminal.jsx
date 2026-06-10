import { useEffect, useRef } from 'react'
import { Terminal } from 'lucide-react'

export default function LogsTerminal({ logs }) {
  const terminalRef = useRef(null)

  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight
    }
  }, [logs])

  return (
    <div
      ref={terminalRef}
      className="flex-grow p-4 font-mono text-sm overflow-y-auto bg-[#0D1117] leading-relaxed"
    >
      {logs.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-full gap-3 text-gray-600">
          <Terminal className="w-8 h-8" />
          <span className="text-sm italic">Waiting for build output...</span>
        </div>
      ) : (
        logs.map((log, index) => (
          <div
            key={index}
            className={`whitespace-pre-wrap mb-0.5 ${
              log.error ? 'text-red-400' : 'text-gray-300'
            }`}
          >
            <span className="text-gray-600 select-none mr-2">$</span>
            {log.message}
          </div>
        ))
      )}
    </div>
  )
}
