import { useAuth } from "@/contexts/auth-context"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ShieldOff } from "lucide-react"
import { LoginForm } from "@/components/login-form"
import { PwaLoader } from "@/components/pwa-loader"

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { user, loading, hasAccess, signOut } = useAuth()

  if (loading) {
    return <PwaLoader /> // Show the loader instead of a blank screen while auth/access resolves
  }

  if (!user) {
    return <LoginForm />
  }

  if (!hasAccess) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-background p-6 md:p-10">
        <div className="w-full max-w-sm">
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
