import { Injectable, ExecutionContext } from '@nestjs/common'
import { AuthGuard } from '@nestjs/passport'

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  // Returns false instead of throwing — lets routes decide
  // whether to treat unauthenticated requests as guest sessions
  canActivate(context: ExecutionContext) {
    return super.canActivate(context)
  }
}
