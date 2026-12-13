import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AuthService } from "./auth.service";
import { AuthTokensDto } from "./dto/auth-tokens.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshDto } from "./dto/refresh.dto";
import { RegisterDto } from "./dto/register.dto";

export const AUTH_RATE_LIMIT_PER_MINUTE = 10;

@ApiTags("auth")
@Controller("auth")
// Max 10 requests per minute per IP, against password guessing and mass sign-ups.
// The guard itself is global (see AppModule); this only lowers the number for /auth.
@Throttle({ default: { ttl: 60_000, limit: AUTH_RATE_LIMIT_PER_MINUTE } })
@ApiTooManyRequestsResponse({ description: "Too many requests - try again in a minute" })
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  @ApiCreatedResponse({ type: AuthTokensDto, description: "User created and logged in" })
  @ApiBadRequestResponse({ description: "Invalid email, or password not 8-72 characters" })
  @ApiConflictResponse({ description: "Email is already registered" })
  register(@Body() dto: RegisterDto): Promise<AuthTokensDto> {
    return this.auth.register(dto);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AuthTokensDto })
  @ApiUnauthorizedResponse({ description: "Invalid email or password" })
  login(@Body() dto: LoginDto): Promise<AuthTokensDto> {
    return this.auth.login(dto);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: AuthTokensDto,
    description: "A new access + refresh token pair. The old refresh token stops working.",
  })
  @ApiUnauthorizedResponse({
    description: "Refresh token is invalid, expired, already used or revoked",
  })
  refresh(@Body() dto: RefreshDto): Promise<AuthTokensDto> {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: "The session of this refresh token is revoked" })
  logout(@Body() dto: RefreshDto): Promise<void> {
    return this.auth.logout(dto.refreshToken);
  }
}
