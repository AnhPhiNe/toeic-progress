/** Thrown when AI needs a signed-in account, so screens can offer "Đăng nhập" instead of "Thử lại". */
export class AISignInRequiredError extends Error {
  constructor(message: string) { super(message); this.name = 'AISignInRequiredError'; }
}
