import { useState } from "react"
import { toast } from "sonner"
import { User, Edit } from "lucide-react"
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose
} from "@/components/ui/dialog"

interface StudentProfileProps {
  studentName?: string
  studentCgpa: number
  studentBranch: string
  studentBacklogs: number
  onProfileSave: (cgpa: number, branch: string, backlogs: number) => void
}

// 1. DESKTOP VIEW CARD COMPONENT
export function StudentProfile({
  studentName,
  studentCgpa,
  studentBranch,
  studentBacklogs,
  onProfileSave
}: StudentProfileProps) {
  const [isEditing, setIsEditing] = useState(false)
  const [tempCgpa, setTempCgpa] = useState(String(studentCgpa))
  const [tempBranch, setTempBranch] = useState(studentBranch)
  const [tempBacklogs, setTempBacklogs] = useState(String(studentBacklogs))

  const handleSave = () => {
    const cgpa = parseFloat(tempCgpa)
    const backlogs = parseInt(tempBacklogs)
    
    if (isNaN(cgpa) || cgpa < 0 || cgpa > 10) {
      toast.error("Please enter a valid CGPA between 0 and 10.")
      return
    }
    if (isNaN(backlogs) || backlogs < 0) {
      toast.error("Please enter a valid number of backlogs.")
      return
    }

    onProfileSave(cgpa, tempBranch, backlogs)
    setIsEditing(false)
  }

  const handleStartEdit = () => {
    setTempCgpa(String(studentCgpa))
    setTempBranch(studentBranch)
    setTempBacklogs(String(studentBacklogs))
    setIsEditing(true)
  }

  return (
    <Card className="border border-border/80 bg-card">
      <CardHeader className="pb-4 border-b border-border/40">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <User className="size-4 text-muted-foreground" aria-hidden="true" />
            <CardTitle className="text-sm font-semibold font-heading">{studentName}</CardTitle>
          </div>
          {!isEditing ? (
            <Button 
              variant="ghost" 
              size="sm" 
              className="h-7 px-2 font-mono text-xs text-muted-foreground hover:text-foreground"
              onClick={handleStartEdit}
            >
              Edit
            </Button>
          ) : null}
        </div>
        <CardDescription className="text-xs">
          Matches parameters against opportunity cutoffs in real-time.
        </CardDescription>
      </CardHeader>

      <CardContent className="pt-4">
        {isEditing ? (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="student-cgpa" className="font-mono text-xs text-muted-foreground">CGPA</label>
                <Input
                  id="student-cgpa"
                  name="student-cgpa"
                  type="number"
                  step="0.01"
                  value={tempCgpa}
                  onChange={(e) => setTempCgpa(e.target.value)}
                  className="h-8 font-mono text-sm"
                  autoComplete="off"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="student-branch" className="font-mono text-xs text-muted-foreground">Branch</label>
                <select
                  id="student-branch"
                  name="student-branch"
                  value={tempBranch}
                  onChange={(e) => setTempBranch(e.target.value)}
                  className="h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground outline-none transition-colors focus-visible:border-ring/50 focus-visible:ring-2 focus-visible:ring-ring/20 cursor-pointer"
                >
                  {["CSE", "CSBS", "ME", "EEE", "ECE", "EV", "EBE"].map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="student-backlogs" className="font-mono text-xs text-muted-foreground">Active backlogs</label>
              <Input
                id="student-backlogs"
                name="student-backlogs"
                type="number"
                value={tempBacklogs}
                onChange={(e) => setTempBacklogs(e.target.value)}
                className="h-8 font-mono text-sm"
                autoComplete="off"
              />
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsEditing(false)}
                className="h-8 text-xs font-mono"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleSave}
                className="h-8 text-xs font-mono"
              >
                Save info
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 text-center font-mono">
            <div className="rounded-lg bg-muted/30 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">CGPA</p>
              <p className="text-base font-bold text-foreground mt-0.5">{studentCgpa}</p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Branch</p>
              <p className="text-base font-bold text-foreground mt-0.5">{studentBranch}</p>
            </div>
            <div className="rounded-lg bg-muted/30 p-2.5">
              <p className="text-[10px] uppercase text-muted-foreground">Backlogs</p>
              <p className="text-base font-bold text-foreground mt-0.5">{studentBacklogs}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// 2. MOBILE VIEW SLIM PROFILE TRIGGER BAR COMPONENT
export function CompactProfileBar({
  studentCgpa,
  studentBranch,
  studentBacklogs,
  onProfileSave
}: StudentProfileProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [tempCgpa, setTempCgpa] = useState(String(studentCgpa))
  const [tempBranch, setTempBranch] = useState(studentBranch)
  const [tempBacklogs, setTempBacklogs] = useState(String(studentBacklogs))

  const handleOpen = (open: boolean) => {
    if (open) {
      setTempCgpa(String(studentCgpa))
      setTempBranch(studentBranch)
      setTempBacklogs(String(studentBacklogs))
    }
    setIsOpen(open)
  }

  const handleSave = () => {
    const cgpa = parseFloat(tempCgpa)
    const backlogs = parseInt(tempBacklogs)
    
    if (isNaN(cgpa) || cgpa < 0 || cgpa > 10) {
      toast.error("Please enter a valid CGPA between 0 and 10.")
      return
    }
    if (isNaN(backlogs) || backlogs < 0) {
      toast.error("Please enter a valid number of backlogs.")
      return
    }

    onProfileSave(cgpa, tempBranch, backlogs)
    setIsOpen(false)
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleOpen}>
      <DialogTrigger
        render={
          <div className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-1.5 text-[10px] font-mono cursor-pointer hover:bg-muted/10 transition-colors select-none sm:hidden">
            <div className="flex items-center gap-1.5">
              <User className="size-3 text-muted-foreground" aria-hidden="true" />
              <span className="text-muted-foreground mr-0.5">Profile:</span>
              <span className="font-bold text-foreground">{studentCgpa} CGPA</span>
              <span className="text-muted-foreground/50">·</span>
              <span>{studentBranch}</span>
              <span className="text-muted-foreground/50">·</span>
              <span>{studentBacklogs} backlogs</span>
            </div>
            <div className="flex items-center gap-1 text-[9px] text-muted-foreground hover:text-foreground">
              <Edit className="size-2.5" aria-hidden="true" />
              <span>Edit</span>
            </div>
          </div>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-balance">Academic profile parameters</DialogTitle>
          <DialogDescription className="text-pretty">
            Set your academic parameters to filter eligibility criteria.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobile-cgpa" className="text-xs font-mono text-muted-foreground">CGPA *</label>
              <Input
                id="mobile-cgpa"
                name="mobile-cgpa"
                type="number"
                step="0.01"
                value={tempCgpa}
                onChange={(e) => setTempCgpa(e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="mobile-branch" className="text-xs font-mono text-muted-foreground">Branch *</label>
              <select
                id="mobile-branch"
                name="mobile-branch"
                value={tempBranch}
                onChange={(e) => setTempBranch(e.target.value)}
                className="h-9 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground outline-none transition-colors focus-visible:border-ring/50 focus-visible:ring-2 focus-visible:ring-ring/20 cursor-pointer"
              >
                {["CSE", "CSBS", "ME", "EEE", "ECE", "EV", "EBE"].map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="mobile-backlogs" className="text-xs font-mono text-muted-foreground">Active backlogs *</label>
            <Input
              id="mobile-backlogs"
              name="mobile-backlogs"
              type="number"
              value={tempBacklogs}
              onChange={(e) => setTempBacklogs(e.target.value)}
              autoComplete="off"
            />
          </div>
        </div>
        <DialogFooter>
          <DialogClose
            render={
              <Button variant="outline" className="font-mono text-xs">Cancel</Button>
            }
          />
          <Button onClick={handleSave} className="font-mono text-xs">Save updates</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
