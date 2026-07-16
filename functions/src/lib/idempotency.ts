export class SkipError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = "SkipError"
  }
}
