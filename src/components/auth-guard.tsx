import { useAuth } from "@/contexts/auth-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DotPattern } from "@/components/ui/dot-pattern"
import { ShieldOff } from "lucide-react"
import { LoginForm } from "@/components/login-form"

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, hasAccess, signOut } = useAuth()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="size-6 animate-spin rounded-full border-2 border-border border-t-primary" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relative flex min-h-svh flex-col items-center justify-center gap-6 overflow-hidden bg-background p-6 md:p-10">
        <DotPattern
          className="absolute inset-0 z-0 size-full opacity-40"
          width={20}
          height={20}
          cr={1}
        />
        <div className="relative z-10 w-full max-w-sm">
          <LoginForm />
        </div>
      </div>
    )
  }

  if (!hasAccess) {
    return (
      <div className="relative flex min-h-svh flex-col items-center justify-center gap-6 overflow-hidden bg-background p-6 md:p-10">
        <DotPattern
          className="absolute inset-0 z-0 size-full opacity-40"
          width={20}
          height={20}
          cr={1}
        />
        <div className="relative z-10 w-full max-w-sm">
          <Card className="text-center">
            <CardHeader>
              <ShieldOff className="mx-auto size-10 text-muted-foreground/50" />
              <CardTitle className="font-heading text-xl">Access Denied</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Your account ({user.email}) is not authorized to access this dashboard. Contact your administrator.
              </p>
              <button
                onClick={() => signOut()}
                className="text-sm text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                Sign out
              </button>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return <>{children}</>
}
