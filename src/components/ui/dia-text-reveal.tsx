import { useEffect, useState, useRef } from "react"
import { cn } from "@/lib/utils"

const DEFAULT_COLORS = ["#c679c4", "#fa3d1d", "#ffb005", "#e1e1fe", "#0358f7"]

function buildStaticGradient(colors: string[], textColor: string): string {
  const n = colors.length
  const bandStart = 35
  const bandEnd = 65
  const bandWidth = bandEnd - bandStart

  const parts: string[] = []
  parts.push(`${textColor} 0%`)
  parts.push(`${textColor} ${bandStart}%`)

  colors.forEach((c, i) => {
    const pct = n === 1 ? (bandStart + bandEnd) / 2 : bandStart + (i / (n - 1)) * bandWidth
    parts.push(`${c} ${pct.toFixed(2)}%`)
  })

  parts.push(`transparent ${bandEnd}%`)
  parts.push(`transparent 100%`)

  return `linear-gradient(90deg, ${parts.join(", ")})`
}

export interface DiaTextRevealProps extends React.HTMLAttributes<HTMLSpanElement> {
  text: string | string[]
  colors?: string[]
  textColor?: string
  duration?: number
  delay?: number
  repeat?: boolean
  repeatDelay?: number
  className?: string
}

export function DiaTextReveal({
  text,
  colors = DEFAULT_COLORS,
  textColor = "currentColor",
  duration = 2.2,
  delay = 0,
  repeat = false,
  repeatDelay = 0.5,
  className,
  ...props
}: DiaTextRevealProps) {
  const texts = Array.isArray(text) ? text : [text]
  const [activeIndex, setActiveIndex] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => clearTimeout(timerRef.current)
  }, [])

  const handleAnimationEnd = () => {
    if (!repeat || texts.length <= 1) return
    timerRef.current = setTimeout(() => {
      setActiveIndex((prev) => (prev + 1) % texts.length)
    }, repeatDelay * 1000)
  }

  const backgroundImage = buildStaticGradient(colors, textColor)

  return (
    <span
      key={activeIndex} // Force remount to restart CSS animation
      className={cn("animate-dia-reveal", className)}
      style={{
        backgroundImage,
        animationDuration: `${duration}s`,
        animationDelay: `${delay}s`,
      }}
      onAnimationEnd={handleAnimationEnd}
      {...props}
    >
      {texts[activeIndex]}
    </span>
  )
}
