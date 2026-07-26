import { useEffect, useState } from "react"

let hasEntered = false

export function PwaLoader() {
  const [visible, setVisible] = useState(hasEntered)

  useEffect(() => {
    if (visible) return
    const timer = setTimeout(() => {
      hasEntered = true
      setVisible(true)
    }, 40)
    return () => clearTimeout(timer)
  }, [visible])

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-8">
        <div
          className={`transition-all duration-[500ms] ease-out will-change-[filter,opacity] ${
            visible ? "blur-none opacity-100" : "blur-lg opacity-0"
          }`}
        >
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            placement<span className="text-muted-foreground font-light">.logs</span>
          </h1>
        </div>

        <div className="flex flex-col items-center gap-3">
          <div className="h-[1px] w-36 overflow-hidden rounded-full bg-border">
            <div
              className={`h-full rounded-full bg-foreground/15 transition-all duration-[500ms] ease-out ${
                visible ? "w-full" : "w-0"
              }`}
            />
          </div>
          <p
            className={`font-mono text-[9px] text-muted-foreground/40 select-none transition-all duration-400 delay-200 ${
              visible ? "opacity-100" : "opacity-0"
            }`}
          >
            Loading placements…
          </p>
        </div>
      </div>
    </div>
  )
}
